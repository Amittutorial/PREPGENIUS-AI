import fs from 'fs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { Examination } from '../models/Examination.js';
import { ExamAttempt } from '../models/ExamAttempt.js';
import { Download } from '../models/Download.js';
import { generateExportArtifact, type ExportQuestionItem } from '../services/exportService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { safeUnlink } from '../utils/pdfMagic.js';

export const createExportSchema = z.object({
  sourceType: z.enum(['mcq_set', 'examination', 'attempt_results']),
  sourceId: z.string().min(1),
  format: z.enum(['questions_pdf', 'answer_key_pdf', 'explanations_pdf', 'docx', 'exam_paper_pdf']),
  settings: z.object({
    title: z.string().trim().min(1).max(180),
    subject: z.string().trim().max(100).default('General'),
    studentName: z.string().trim().max(120).optional().default(''),
    examDate: z.string().trim().max(60).optional().default(''),
    duration: z.string().trim().max(60).optional().default('60 mins'),
    maxMarks: z.string().trim().max(40).optional().default(''),
    instructions: z.string().trim().max(1000).optional().default(''),
    includePageNumbers: z.boolean().default(true),
    headerText: z.string().trim().max(120).optional().default('PrepGenius AI'),
    footerText: z.string().trim().max(120).optional().default('Upload. Understand. Practice. Achieve.'),
  }),
});

export const createExport = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createExportSchema>;
  let questions: ExportQuestionItem[] = [];

  if (input.sourceType === 'mcq_set') {
    const mcqSet = await MCQSet.findOne({ _id: input.sourceId, userId: req.user!._id });
    if (!mcqSet) throw new AppError('MCQ set not found.', 404, 'NOT_FOUND');
    const qs = await Question.find({ mcqSetId: mcqSet._id, userId: req.user!._id }).sort({ createdAt: 1 });
    questions = qs.map((q) => ({
      question: q.question,
      options: q.options,
      correctAnswerIndex: q.correctAnswerIndex,
      explanation: q.explanation,
      difficulty: q.difficulty,
      chapter: q.chapter,
      topic: q.topic,
      sourceDocumentName: q.sourceDocumentName,
      pageReference: q.pageReference,
    }));
  } else if (input.sourceType === 'examination') {
    const exam = await Examination.findOne({ _id: input.sourceId, userId: req.user!._id });
    if (!exam) throw new AppError('Examination not found.', 404, 'NOT_FOUND');
    const qs = await Question.find({ _id: { $in: exam.questionIds }, userId: req.user!._id });
    questions = qs.map((q) => ({
      question: q.question,
      options: q.options,
      correctAnswerIndex: q.correctAnswerIndex,
      explanation: q.explanation,
      difficulty: q.difficulty,
      chapter: q.chapter,
      topic: q.topic,
      sourceDocumentName: q.sourceDocumentName,
      pageReference: q.pageReference,
    }));
  } else if (input.sourceType === 'attempt_results') {
    const attempt = await ExamAttempt.findOne({ _id: input.sourceId, userId: req.user!._id });
    if (!attempt) throw new AppError('Exam attempt not found.', 404, 'NOT_FOUND');
    questions = attempt.answers.map((a) => ({
      question: a.questionSnapshot.question,
      options: a.questionSnapshot.options,
      correctAnswerIndex: a.questionSnapshot.correctAnswerIndex,
      explanation: `${a.questionSnapshot.explanation}${
        a.selectedIndex !== null
          ? ` (Your selected answer: ${String.fromCharCode(65 + a.selectedIndex)} — ${
              a.isCorrect ? 'Correct' : 'Incorrect'
            })`
          : ' (Unanswered)'
      }`,
      difficulty: a.questionSnapshot.difficulty,
      chapter: a.questionSnapshot.chapter,
      topic: a.questionSnapshot.topic,
      sourceDocumentName: a.questionSnapshot.sourceDocumentName,
      pageReference: a.questionSnapshot.pageReference,
      selectedIndex: a.selectedIndex,
    }));
  }

  if (questions.length === 0) {
    throw new AppError('No questions available in the selected source.', 400, 'EMPTY_EXPORT');
  }

  const resolvedSettings = {
    ...input.settings,
    maxMarks: input.settings.maxMarks || String(questions.length),
  };

  const artifact = await generateExportArtifact({
    userId: req.user!._id.toString(),
    format: input.format,
    questions,
    settings: resolvedSettings,
  });

  const download = await Download.create({
    userId: req.user!._id,
    title: resolvedSettings.title,
    subject: resolvedSettings.subject,
    format: input.format,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    fileName: artifact.fileName,
    filePath: artifact.filePath,
    fileSize: artifact.fileSize,
    questionCount: questions.length,
    settings: resolvedSettings,
  });

  res.status(201).json({ success: true, download });
});

export const listDownloads = asyncHandler(async (req: Request, res: Response) => {
  const downloads = await Download.find({ userId: req.user!._id }).sort({ createdAt: -1 });
  res.json({ success: true, downloads });
});

export const streamDownloadFile = asyncHandler(async (req: Request, res: Response) => {
  const record = await Download.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!record) throw new AppError('Download record not found.', 404, 'NOT_FOUND');

  if (!fs.existsSync(record.filePath)) {
    throw new AppError('Exported file is missing from storage.', 404, 'FILE_MISSING');
  }

  const mime =
    record.format === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/pdf';

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(record.fileName)}"`);
  fs.createReadStream(record.filePath).pipe(res);
});

export const deleteDownload = asyncHandler(async (req: Request, res: Response) => {
  const record = await Download.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!record) throw new AppError('Download record not found.', 404, 'NOT_FOUND');

  await safeUnlink(record.filePath);
  await Download.deleteOne({ _id: record._id });
  res.json({ success: true, message: 'Download deleted.' });
});
