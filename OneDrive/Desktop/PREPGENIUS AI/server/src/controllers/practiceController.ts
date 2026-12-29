import type { Request, Response } from 'express';
import { z } from 'zod';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { ExamAttempt, type IAttemptAnswer } from '../models/ExamAttempt.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const startPracticeSchema = z.object({
  mcqSetId: z.string().optional(),
  questionIds: z.array(z.string()).optional(),
  title: z.string().trim().optional(),
  durationMinutes: z.coerce.number().int().min(1).max(240).optional(),
});

export const saveAttemptProgressSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      selectedIndex: z.number().int().min(0).max(3).nullable(),
      isMarkedForReview: z.boolean().default(false),
    })
  ),
  timeTakenSeconds: z.coerce.number().int().min(0).default(0),
});

export const startPracticeAttempt = asyncHandler(async (req: Request, res: Response) => {
  const { mcqSetId, questionIds, title, durationMinutes } = req.body as z.infer<
    typeof startPracticeSchema
  >;

  let questions;
  let resolvedTitle = title || 'Practice Session';
  let resolvedSubject = 'General';
  let resolvedMcqSetId = undefined;

  if (mcqSetId) {
    const mcqSet = await MCQSet.findOne({ _id: mcqSetId, userId: req.user!._id });
    if (!mcqSet) throw new AppError('MCQ set not found.', 404, 'NOT_FOUND');
    questions = await Question.find({ mcqSetId: mcqSet._id, userId: req.user!._id }).sort({
      createdAt: 1,
    });
    resolvedTitle = title || mcqSet.title;
    resolvedSubject = mcqSet.subject;
    resolvedMcqSetId = mcqSet._id;
  } else if (questionIds && questionIds.length > 0) {
    questions = await Question.find({ _id: { $in: questionIds }, userId: req.user!._id });
  } else {
    throw new AppError('Provide an MCQ set or question IDs to start practicing.', 400, 'MISSING_QUESTIONS');
  }

  if (questions.length === 0) {
    throw new AppError('No questions available in this selection.', 400, 'EMPTY_SET');
  }

  const durationSec = (durationMinutes || Math.max(5, Math.ceil(questions.length * 1.2))) * 60;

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
    mode: 'practice',
    mcqSetId: resolvedMcqSetId,
    title: resolvedTitle,
    subject: resolvedSubject,
    totalQuestions: questions.length,
    maxScore: questions.length,
    durationSeconds: durationSec,
    status: 'in_progress',
    startedAt: new Date(),
    answers,
  });

  res.status(201).json({ success: true, attempt });
});

export const listAttempts = asyncHandler(async (req: Request, res: Response) => {
  const attempts = await ExamAttempt.find({ userId: req.user!._id })
    .select('-answers')
    .sort({ createdAt: -1 });

  res.json({ success: true, attempts });
});

export const getAttempt = asyncHandler(async (req: Request, res: Response) => {
  const attempt = await ExamAttempt.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!attempt) throw new AppError('Attempt not found.', 404, 'NOT_FOUND');

  // Hide correct answers while attempt is in progress in mock_exam mode?
  // Wait: returning sanitized or full attempt — in practice & mock mode, hide answer key until completed!
  if (attempt.status === 'in_progress') {
    const obj = attempt.toObject();
    obj.answers = obj.answers.map((a) => ({
      ...a,
      questionSnapshot: {
        ...a.questionSnapshot,
        correctAnswerIndex: -1,
        explanation: '',
      },
    }));
    res.json({ success: true, attempt: obj });
    return;
  }

  res.json({ success: true, attempt });
});

