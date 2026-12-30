import type { Request, Response } from 'express';
import type { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  buildAnswerSnapshots,
  gradeAndFinalizeAttempt,
  sanitizeInProgressAttempt,
  type AttemptAnswerSnapshot,
} from '../services/exam/exam.service.js';
import type { saveAnswersSchema, startPracticeSchema } from '../validators/practice.validators.js';

export const startPractice = asyncHandler(async (req: Request, res: Response) => {
  const { mcqSetId, questionIds, title, durationMinutes } = req.body as z.infer<
    typeof startPracticeSchema
  >;
  const db = getDbClient(req.accessToken);

  let questions: Array<Record<string, unknown>> = [];
  let resolvedTitle = title || 'Practice Session';
  let resolvedSubject = 'General';
  let resolvedSetId: string | null = null;

  if (mcqSetId) {
    const { data: setRow } = await db
      .from('mcq_sets')
      .select('id,title,subject')
      .eq('id', mcqSetId)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (!setRow) throw new AppError('MCQ set not found.', 404, 'MCQ_SET_NOT_FOUND');

    const { data: qRows } = await db
      .from('questions')
      .select('*')
      .eq('mcq_set_id', setRow.id)
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: true });

    questions = (qRows || []) as Array<Record<string, unknown>>;
    resolvedTitle = title || setRow.title;
    resolvedSubject = setRow.subject || 'General';
    resolvedSetId = setRow.id;
  } else if (questionIds && questionIds.length > 0) {
    const { data: qRows } = await db
      .from('questions')
      .select('*')
      .in('id', questionIds)
      .eq('user_id', req.user!.id);
    questions = (qRows || []) as Array<Record<string, unknown>>;
  } else {
    throw new AppError('Provide mcqSetId or questionIds to start practice.', 400, 'MISSING_QUESTIONS');
  }

  if (questions.length === 0) {
    throw new AppError('No questions found in this selection.', 400, 'EMPTY_QUESTION_SET');
  }

  const durationSeconds = (durationMinutes || Math.max(5, Math.ceil(questions.length * 1.2))) * 60;
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + durationSeconds * 1000);

  const { data: attempt, error } = await db
    .from('exam_attempts')
    .insert({
      user_id: req.user!.id,
      mode: 'practice',
      mcq_set_id: resolvedSetId,
      title: resolvedTitle,
      subject: resolvedSubject,
      total_questions: questions.length,
      max_score: questions.length,
      duration_seconds: durationSeconds,
      started_at: startedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: 'in_progress',
      answers: buildAnswerSnapshots(questions),
    })
    .select('*')
    .single();

  if (error || !attempt) {
    throw new AppError(error?.message || 'Could not start practice session.', 500, 'DB_INSERT_FAILED');
  }

  sendSuccess(res, { attempt: sanitizeInProgressAttempt(attempt) }, 'Practice session started', 201);
});

export const listPracticeAttempts = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: attempts, error } = await db
    .from('exam_attempts')
    .select(
      'id,user_id,mode,mcq_set_id,examination_id,title,subject,total_questions,answered_count,correct_count,incorrect_count,unanswered_count,raw_score,net_score,max_score,percentage,passed,negative_marking,passing_percentage,time_taken_seconds,duration_seconds,expires_at,status,started_at,completed_at,created_at'
    )
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { attempts: attempts || [] }, 'Attempts listed');
});

export const getPracticeAttempt = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: attempt, error } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!attempt) throw new AppError('Practice session not found.', 404, 'ATTEMPT_NOT_FOUND');

  // Auto-expire if timer has elapsed
  if (
    attempt.status === 'in_progress' &&
    Date.now() > new Date(attempt.expires_at).getTime() + 15_000
  ) {
    const finalized = await gradeAndFinalizeAttempt({
      attemptId: attempt.id,
      userId: req.user!.id,
      accessToken: req.accessToken,
      forceExpire: true,
    });
    sendSuccess(res, { attempt: finalized }, 'Practice session expired and auto-submitted');
    return;
  }

  sendSuccess(res, { attempt: sanitizeInProgressAttempt(attempt) }, 'Practice session loaded');
});

