import { getDbClient } from '../../config/supabase.js';
import { AppError } from '../../utils/AppError.js';

export interface AttemptAnswerSnapshot {
  questionId: string;
  selectedIndex: number | null;
  isCorrect: boolean;
  isMarkedForReview: boolean;
  questionSnapshot: {
    question: string;
    options: string[];
    correctAnswerIndex: number;
    explanation: string;
    difficulty: string;
    chapter: string;
    topic: string;
    sourceDocumentName: string;
    sourcePage: number | null;
  };
}

export interface IncomingAnswerItem {
  questionId: string;
  selectedIndex: number | null;
  isMarkedForReview: boolean;
}

export function sanitizeInProgressAttempt(attempt: Record<string, unknown>) {
  if (attempt.status !== 'in_progress') return attempt;
  const answers = Array.isArray(attempt.answers)
    ? (attempt.answers as AttemptAnswerSnapshot[]).map((a) => ({
        ...a,
        questionSnapshot: {
          ...a.questionSnapshot,
          correctAnswerIndex: -1,
          explanation: '',
        },
      }))
    : [];
  return { ...attempt, answers };
}

export function buildAnswerSnapshots(questions: Array<Record<string, unknown>>): AttemptAnswerSnapshot[] {
  return questions.map((q) => ({
    questionId: String(q.id),
    selectedIndex: null,
    isCorrect: false,
    isMarkedForReview: false,
    questionSnapshot: {
      question: String(q.question || ''),
      options: (q.options as string[]) || [],
      correctAnswerIndex: Number(q.correct_answer_index ?? 0),
      explanation: String(q.explanation || ''),
      difficulty: String(q.difficulty || 'Medium'),
      chapter: String(q.chapter || 'General'),
      topic: String(q.topic || 'General'),
      sourceDocumentName: String(q.source_document_name || 'Study Document'),
      sourcePage: q.source_page !== null && q.source_page !== undefined ? Number(q.source_page) : null,
    },
  }));
}

/**
 * Computes scoring, negative marking, passing status, and server-side expiry deterministically.
 */
export function evaluateAttemptScoring(options: {
  answers: AttemptAnswerSnapshot[];
  incomingAnswers?: IncomingAnswerItem[];
  negativeMarking: number;
  passingPercentage: number | null;
  startedAt: string;
  expiresAt: string;
  durationSeconds: number;
  clientElapsedSeconds?: number;
  forceExpire?: boolean;
  now?: Date;
}) {
  const now = options.now ?? new Date();
  const startedAt = new Date(options.startedAt);
  const expiresAt = new Date(options.expiresAt);
  const serverElapsed = Math.max(1, Math.floor((now.getTime() - startedAt.getTime()) / 1000));
  const durationSeconds = Number(options.durationSeconds) || 1800;

  // Enforce server-side timer expiry with 15s network grace window
  const timedOut = Boolean(options.forceExpire || now.getTime() > expiresAt.getTime() + 15_000);
  const effectiveElapsed = Math.min(
    durationSeconds,
    Math.max(1, options.clientElapsedSeconds ?? serverElapsed)
  );

  const answers = options.answers.map((orig) => ({ ...orig }));
  const incomingMap = new Map((options.incomingAnswers || []).map((i) => [i.questionId, i]));

  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const ans of answers) {
    const upd = incomingMap.get(ans.questionId);
    if (upd !== undefined) {
      ans.selectedIndex = upd.selectedIndex;
      ans.isMarkedForReview = Boolean(upd.isMarkedForReview);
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

  const totalQuestions = answers.length;
  const negMark = Number(options.negativeMarking || 0);
  const rawScore = correctCount;
  const netScore = Math.round((correctCount - incorrectCount * negMark) * 100) / 100;
  const maxScore = totalQuestions;
  const percentage =
    maxScore > 0 ? Math.max(0, Math.round((netScore / maxScore) * 1000) / 10) : 0;

  const passingPct =
    options.passingPercentage !== null && options.passingPercentage !== undefined
      ? Number(options.passingPercentage)
      : null;

  return {
    answers,
    answered_count: answeredCount,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    unanswered_count: unansweredCount,
    raw_score: rawScore,
    net_score: netScore,
    max_score: maxScore,
    percentage,
    passed: passingPct !== null ? percentage >= passingPct : null,
    time_taken_seconds: timedOut ? durationSeconds : effectiveElapsed,
    status: (timedOut ? 'expired' : 'completed') as 'expired' | 'completed',
    completed_at: now.toISOString(),
  };
}

/**
 * Computes grading exclusively on the server using stored question snapshots.
 * Client-supplied scores or correctness flags are never accepted.
 */
export async function gradeAndFinalizeAttempt(options: {
  attemptId: string;
  userId: string;
  accessToken?: string;
  incomingAnswers?: IncomingAnswerItem[];
  clientElapsedSeconds?: number;
  forceExpire?: boolean;
}) {
  const db = getDbClient(options.accessToken);
  const { data: attempt, error } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', options.attemptId)
    .eq('user_id', options.userId)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!attempt) throw new AppError('Attempt not found.', 404, 'ATTEMPT_NOT_FOUND');

  if (attempt.status === 'completed' || attempt.status === 'expired') {
    return attempt;
  }

  const gradedPayload = evaluateAttemptScoring({
    answers: (attempt.answers as AttemptAnswerSnapshot[]) || [],
    incomingAnswers: options.incomingAnswers,
    negativeMarking: Number(attempt.negative_marking || 0),
    passingPercentage:
      attempt.passing_percentage !== null && attempt.passing_percentage !== undefined
        ? Number(attempt.passing_percentage)
        : null,
    startedAt: attempt.started_at,
    expiresAt: attempt.expires_at,
    durationSeconds: Number(attempt.duration_seconds) || 1800,
    clientElapsedSeconds: options.clientElapsedSeconds,
    forceExpire: options.forceExpire,
  });

  const { data: finalized, error: updErr } = await db
    .from('exam_attempts')
    .update(gradedPayload)
    .eq('id', attempt.id)
    .eq('user_id', options.userId)
    .select('*')
    .single();

  if (updErr || !finalized) {
    throw new AppError(updErr?.message || 'Failed to finalize attempt.', 500, 'DB_UPDATE_FAILED');
  }

  return finalized;
}
