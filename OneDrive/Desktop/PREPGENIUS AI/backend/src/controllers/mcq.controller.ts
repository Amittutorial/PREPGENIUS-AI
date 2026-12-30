import type { Request, Response } from 'express';
import type { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  enqueueMcqGeneration,
  normalizeDifficulty,
  regenerateSingleMcq,
} from '../services/mcq/mcq.service.js';
import type {
  generateMcqSchema,
  saveQuestionSchema,
  updateQuestionSchema,
} from '../validators/mcq.validators.js';

export const generateMcqSet = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof generateMcqSchema>;
  const db = getDbClient(req.accessToken);

  const { data: docs, error: docErr } = await db
    .from('documents')
    .select('id,title,subject,extraction_status')
    .in('id', input.documentIds)
    .eq('user_id', req.user!.id);

  if (docErr) throw new AppError(docErr.message, 500, 'DB_QUERY_FAILED');
  if (!docs || docs.length !== input.documentIds.length) {
    throw new AppError('One or more selected documents were not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const unextracted = docs.filter((d) => d.extraction_status !== 'extracted');
  if (unextracted.length > 0) {
    throw new AppError(
      `Document(s) not yet extracted: ${unextracted.map((d) => d.title).join(', ')}`,
      400,
      'DOCUMENTS_NOT_EXTRACTED'
    );
  }

  const title =
    input.title?.trim() ||
    `${docs[0].title}${docs.length > 1 ? ` + ${docs.length - 1} PDFs` : ''} (${input.requestedCount} MCQs)`;

  const { data: mcqSet, error: insErr } = await db
    .from('mcq_sets')
    .insert({
      user_id: req.user!.id,
      title,
      subject: input.subject?.trim() || docs[0].subject || 'General',
      chapter_ids: input.chapterIds,
      topic_names: input.topicNames,
      custom_topics: input.customTopics,
      coverage_mode: input.coverageMode,
      difficulty: normalizeDifficulty(input.difficulty),
      question_types: input.questionTypes,
      requested_count: input.requestedCount,
      status: 'generating',
      progress: 2,
    })
    .select('*')
    .single();

  if (insErr || !mcqSet) {
    throw new AppError(insErr?.message || 'Failed to initialize MCQ set.', 500, 'DB_INSERT_FAILED');
  }

  // Link source documents via junction table mcq_set_documents
  const { error: jErr } = await db.from('mcq_set_documents').insert(
    docs.map((d) => ({
      mcq_set_id: mcqSet.id,
      document_id: d.id,
      user_id: req.user!.id,
    }))
  );
  if (jErr) throw new AppError(jErr.message, 500, 'JUNCTION_INSERT_FAILED');

  enqueueMcqGeneration(mcqSet.id, req.user!.id, req.accessToken);
  sendSuccess(res, { mcqSet }, 'MCQ generation started', 202);
});

export const listMcqSets = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: mcqSets, error } = await db
    .from('mcq_sets')
    .select('*, mcq_set_documents(document_id)')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { mcqSets: mcqSets || [] }, 'MCQ sets retrieved');
});

export const getMcqSetDetail = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: mcqSet, error } = await db
    .from('mcq_sets')
    .select('*, mcq_set_documents(document_id)')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!mcqSet) throw new AppError('MCQ set not found.', 404, 'MCQ_SET_NOT_FOUND');

  const [{ data: questions }, { data: savedRows }] = await Promise.all([
    db
      .from('questions')
      .select('*')
      .eq('mcq_set_id', mcqSet.id)
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: true }),
    db.from('saved_questions').select('question_id').eq('user_id', req.user!.id),
  ]);

  const savedSet = new Set((savedRows || []).map((s) => s.question_id as string));
  const enriched = (questions || []).map((q) => ({
    ...q,
    is_saved: savedSet.has(q.id),
  }));

  sendSuccess(res, { mcqSet, questions: enriched }, 'MCQ set details retrieved');
});