export const savePracticeAnswers = asyncHandler(async (req: Request, res: Response) => {
  const { answers: incoming, timeTakenSeconds } = req.body as z.infer<typeof saveAnswersSchema>;
  const db = getDbClient(req.accessToken);

  const { data: attempt, error } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!attempt) throw new AppError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
  if (attempt.status !== 'in_progress') {
    throw new AppError('Cannot modify a submitted or expired session.', 400, 'ATTEMPT_LOCKED');
  }

  const incomingMap = new Map(incoming.map((i) => [i.questionId, i]));
  const updatedAnswers = ((attempt.answers as AttemptAnswerSnapshot[]) || []).map((ans) => {
    const upd = incomingMap.get(ans.questionId);
    if (!upd) return ans;
    return {
      ...ans,
      selectedIndex: upd.selectedIndex,
      isMarkedForReview: upd.isMarkedForReview,
    };
  });

  const answeredCount = updatedAnswers.filter((a) => a.selectedIndex !== null).length;

  const { error: updErr } = await db
    .from('exam_attempts')
    .update({
      answers: updatedAnswers,
      answered_count: answeredCount,
      ...(timeTakenSeconds !== undefined ? { time_taken_seconds: timeTakenSeconds } : {}),
    })
    .eq('id', attempt.id)
    .eq('user_id', req.user!.id);

  if (updErr) throw new AppError(updErr.message, 500, 'DB_UPDATE_FAILED');
  sendSuccess(res, { answeredCount }, 'Answers saved');
});

export const submitPracticeAttempt = asyncHandler(async (req: Request, res: Response) => {
  const { answers, timeTakenSeconds } = req.body as z.infer<typeof saveAnswersSchema>;
  const finalized = await gradeAndFinalizeAttempt({
    attemptId: String(req.params.id),
    userId: req.user!.id,
    accessToken: req.accessToken,
    incomingAnswers: answers,
    clientElapsedSeconds: timeTakenSeconds,
  });

  sendSuccess(res, { attempt: finalized }, 'Practice test graded and submitted');
});

export const getPracticeResult = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: attempt, error } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!attempt) throw new AppError('Result not found.', 404, 'ATTEMPT_NOT_FOUND');

  if (attempt.status === 'in_progress') {
    throw new AppError('Submit the test before viewing final results.', 400, 'NOT_SUBMITTED');
  }

  sendSuccess(res, { result: attempt }, 'Practice result retrieved');
});

export const retakePracticeAttempt = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: prev } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!prev) throw new AppError('Previous attempt not found.', 404, 'ATTEMPT_NOT_FOUND');

  const prevAnswers = (prev.answers as AttemptAnswerSnapshot[]) || [];
  const resetAnswers = prevAnswers.map((a) => ({
    ...a,
    selectedIndex: null,
    isCorrect: false,
    isMarkedForReview: false,
  }));

  const durationSeconds = Number(prev.duration_seconds) || 1800;
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + durationSeconds * 1000);

  const { data: attempt, error } = await db
    .from('exam_attempts')
    .insert({
      user_id: req.user!.id,
      mode: prev.mode,
      mcq_set_id: prev.mcq_set_id,
      examination_id: prev.examination_id,
      title: prev.title,
      subject: prev.subject,
      total_questions: resetAnswers.length,
      max_score: resetAnswers.length,
      negative_marking: prev.negative_marking,
      passing_percentage: prev.passing_percentage,
      duration_seconds: durationSeconds,
      started_at: startedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: 'in_progress',
      answers: resetAnswers,
    })
    .select('*')
    .single();

  if (error || !attempt) {
    throw new AppError(error?.message || 'Failed to start retake.', 500, 'DB_INSERT_FAILED');
  }

  sendSuccess(res, { attempt: sanitizeInProgressAttempt(attempt) }, 'Retake session started', 201);
});

export const practiceIncorrectOnly = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: prev } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (!prev) throw new AppError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');

  const wrong = ((prev.answers as AttemptAnswerSnapshot[]) || []).filter((a) => !a.isCorrect);
  if (wrong.length === 0) {
    throw new AppError('No incorrect questions to drill in this attempt!', 400, 'NO_INCORRECT');
  }

  const durationSeconds = Math.max(300, wrong.length * 75);
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + durationSeconds * 1000);

  const { data: attempt, error } = await db
    .from('exam_attempts')
    .insert({
      user_id: req.user!.id,
      mode: 'incorrect_review',
      mcq_set_id: prev.mcq_set_id,
      examination_id: prev.examination_id,
      title: `${prev.title} — Incorrect Drill`,
      subject: prev.subject,
      total_questions: wrong.length,
      max_score: wrong.length,
      duration_seconds: durationSeconds,
      started_at: startedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: 'in_progress',
      answers: wrong.map((a) => ({
        ...a,
        selectedIndex: null,
        isCorrect: false,
        isMarkedForReview: false,
      })),
    })
    .select('*')
    .single();

  if (error || !attempt) {
    throw new AppError(error?.message || 'Failed to start incorrect drill.', 500, 'DB_INSERT_FAILED');
  }

  sendSuccess(res, { attempt: sanitizeInProgressAttempt(attempt) }, 'Incorrect drill started', 201);
});
