import type { Request, Response } from 'express';
import { z } from 'zod';
import { Question } from '../models/Question.js';
import { Chapter } from '../models/Chapter.js';
import { Examination } from '../models/Examination.js';
import { ExamAttempt, type IAttemptAnswer } from '../models/ExamAttempt.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createExamSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(1).max(100),
  documentIds: z.array(z.string()).optional().default([]),
  chapterIds: z.array(z.string()).optional().default([]),
  mcqSetId: z.string().optional(),
  questionCount: z.coerce.number().int().min(1).max(100),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  durationMinutes: z.coerce.number().int().min(5).max(360).default(30),
  negativeMarking: z.coerce.number().min(0).max(2).default(0),
  passingPercentage: z.coerce.number().min(1).max(100).default(50),
  instructions: z.string().trim().max(1000).optional(),
});

export const createExamination = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof createExamSchema>;

  const query: Record<string, unknown> = { userId: req.user!._id };
  if (input.mcqSetId) {
    query.mcqSetId = input.mcqSetId;
  } else {
    if (input.documentIds.length > 0) {
      query.sourceDocumentId = { $in: input.documentIds };
    }
    if (input.chapterIds.length > 0) {
      const chapters = await Chapter.find({ _id: { $in: input.chapterIds }, userId: req.user!._id });
      const chTitles = chapters.map((c) => c.title);
      query.$or = [{ chapterId: { $in: input.chapterIds } }, { chapter: { $in: chTitles } }];
    }
  }

  if (input.difficulty !== 'mixed') {
    query.difficulty = input.difficulty;
  }

  let matchingQuestions = await Question.find(query);
  // Fallback if difficulty filter was too strict
  if (matchingQuestions.length === 0 && input.difficulty !== 'mixed') {
    delete query.difficulty;
    matchingQuestions = await Question.find(query);
  }

  if (matchingQuestions.length === 0) {
    throw new AppError(
      'No generated MCQs match these criteria yet. Generate MCQs for your selected documents/chapters first.',
      400,
      'NO_MATCHING_QUESTIONS'
    );
  }

  // Shuffle and slice up to requested questionCount
  const shuffled = [...matchingQuestions].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, input.questionCount);

  const chapterNames = Array.from(new Set(selected.map((q) => q.chapter).filter(Boolean)));

  const exam = await Examination.create({
    userId: req.user!._id,
    title: input.title,
    subject: input.subject,
    documentIds: input.documentIds,
    chapterIds: input.chapterIds,
    chapterNames,
    mcqSetId: input.mcqSetId,
    questionIds: selected.map((q) => q._id),
    questionCount: selected.length,
    difficulty: input.difficulty,
    durationMinutes: input.durationMinutes,
    negativeMarking: input.negativeMarking,
    passingPercentage: input.passingPercentage,
    instructions:
      input.instructions ||
      `Time limit: ${input.durationMinutes} minutes. Passing threshold: ${input.passingPercentage}%.${
        input.negativeMarking > 0
          ? ` Negative marking: -${input.negativeMarking} per wrong answer.`
          : ' No negative marking.'
      }`,
  });

  res.status(201).json({ success: true, examination: exam });
});

export const listExaminations = asyncHandler(async (req: Request, res: Response) => {
  const examinations = await Examination.find({ userId: req.user!._id }).sort({ createdAt: -1 });
  res.json({ success: true, examinations });
});

export const getExamination = asyncHandler(async (req: Request, res: Response) => {
  const examination = await Examination.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!examination) throw new AppError('Mock examination not found.', 404, 'NOT_FOUND');
  res.json({ success: true, examination });
});

export const startExaminationAttempt = asyncHandler(async (req: Request, res: Response) => {
  const exam = await Examination.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!exam) throw new AppError('Mock examination not found.', 404, 'NOT_FOUND');

  const questions = await Question.find({
    _id: { $in: exam.questionIds },
    userId: req.user!._id,
  });

  if (questions.length === 0) {
    throw new AppError('Questions for this mock examination are no longer available.', 400, 'EMPTY_EXAM');
  }

  const answers: IAttemptAnswer[] = questions.map((q) => ({
    questionId: q._id as IAttemptAnswer['questionId'],
    selectedIndex: null,
    isCorrect: false,
    isMarkedForReview: false,
    questionSnapshot: {
      question: q.question,
      options: q.options,
      correctAnswerIndex: q.correctAnswerIndex,
      explanation: q.explanation,
      difficulty: q.difficulty,
      chapter: q.chapter,
      topic: q.topic,
      sourceDocumentName: q.sourceDocumentName,
      pageReference: q.pageReference,
    },
  }));

  const attempt = await ExamAttempt.create({
    userId: req.user!._id,
    mode: 'mock_exam',
    examinationId: exam._id,
    mcqSetId: exam.mcqSetId,
    title: exam.title,
    subject: exam.subject,
    totalQuestions: questions.length,
    maxScore: questions.length,
    negativeMarking: exam.negativeMarking,
    passingPercentage: exam.passingPercentage,
    durationSeconds: exam.durationMinutes * 60,
    status: 'in_progress',
    startedAt: new Date(),
    answers,
  });

  res.status(201).json({ success: true, attempt, examination: exam });
});

export const deleteExamination = asyncHandler(async (req: Request, res: Response) => {
  const exam = await Examination.findOneAndDelete({ _id: req.params.id, userId: req.user!._id });
  if (!exam) throw new AppError('Mock examination not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Mock examination deleted.' });
});