export const saveAttemptProgress = asyncHandler(async (req: Request, res: Response) => {
  const { answers: incoming, timeTakenSeconds } = req.body as z.infer<
    typeof saveAttemptProgressSchema
  >;

  const attempt = await ExamAttempt.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!attempt) throw new AppError('Attempt not found.', 404, 'NOT_FOUND');
  if (attempt.status === 'completed') {
    throw new AppError('Cannot modify an already submitted attempt.', 400, 'ALREADY_SUBMITTED');
  }

  const incomingMap = new Map(incoming.map((i) => [i.questionId, i]));
  attempt.answers.forEach((ans) => {
    const upd = incomingMap.get(ans.questionId.toString());
    if (upd) {
      ans.selectedIndex = upd.selectedIndex;
      ans.isMarkedForReview = upd.isMarkedForReview;
    }
  });
  attempt.timeTakenSeconds = timeTakenSeconds;

  await attempt.save();
  res.json({ success: true, message: 'Progress saved.' });
});

export const submitAttempt = asyncHandler(async (req: Request, res: Response) => {
  const { answers: incoming, timeTakenSeconds } = req.body as z.infer<
    typeof saveAttemptProgressSchema
  >;

  const attempt = await ExamAttempt.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!attempt) throw new AppError('Attempt not found.', 404, 'NOT_FOUND');
  if (attempt.status === 'completed') {
    res.json({ success: true, attempt });
    return;
  }

  const incomingMap = new Map(incoming.map((i) => [i.questionId, i]));

  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const ans of attempt.answers) {
    const upd = incomingMap.get(ans.questionId.toString());
    if (upd !== undefined) {
      ans.selectedIndex = upd.selectedIndex;
      ans.isMarkedForReview = upd.isMarkedForReview;
    }

    if (ans.selectedIndex === null || ans.selectedIndex === undefined) {
      ans.isCorrect = false;
      unansweredCount++;
    } else {
      answeredCount++;
      if (ans.selectedIndex === ans.questionSnapshot.correctAnswerIndex) {
        ans.isCorrect = true;
        correctCount++;
      } else {
        ans.isCorrect = false;
        incorrectCount++;
      }
    }
  }

  const totalQuestions = attempt.answers.length;
  const rawScore = correctCount;
  const netScore = Math.round((correctCount - incorrectCount * (attempt.negativeMarking || 0)) * 100) / 100;
  const maxScore = totalQuestions;
  const percentage =
    maxScore > 0 ? Math.max(0, Math.round((netScore / maxScore) * 1000) / 10) : 0;

  attempt.answeredCount = answeredCount;
  attempt.correctCount = correctCount;
  attempt.incorrectCount = incorrectCount;
  attempt.unansweredCount = unansweredCount;
  attempt.rawScore = rawScore;
  attempt.netScore = netScore;
  attempt.maxScore = maxScore;
  attempt.percentage = percentage;
  attempt.passed =
    attempt.passingPercentage !== null ? percentage >= attempt.passingPercentage : null;
  attempt.timeTakenSeconds = Math.max(1, timeTakenSeconds || attempt.timeTakenSeconds);
  attempt.status = 'completed';
  attempt.completedAt = new Date();

  await attempt.save();
  res.json({ success: true, attempt });
});

export const practiceIncorrectQuestions = asyncHandler(async (req: Request, res: Response) => {
  const prev = await ExamAttempt.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!prev) throw new AppError('Previous attempt not found.', 404, 'NOT_FOUND');

  const wrongAnswers = prev.answers.filter((a) => !a.isCorrect);
  if (wrongAnswers.length === 0) {
    throw new AppError('You answered every question correctly in this test!', 400, 'NO_INCORRECT');
  }

  const newAttempt = await ExamAttempt.create({
    userId: req.user!._id,
    mode: 'incorrect_review',
    mcqSetId: prev.mcqSetId,
    examinationId: prev.examinationId,
    title: `${prev.title} — Incorrect Review`,
    subject: prev.subject,
    totalQuestions: wrongAnswers.length,
    maxScore: wrongAnswers.length,
    durationSeconds: Math.max(300, wrongAnswers.length * 75),
    status: 'in_progress',
    startedAt: new Date(),
    answers: wrongAnswers.map((a) => ({
      questionId: a.questionId,
      selectedIndex: null,
      isCorrect: false,
      isMarkedForReview: false,
      questionSnapshot: a.questionSnapshot,
    })),
  });

  res.status(201).json({ success: true, attempt: newAttempt });
});
