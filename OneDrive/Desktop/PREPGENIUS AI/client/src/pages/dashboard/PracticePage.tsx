import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Play,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Download,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ExamAttempt, MCQSet } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PracticePage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const attemptId = searchParams.get('attemptId') || '';

  const [currentIdx, setCurrentIdx] = useState(0);
  const [localAnswers, setLocalAnswers] = useState<
    Record<string, { selectedIndex: number | null; isMarkedForReview: boolean }>
  >({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'incorrect' | 'unanswered'>('all');

  const { data: mcqSets = [] } = useQuery<MCQSet[]>({
    queryKey: ['mcq-sets'],
    queryFn: async () => {
      const res = await api.get<{ mcqSets: MCQSet[] }>('/mcq/sets');
      return res.data.mcqSets.filter((s) => s.status === 'completed');
    },
  });

  const { data: pastAttempts = [] } = useQuery<ExamAttempt[]>({
    queryKey: ['attempts'],
    queryFn: async () => {
      const res = await api.get<{ attempts: ExamAttempt[] }>('/practice');
      return res.data.attempts;
    },
  });

  const { data: activeAttempt, refetch: refetchAttempt } = useQuery<ExamAttempt | null>({
    queryKey: ['attempt', attemptId],
    queryFn: async () => {
      if (!attemptId) return null;
      const res = await api.get<{ attempt: ExamAttempt }>(`/practice/${attemptId}`);
      return res.data.attempt;
    },
    enabled: Boolean(attemptId),
  });

  useEffect(() => {
    if (!activeAttempt) return;
    setCurrentIdx(0);
    const map: Record<string, { selectedIndex: number | null; isMarkedForReview: boolean }> = {};
    activeAttempt.answers.forEach((a) => {
      map[a.questionId] = {
        selectedIndex: a.selectedIndex,
        isMarkedForReview: a.isMarkedForReview,
      };
    });
    setLocalAnswers(map);
    setElapsedSec(activeAttempt.timeTakenSeconds || 0);
    setRemainingSec(Math.max(10, activeAttempt.durationSeconds - (activeAttempt.timeTakenSeconds || 0)));
  }, [activeAttempt?._id, activeAttempt?.status]);

  // Countdown timer when attempt is active
  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== 'in_progress') return;
    const interval = setInterval(() => {
      setElapsedSec((e) => e + 1);
      setRemainingSec((r) => {
        if (r <= 1) {
          clearInterval(interval);
          void handleSubmit();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAttempt?._id, activeAttempt?.status]);

  const handleStartSet = async (mcqSetId: string) => {
    try {
      const res = await api.post<{ attempt: ExamAttempt }>('/practice/start', { mcqSetId });
      setSearchParams({ attemptId: res.data.attempt._id });
    } catch (err) {
      showToast({ kind: 'error', title: 'Could not start quiz', message: getApiErrorMessage(err) });
    }
  };

  const handleSubmit = async () => {
    if (!activeAttempt || submitting) return;
    setSubmitting(true);
    try {
      const payload = activeAttempt.answers.map((a) => ({
        questionId: a.questionId,
        selectedIndex: localAnswers[a.questionId]?.selectedIndex ?? null,
        isMarkedForReview: localAnswers[a.questionId]?.isMarkedForReview ?? false,
      }));
      await api.post(`/practice/${activeAttempt._id}/submit`, {
        answers: payload,
        timeTakenSeconds: elapsedSec,
      });
      await refetchAttempt();
      await queryClient.invalidateQueries({ queryKey: ['attempts'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast({ kind: 'success', title: 'Test submitted and graded' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Submission failed', message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePracticeIncorrect = async () => {
    if (!activeAttempt) return;
    try {
      const res = await api.post<{ attempt: ExamAttempt }>(
        `/practice/${activeAttempt._id}/practice-incorrect`
      );
      setSearchParams({ attemptId: res.data.attempt._id });
    } catch (err) {
      showToast({ kind: 'info', title: 'Cannot start incorrect drill', message: getApiErrorMessage(err) });
    }
  };

  const handleSaveQuestion = async (questionId: string) => {
    try {
      const res = await api.post<{ saved: boolean }>(`/mcq/questions/${questionId}/save`, {});
      showToast({ kind: 'info', title: res.data.saved ? 'Question bookmarked' : 'Bookmark removed' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Action failed', message: getApiErrorMessage(err) });
    }
  };

  // Mode 1: Selector Hub (no attemptId selected)
  if (!attemptId || !activeAttempt) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Interactive Practice Mode
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Launch a timed practice quiz from any MCQ set or review your previous attempts.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <GlassCard className="space-y-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Available MCQ Sets
            </h2>
            {mcqSets.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-6 h-6" />}
                title="No MCQ sets ready"
                description="Generate an MCQ set first to begin interactive practice."
                action={
                  <Button size="sm" onClick={() => navigate('/dashboard/mcq-generator')}>
                    Go to MCQ Generator
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {mcqSets.map((set) => (
                  <div
                    key={set._id}
                    className="p-3.5 rounded-xl glass-subtle flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {set.title}
                      </p>
                      <p className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {set.generatedCount} MCQs • {set.difficulty} • {set.subject}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                      onClick={() => handleStartSet(set._id)}
                    >
                      Start
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          <GlassCard className="space-y-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent Attempts &amp; Reviews
            </h2>
            {pastAttempts.length === 0 ? (
              <p className="text-xs py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                No completed or active practice attempts yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pastAttempts.map((att) => (
                  <div
                    key={att._id}
                    onClick={() => setSearchParams({ attemptId: att._id })}
                    className="p-3.5 rounded-xl glass-subtle hover:bg-white/10 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {att.title}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {att.status !== 'in_progress'
                          ? `${att.correctCount}/${att.totalQuestions} correct • ${formatClock(att.timeTakenSeconds)}${
                              att.status === 'expired' ? ' • Expired' : ''
                            }`
                          : 'In Progress — Resume'}
                      </p>
                    </div>
                    <Badge tone={att.status === 'in_progress' ? 'cyan' : att.percentage >= 60 ? 'emerald' : 'amber'}>
                      {att.status !== 'in_progress' ? `${att.percentage}%` : 'Resume'}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    );
  }

  // Mode 2: Result & Answer Review Screen
  if (activeAttempt.status === 'completed' || activeAttempt.status === 'expired') {
    const filteredReview = activeAttempt.answers.filter((a) => {
      if (reviewFilter === 'correct') return a.isCorrect;
      if (reviewFilter === 'incorrect') return a.selectedIndex !== null && !a.isCorrect;
      if (reviewFilter === 'unanswered') return a.selectedIndex === null;
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button variant="ghost" size="sm" onClick={() => setSearchParams({})} leftIcon={<ChevronLeft className="w-4 h-4" />}>
              All Practice Tests
            </Button>
            <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
              {activeAttempt.title} — Results
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeAttempt.mcqSetId && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={() => handleStartSet(activeAttempt.mcqSetId!)}
              >
                Retry Test
              </Button>
            )}
            {activeAttempt.incorrectCount + activeAttempt.unansweredCount > 0 && (
              <Button size="sm" onClick={handlePracticeIncorrect}>
                Practice Incorrect Questions
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() =>
                navigate(`/dashboard/downloads?sourceType=attempt_results&sourceId=${activeAttempt._id}`)
              }
            >
              Download Results
            </Button>
          </div>
        </div>

        {/* Score Breakdown Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Total', value: activeAttempt.totalQuestions },
            { label: 'Correct', value: activeAttempt.correctCount, cls: 'text-emerald-400' },
            { label: 'Incorrect', value: activeAttempt.incorrectCount, cls: 'text-rose-400' },
            { label: 'Unanswered', value: activeAttempt.unansweredCount },
            { label: 'Net Score', value: `${activeAttempt.netScore}/${activeAttempt.maxScore}` },
            { label: 'Percentage', value: `${activeAttempt.percentage}%`, cls: 'text-cyan-400' },
            { label: 'Time Taken', value: formatClock(activeAttempt.timeTakenSeconds) },
          ].map((stat) => (
            <GlassCard key={stat.label} padding="sm" className="text-center">
              <div className={`text-xl font-bold font-mono-num ${stat.cls || ''}`} style={stat.cls ? undefined : { color: 'var(--text-primary)' }}>
                {stat.value}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {stat.label}
              </div>
            </GlassCard>
          ))}
        </div>

        {/* Answer Review Filters */}
        <div className="flex flex-wrap gap-2">
          {(['all', 'correct', 'incorrect', 'unanswered'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setReviewFilter(f)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                reviewFilter === f ? 'btn-primary-gradient' : 'glass-panel'
              }`}
              style={reviewFilter === f ? undefined : { color: 'var(--text-secondary)' }}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredReview.map((ans, idx) => (
            <GlassCard key={`${ans.questionId}-${idx}`} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {ans.isCorrect ? (
                    <Badge tone="emerald">
                      <CheckCircle2 className="w-3 h-3" /> Correct
                    </Badge>
                  ) : ans.selectedIndex === null ? (
                    <Badge tone="neutral">
                      <AlertCircle className="w-3 h-3" /> Unanswered
                    </Badge>
                  ) : (
                    <Badge tone="rose">
                      <XCircle className="w-3 h-3" /> Incorrect
                    </Badge>
                  )}
                  <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {ans.questionSnapshot.chapter} • {ans.questionSnapshot.sourceDocumentName}
                    {ans.questionSnapshot.pageReference ? ` (p. ${ans.questionSnapshot.pageReference})` : ''}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Bookmark className="w-3.5 h-3.5" />}
                  onClick={() => handleSaveQuestion(ans.questionId)}
                >
                  Save Question
                </Button>
              </div>

              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                {ans.questionSnapshot.question}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ans.questionSnapshot.options.map((opt, oIdx) => {
                  const isCorrect = oIdx === ans.questionSnapshot.correctAnswerIndex;
                  const isSelected = oIdx === ans.selectedIndex;
                  let cls = 'glass-subtle';
                  if (isCorrect) cls = 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200';
                  else if (isSelected) cls = 'bg-rose-500/15 border-rose-500/50 text-rose-200';
                  return (
                    <div key={oIdx} className={`px-3 py-2 rounded-xl border text-xs ${cls}`}>
                      <strong className="font-mono-num mr-1.5">{String.fromCharCode(65 + oIdx)}.</strong>
                      {opt}
                      {isCorrect && <span className="ml-2 text-emerald-400 font-semibold">(Answer)</span>}
                      {isSelected && !isCorrect && <span className="ml-2 text-rose-400 font-semibold">(Yours)</span>}
                    </div>
                  );
                })}
              </div>

              <div className="p-3 rounded-xl glass-subtle text-xs" style={{ color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>Explanation:</strong>{' '}
                {ans.questionSnapshot.explanation}
              </div>
            </GlassCard>
          ))}
        </div>
      </div>
    );
  }

  // Mode 3: Active Quiz Player
  const currentQ = activeAttempt.answers[currentIdx];
  const currentState = localAnswers[currentQ.questionId] || {
    selectedIndex: null,
    isMarkedForReview: false,
  };
  const answeredTotal = Object.values(localAnswers).filter((v) => v.selectedIndex !== null).length;
  const progressPct = Math.round((answeredTotal / activeAttempt.totalQuestions) * 100);

  return (
    <div className="space-y-5">
      {/* Quiz Top Bar */}
      <GlassCard variant="elevated" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            {activeAttempt.title}
          </h1>
          <p className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
            Question {currentIdx + 1} of {activeAttempt.totalQuestions} • {answeredTotal} answered
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl glass-subtle flex items-center gap-2 font-mono-num text-sm text-cyan-400">
            <Clock className="w-4 h-4" />
            <span>{formatClock(remainingSec)}</span>
          </div>
          <Button isLoading={submitting} onClick={handleSubmit}>
            Submit Test
          </Button>
        </div>
      </GlassCard>

      {/* Progress bar */}
      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Question Card */}
        <GlassCard variant="elevated" className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge tone="purple">{currentQ.questionSnapshot.difficulty}</Badge>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {currentQ.questionSnapshot.chapter}
              </span>
            </div>
            <button
              onClick={() => {
                const next = {
                  ...localAnswers,
                  [currentQ.questionId]: {
                    ...currentState,
                    isMarkedForReview: !currentState.isMarkedForReview,
                  },
                };
                setLocalAnswers(next);
                schedulePracticeAutoSave(activeAttempt._id, next);
              }}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border cursor-pointer ${
                currentState.isMarkedForReview
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'glass-subtle'
              }`}
              style={currentState.isMarkedForReview ? undefined : { color: 'var(--text-secondary)' }}
            >
              <Bookmark className="w-3.5 h-3.5" />
              {currentState.isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}
            </button>
          </div>

          <h2 className="text-lg font-medium leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            <span className="font-mono-num text-cyan-400 mr-2">Q{currentIdx + 1}.</span>
            {currentQ.questionSnapshot.question}
          </h2>

          <div className="space-y-2.5">
            {currentQ.questionSnapshot.options.map((opt, idx) => {
              const selected = currentState.selectedIndex === idx;
              return (
                <button
                  key={idx}
                  onClick={() => {
                    const next = {
                      ...localAnswers,
                      [currentQ.questionId]: {
                        ...currentState,
                        selectedIndex: idx,
                      },
                    };
                    setLocalAnswers(next);
                    schedulePracticeAutoSave(activeAttempt._id, next);
                  }}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-all cursor-pointer flex items-center gap-3 ${
                    selected ? 'border-violet-400 bg-violet-500/18' : 'glass-subtle hover:bg-white/10'
                  }`}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span
                    className={`w-7 h-7 rounded-lg font-mono-num text-xs font-bold flex items-center justify-center shrink-0 ${
                      selected ? 'btn-primary-gradient' : 'bg-white/10'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <Button
              variant="secondary"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              leftIcon={<ChevronLeft className="w-4 h-4" />}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const next = {
                  ...localAnswers,
                  [currentQ.questionId]: { ...currentState, selectedIndex: null },
                };
                setLocalAnswers(next);
                schedulePracticeAutoSave(activeAttempt._id, next);
              }}
            >
              Clear Choice
            </Button>
            <Button
              variant="secondary"
              disabled={currentIdx >= activeAttempt.totalQuestions - 1}
              onClick={() => setCurrentIdx((i) => Math.min(activeAttempt.totalQuestions - 1, i + 1))}
              rightIcon={<ChevronRight className="w-4 h-4" />}
            >
              Next
            </Button>
          </div>
        </GlassCard>

        {/* Question Palette */}
        <GlassCard className="lg:col-span-4 space-y-4">
          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Question Palette
          </h3>
          <div className="grid grid-cols-5 gap-2">
            {activeAttempt.answers.map((ans, idx) => {
              const st = localAnswers[ans.questionId];
              const isCurr = idx === currentIdx;
              const isMarked = st?.isMarkedForReview;
              const isAnswered = st?.selectedIndex !== null && st?.selectedIndex !== undefined;

              let cls = 'glass-subtle';
              if (isMarked) cls = 'bg-amber-500/25 border-amber-400 text-amber-200';
              else if (isAnswered) cls = 'bg-emerald-500/25 border-emerald-400 text-emerald-200';

              return (
                <button
                  key={ans.questionId}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-9 rounded-xl border text-xs font-mono-num font-semibold cursor-pointer ${cls} ${
                    isCurr ? 'ring-2 ring-cyan-400' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 text-xs pt-2 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-emerald-500/40 inline-block" /> Answered
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-amber-500/40 inline-block" /> Marked for Review
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-white/10 inline-block" /> Unanswered
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};

const practiceSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function schedulePracticeAutoSave(
  attemptId: string,
  answersMap: Record<string, { selectedIndex: number | null; isMarkedForReview: boolean }>
) {
  const existing = practiceSaveTimers.get(attemptId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    practiceSaveTimers.delete(attemptId);
    const answers = Object.entries(answersMap).map(([questionId, state]) => ({
      questionId,
      selectedIndex: state.selectedIndex,
      isMarkedForReview: state.isMarkedForReview,
    }));
    void api.patch(`/practice/${attemptId}/answers`, { answers }).catch(() => {
      // Submitting still sends all local answers; ignore transient/locked auto-save responses.
    });
  }, 450);
  practiceSaveTimers.set(attemptId, timer);
}
