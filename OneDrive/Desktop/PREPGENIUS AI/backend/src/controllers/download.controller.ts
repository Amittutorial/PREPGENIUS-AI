import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { env } from '../config/env.js';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { sanitizeFileSlug } from '../utils/pdfValidation.js';
import type { AttemptAnswerSnapshot } from '../services/exam/exam.service.js';
import {
  createSignedStorageUrl,
  deleteStorageObject,
  downloadPdfFromStorage,
} from '../services/pdf/pdf.service.js';
import {
  renderQuestionsPdfBuffer,
  type ExportQuestionItem,
  type PaperSettings,
  type PdfExportFormat,
} from '../services/export/pdfExport.service.js';
import { renderQuestionsDocxBuffer } from '../services/export/docxExport.service.js';
import type {
  createDocxDownloadSchema,
  createDownloadSchema,
  createPdfDownloadSchema,
} from '../validators/download.validators.js';

async function loadExportQuestions(
  userId: string,
  accessToken: string | undefined,
  sourceType: 'mcq_set' | 'examination' | 'attempt_results',
  sourceId: string
): Promise<ExportQuestionItem[]> {
  const db = getDbClient(accessToken);

  if (sourceType === 'mcq_set') {
    const { data: setRow } = await db
      .from('mcq_sets')
      .select('id')
      .eq('id', sourceId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!setRow) throw new AppError('MCQ set not found.', 404, 'MCQ_SET_NOT_FOUND');

    const { data: qs } = await db
      .from('questions')
      .select('*')
      .eq('mcq_set_id', setRow.id)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    return (qs || []).map((q) => ({
      question: String(q.question),
      options: (q.options as string[]) || [],
      correctAnswerIndex: Number(q.correct_answer_index),
      explanation: String(q.explanation || ''),
      difficulty: String(q.difficulty || 'Medium'),
      chapter: String(q.chapter || 'General'),
      topic: String(q.topic || 'General'),
      sourceDocumentName: String(q.source_document_name || 'Study Material'),
      sourcePage: q.source_page !== null ? Number(q.source_page) : null,
    }));
  }

  if (sourceType === 'examination') {
    const { data: exam } = await db
      .from('examinations')
      .select('id,question_ids')
      .eq('id', sourceId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

    const { data: qs } = await db
      .from('questions')
      .select('*')
      .in('id', (exam.question_ids as string[]) || [])
      .eq('user_id', userId);

    return (qs || []).map((q) => ({
      question: String(q.question),
      options: (q.options as string[]) || [],
      correctAnswerIndex: Number(q.correct_answer_index),
      explanation: String(q.explanation || ''),
      difficulty: String(q.difficulty || 'Medium'),
      chapter: String(q.chapter || 'General'),
      topic: String(q.topic || 'General'),
      sourceDocumentName: String(q.source_document_name || 'Study Material'),
      sourcePage: q.source_page !== null ? Number(q.source_page) : null,
    }));
  }

  const { data: attempt } = await db
    .from('exam_attempts')
    .select('id,answers')
    .eq('id', sourceId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!attempt) throw new AppError('Exam attempt not found.', 404, 'ATTEMPT_NOT_FOUND');

  return ((attempt.answers as AttemptAnswerSnapshot[]) || []).map((a) => ({
    question: a.questionSnapshot.question,
    options: a.questionSnapshot.options,
    correctAnswerIndex: a.questionSnapshot.correctAnswerIndex,
    explanation: `${a.questionSnapshot.explanation}${
      a.selectedIndex !== null
        ? ` (Your answer: ${String.fromCharCode(65 + a.selectedIndex)} — ${
            a.isCorrect ? 'Correct' : 'Incorrect'
          })`
        : ' (Unanswered)'
    }`,
    difficulty: a.questionSnapshot.difficulty,
    chapter: a.questionSnapshot.chapter,
    topic: a.questionSnapshot.topic,
    sourceDocumentName: a.questionSnapshot.sourceDocumentName,
    sourcePage: a.questionSnapshot.sourcePage,
  }));
}

async function generateAndStoreExport(options: {
  userId: string;
  accessToken?: string;
  sourceType: 'mcq_set' | 'examination' | 'attempt_results';
  sourceId: string;
  format: PdfExportFormat | 'docx';
  settings: PaperSettings;
}) {
  const questions = await loadExportQuestions(
    options.userId,
    options.accessToken,
    options.sourceType,
    options.sourceId
  );

  if (questions.length === 0) {
    throw new AppError('No questions available in the selected source.', 400, 'EMPTY_EXPORT');
  }

  const resolvedSettings: PaperSettings = {
    ...options.settings,
    maxMarks: options.settings.maxMarks || String(questions.length),
  };

  const buffer =
    options.format === 'docx'
      ? await renderQuestionsDocxBuffer(questions, resolvedSettings)
      : await renderQuestionsPdfBuffer(options.format, questions, resolvedSettings);

  const ext = options.format === 'docx' ? 'docx' : 'pdf';
  const contentType =
    options.format === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/pdf';

  const slug = sanitizeFileSlug(resolvedSettings.title);
  const fileName = `${slug}-${options.format}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const storagePath = `${options.userId}/${fileName}`;
  const db = getDbClient(options.accessToken);

  const { error: upErr } = await db.storage
    .from(env.SUPABASE_EXPORTS_BUCKET)
    .upload(storagePath, buffer, { contentType, upsert: false });

  if (upErr) {
    throw new AppError(
      `Failed to store exported document: ${upErr.message}`,
      502,
      'EXPORT_STORAGE_FAILED'
    );
  }

  const { data: record, error: dbErr } = await db
    .from('downloads')
    .insert({
      user_id: options.userId,
      title: resolvedSettings.title,
      subject: resolvedSettings.subject,
      format: options.format,
      source_type: options.sourceType,
      source_id: options.sourceId,
      file_name: fileName,
      storage_bucket: env.SUPABASE_EXPORTS_BUCKET,
      storage_path: storagePath,
      file_size: buffer.length,
      question_count: questions.length,
      settings: resolvedSettings,
    })
    .select('*')
    .single();

  if (dbErr || !record) {
    await deleteStorageObject({
      accessToken: options.accessToken,
      bucket: env.SUPABASE_EXPORTS_BUCKET,
      path: storagePath,
    });
    throw new AppError(dbErr?.message || 'Failed to record export.', 500, 'DB_INSERT_FAILED');
  }

  const downloadUrl = await createSignedStorageUrl({
    accessToken: options.accessToken,
    bucket: env.SUPABASE_EXPORTS_BUCKET,
    path: storagePath,
    expiresInSeconds: 900,
    downloadFileName: fileName,
  });

  return { download: record, downloadUrl };
}

export const createDownload = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createDownloadSchema>;
  const result = await generateAndStoreExport({
    userId: req.user!.id,
    accessToken: req.accessToken,
    ...input,
  });
  sendSuccess(res, result, 'Export generated successfully', 201);
});

export const createPdfDownload = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createPdfDownloadSchema>;
  const result = await generateAndStoreExport({
    userId: req.user!.id,
    accessToken: req.accessToken,
    ...input,
  });
  sendSuccess(res, result, 'PDF export generated successfully', 201);
});

export const createDocxDownload = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createDocxDownloadSchema>;
  const result = await generateAndStoreExport({
    userId: req.user!.id,
    accessToken: req.accessToken,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    format: 'docx',
    settings: input.settings,
  });
  sendSuccess(res, result, 'DOCX export generated successfully', 201);
});

export const listDownloads = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: downloads, error } = await db
    .from('downloads')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { downloads: downloads || [] }, 'Downloads retrieved');
});

export const getSignedDownloadUrl = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: dl } = await db
    .from('downloads')
    .select('id,storage_bucket,storage_path,file_name')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!dl) throw new AppError('Download record not found.', 404, 'DOWNLOAD_NOT_FOUND');

  const downloadUrl = await createSignedStorageUrl({
    accessToken: req.accessToken,
    bucket: dl.storage_bucket,
    path: dl.storage_path,
    expiresInSeconds: 900,
    downloadFileName: dl.file_name,
  });

  sendSuccess(res, { downloadUrl, expiresInSeconds: 900 }, 'Signed download URL generated');
});

export const streamDownloadFile = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: dl } = await db
    .from('downloads')
    .select('id,format,storage_bucket,storage_path,file_name')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!dl) throw new AppError('Download record not found.', 404, 'DOWNLOAD_NOT_FOUND');

  const buffer = await downloadPdfFromStorage({
    accessToken: req.accessToken,
    bucket: dl.storage_bucket,
    path: dl.storage_path,
  });

  const mime =
    dl.format === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/pdf';

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(dl.file_name)}"`);
  res.send(buffer);
});

export const deleteDownload = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: dl } = await db
    .from('downloads')
    .select('id,storage_bucket,storage_path')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!dl) throw new AppError('Download record not found.', 404, 'DOWNLOAD_NOT_FOUND');

  await deleteStorageObject({
    accessToken: req.accessToken,
    bucket: dl.storage_bucket,
    path: dl.storage_path,
  });

  await db.from('downloads').delete().eq('id', dl.id).eq('user_id', req.user!.id);
  sendSuccess(res, { deletedId: dl.id }, 'Download deleted');
});
