import type { Request, Response } from 'express';
import type { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { normalizeDifficulty } from '../services/mcq/mcq.service.js';
import {
  buildAnswerSnapshots,
  gradeAndFinalizeAttempt,
  sanitizeInProgressAttempt,
} from '../services/exam/exam.service.js';
import type { createExamSchema, submitExamSchema } from '../validators/exam.validators.js';

export const createExamination = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createExamSchema>;
  const db = getDbClient(req.accessToken);
  const normalizedDiff = normalizeDifficulty(input.difficulty);

  let qQuery = db.from('questions').select('*').eq('user_id', req.user!.id);

  if (input.mcqSetId) {
    qQuery = qQuery.eq('mcq_set_id', input.mcqSetId);
  } else {
    if (input.documentIds.length > 0) {
      qQuery = qQuery.in('source_document_id', input.documentIds);
    }
    if (input.chapterIds.length > 0) {
      qQuery = qQuery.in('chapter_id', input.chapterIds);
    }
  }

  if (normalizedDiff !== 'Mixed') {
    qQuery = qQuery.eq('difficulty', normalizedDiff);
  }

  let { data: matching, error } = await qQuery;
  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');

  if ((!matching || matching.length === 0) && normalizedDiff !== 'Mixed') {
    // Fallback if difficulty filter yielded zero matches
    let fallbackQ = db.from('questions').select('*').eq('user_id', req.user!.id);
    if (input.mcqSetId) fallbackQ = fallbackQ.eq('mcq_set_id', input.mcqSetId);
    else if (input.documentIds.length > 0) fallbackQ = fallbackQ.in('source_document_id', input.documentIds);
    const fb = await fallbackQ;
    matching = fb.data;
  }

  if (!matching || matching.length === 0) {
    throw new AppError(
      'No generated MCQs match these filters yet. Generate MCQs first.',
      400,
      'NO_MATCHING_QUESTIONS'
    );
  }

  const shuffled = [...matching].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, input.questionCount);
  const chapterNames = Array.from(new Set(selected.map((q) => String(q.chapter)).filter(Boolean)));

  const { data: examination, error: insErr } = await db
    .from('examinations')
    .insert({
      user_id: req.user!.id,
      mcq_set_id: input.mcqSetId || null,
      title: input.title,
      subject: input.subject,
      document_ids: input.documentIds,
      chapter_ids: input.chapterIds,
      chapter_names: chapterNames,
      question_ids: selected.map((q) => q.id),
      question_count: selected.length,
      difficulty: normalizedDiff,
      duration_minutes: input.durationMinutes,
      negative_marking: input.negativeMarking,
      passing_percentage: input.passingPercentage,
      instructions:
        input.instructions ||
        `Time limit: ${input.durationMinutes} min. Passing score: ${input.passingPercentage}%.${
          input.negativeMarking > 0
            ? ` Negative marking: -${input.negativeMarking} per wrong answer.`
            : ' No negative marking.'
        }`,
    })
    .select('*')
    .single();

  if (insErr || !examination) {
    throw new AppError(insErr?.message || 'Could not create examination.', 500, 'DB_INSERT_FAILED');
  }

  sendSuccess(res, { examination }, 'Mock examination created', 201);
});

export const listExaminations = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: examinations, error } = await db
    .from('examinations')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { examinations: examinations || [] }, 'Examinations retrieved');
});

export const getExamination = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: examination, error } = await db
    .from('examinations')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!examination) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');
  sendSuccess(res, { examination }, 'Examination retrieved');
});

export const startExamination = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: exam } = await db
    .from('examinations')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!exam) throw new AppError('Mock examination not found.', 404, 'EXAM_NOT_FOUND');

  const { data: questions } = await db
    .from('questions')
    .select('*')
    .in('id', (exam.question_ids as string[]) || [])
    .eq('user_id', req.user!.id);

  if (!questions || questions.length === 0) {
    throw new AppError('Questions for this exam are no longer available.', 400, 'EMPTY_EXAM');
  }

  const durationSeconds = Number(exam.duration_minutes) * 60;
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + durationSeconds * 1000);

  const { data: attempt, error } = await db
    .from('exam_attempts')
    .insert({
      user_id: req.user!.id,
      mode: 'mock_exam',
      examination_id: exam.id,
      mcq_set_id: exam.mcq_set_id,
      title: exam.title,
      subject: exam.subject,
      total_questions: questions.length,
      max_score: questions.length,
      negative_marking: exam.negative_marking,
      passing_percentage: exam.passing_percentage,
      duration_seconds: durationSeconds,
      started_at: startedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: 'in_progress',
      answers: buildAnswerSnapshots(questions as Array<Record<string, unknown>>),
    })
    .select('*')
    .single();

  if (error || !attempt) {
    throw new AppError(error?.message || 'Failed to launch exam.', 500, 'DB_INSERT_FAILED');
  }

  sendSuccess(
    res,
    { examination: exam, attempt: sanitizeInProgressAttempt(attempt) },
    'Mock examination started',
    201
  );
});

export const submitExamination = asyncHandler(async (req: Request, res: Response) => {
  const { attemptId, answers, timeTakenSeconds } = req.body as z.infer<typeof submitExamSchema>;
  const examId = String(req.params.id);
  const db = getDbClient(req.accessToken);

  let resolvedAttemptId = attemptId;
  if (!resolvedAttemptId) {
    const { data: latest } = await db
      .from('exam_attempts')
      .select('id')
      .eq('examination_id', examId)
      .eq('user_id', req.user!.id)
      .eq('status', 'in_progress')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latest) {
      throw new AppError('No active attempt found for this examination.', 404, 'ATTEMPT_NOT_FOUND');
    }
    resolvedAttemptId = latest.id;
  }

  const finalized = await gradeAndFinalizeAttempt({
    attemptId: resolvedAttemptId!,
    userId: req.user!.id,
    accessToken: req.accessToken,
    incomingAnswers: answers,
    clientElapsedSeconds: timeTakenSeconds,
  });

  sendSuccess(res, { attempt: finalized }, 'Mock examination submitted and graded');
});

export const getExaminationResult = asyncHandler(async (req: Request, res: Response) => {
  const examId = String(req.params.id);
  const attemptId = typeof req.query.attemptId === 'string' ? req.query.attemptId : undefined;
  const db = getDbClient(req.accessToken);

  let query = db
    .from('exam_attempts')
    .select('*')
    .eq('examination_id', examId)
    .eq('user_id', req.user!.id)
    .in('status', ['completed', 'expired']);

  if (attemptId) {
    query = query.eq('id', attemptId);
  } else {
    query = query.order('completed_at', { ascending: false }).limit(1);
  }

  const { data: result, error } = await query.maybeSingle();
  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!result) throw new AppError('No completed result found for this exam.', 404, 'RESULT_NOT_FOUND');

  const { data: history } = await db
    .from('exam_attempts')
    .select('id,net_score,max_score,percentage,passed,time_taken_seconds,status,completed_at')
    .eq('examination_id', examId)
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  sendSuccess(res, { result, history: history || [] }, 'Examination result retrieved');
});

export const deleteExamination = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: deleted, error } = await db
    .from('examinations')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('id')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_DELETE_FAILED');
  if (!deleted) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  sendSuccess(res, { deletedId: deleted.id }, 'Examination deleted');
});