export const updateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof updateQuestionSchema>;
  const uniqueOpts = new Set(input.options.map((o) => o.toLowerCase()));
  if (uniqueOpts.size !== 4) {
    throw new AppError('All 4 options must be distinct.', 400, 'DUPLICATE_OPTIONS');
  }

  const db = getDbClient(req.accessToken);
  const diff = normalizeDifficulty(input.difficulty);

  const { data: question, error } = await db
    .from('questions')
    .update({
      question: input.question,
      options: input.options,
      correct_answer: input.options[input.correctAnswerIndex],
      correct_answer_index: input.correctAnswerIndex,
      explanation: input.explanation,
      difficulty: diff === 'Mixed' ? 'Medium' : diff,
      chapter: input.chapter,
      ...(input.topic ? { topic: input.topic } : {}),
      ...(input.sourcePage !== undefined ? { source_page: input.sourcePage } : {}),
      is_edited: true,
    })
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('*')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_UPDATE_FAILED');
  if (!question) throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');

  sendSuccess(res, { question }, 'Question updated');
});

export const regenerateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const question = await regenerateSingleMcq(
    req.user!.id,
    String(req.params.id),
    req.accessToken
  );
  sendSuccess(res, { question }, 'Question regenerated');
});

export const toggleSaveQuestion = asyncHandler(async (req: Request, res: Response) => {
  const { notes, tags } = req.body as z.infer<typeof saveQuestionSchema>;
  const questionId = String(req.params.id);
  const db = getDbClient(req.accessToken);

  const { data: question } = await db
    .from('questions')
    .select('id')
    .eq('id', questionId)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!question) throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');

  const { data: existing } = await db
    .from('saved_questions')
    .select('id')
    .eq('question_id', questionId)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (existing) {
    await db.from('saved_questions').delete().eq('id', existing.id).eq('user_id', req.user!.id);
    sendSuccess(res, { saved: false }, 'Question removed from saved vault');
    return;
  }

  const { data: record, error } = await db
    .from('saved_questions')
    .insert({
      user_id: req.user!.id,
      question_id: questionId,
      notes,
      tags,
    })
    .select('*')
    .single();

  if (error) throw new AppError(error.message, 500, 'DB_INSERT_FAILED');
  sendSuccess(res, { saved: true, record }, 'Question saved', 201);
});

export const listSavedQuestions = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data, error } = await db
    .from('saved_questions')
    .select('*, question:questions(*)')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { savedQuestions: data || [] }, 'Saved questions retrieved');
});

export const updateSavedQuestion = asyncHandler(async (req: Request, res: Response) => {
  const { notes, tags } = req.body as z.infer<typeof saveQuestionSchema>;
  const db = getDbClient(req.accessToken);

  const { data: record, error } = await db
    .from('saved_questions')
    .update({ notes, tags })
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('*, question:questions(*)')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_UPDATE_FAILED');
  if (!record) throw new AppError('Saved question not found.', 404, 'NOT_FOUND');
  sendSuccess(res, { record }, 'Saved question note updated');
});

export const removeSavedQuestion = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: deleted, error } = await db
    .from('saved_questions')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('id')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_DELETE_FAILED');
  if (!deleted) throw new AppError('Saved question not found.', 404, 'NOT_FOUND');
  sendSuccess(res, { deletedId: deleted.id }, 'Removed from saved questions');
});

export const deleteQuestion = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: q, error } = await db
    .from('questions')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('id,mcq_set_id')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_DELETE_FAILED');
  if (!q) throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');

  const { count } = await db
    .from('questions')
    .select('id', { count: 'exact', head: true })
    .eq('mcq_set_id', q.mcq_set_id);

  await db
    .from('mcq_sets')
    .update({ generated_count: count ?? 0 })
    .eq('id', q.mcq_set_id);

  sendSuccess(res, { deletedId: q.id }, 'Question deleted');
});

export const deleteMcqSet = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: deleted, error } = await db
    .from('mcq_sets')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('id')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_DELETE_FAILED');
  if (!deleted) throw new AppError('MCQ set not found.', 404, 'MCQ_SET_NOT_FOUND');

  sendSuccess(res, { deletedId: deleted.id }, 'MCQ set deleted');
});
