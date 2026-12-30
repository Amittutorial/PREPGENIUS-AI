import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  GraduationCap,
  Plus,
  Play,
  Trash2,
  Clock,
  Maximize2,
  Minimize2,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Download,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ChapterItem, ExamAttempt, Examination, MCQSet, StudyDocument } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MockExamsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [mcqSetId, setMcqSetId] = useState('');
  const [questionCount, setQuestionCount] = useState(20);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [negativeMarking, setNegativeMarking] = useState(0.25);
  const [passingPercentage, setPassingPercentage] = useState(50);
  const [creating, setCreating] = useState(false);

  // Full-screen exam runner state
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<
    Record<string, { selectedIndex: number | null; isMarkedForReview: boolean }>
  >({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const { data: documents = [] } = useQuery<StudyDocument[]>({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await api.get<{ documents: StudyDocument[] }>('/documents');
      return res.data.documents;
    },
  });

  const { data: mcqSets = [] } = useQuery<MCQSet[]>({
    queryKey: ['mcq-sets'],
    queryFn: async () => {
      const res = await api.get<{ mcqSets: MCQSet[] }>('/mcq/sets');
      return res.data.mcqSets.filter((s) => s.status === 'completed');
    },
  });

  const { data: structure } = useQuery<{ chapters: ChapterItem[] }>({
    queryKey: ['structure', selectedDocIds],
    queryFn: async () => {
      const q = selectedDocIds.length ? `?documentIds=${selectedDocIds.join(',')}` : '';
      const res = await api.get(`/analysis/structure${q}`);
      return res.data;
    },
  });

  const { data: examinations = [] } = useQuery<Examination[]>({
    queryKey: ['examinations'],
    queryFn: async () => {
      const res = await api.get<{ examinations: Examination[] }>('/exams');
      return res.data.examinations;
    },
  });

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== 'in_progress') return;
    const timer = setInterval(() => {
      setElapsedSec((e) => e + 1);
      setRemainingSec((r) => {
        if (r <= 1) {
          clearInterval(timer);
          void submitMockExam();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAttempt?._id, activeAttempt?.status]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/exams', {
        title: title.trim(),
        subject: subject.trim(),
        documentIds: mcqSetId ? [] : selectedDocIds,
        chapterIds: mcqSetId ? [] : selectedChapterIds,
        mcqSetId: mcqSetId || undefined,
        questionCount,
        difficulty,
        durationMinutes,
        negativeMarking,
        passingPercentage,
      });
      setTitle('');
      setSubject('');
      await queryClient.invalidateQueries({ queryKey: ['examinations'] });
      showToast({ kind: 'success', title: 'Mock examination created' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Could not create exam', message: getApiErrorMessage(err) });
    } finally {
      setCreating(false);
    }
  };

  const startMockExam = async (examId: string) => {
    try {
      const res = await api.post<{ attempt: ExamAttempt }>(`/exams/${examId}/start`);
      const att = res.data.attempt;
      const map: Record<string, { selectedIndex: number | null; isMarkedForReview: boolean }> = {};
      att.answers.forEach((a) => {
        map[a.questionId] = { selectedIndex: null, isMarkedForReview: false };
      });
      setAnswersMap(map);
      setCurrentIdx(0);
      setElapsedSec(0);
      setRemainingSec(att.durationSeconds);
      setActiveAttempt(att);
      setReviewModalOpen(false);
    } catch (err) {
      showToast({ kind: 'error', title: 'Could not launch exam', message: getApiErrorMessage(err) });
    }
  };

  const submitMockExam = async () => {
    if (!activeAttempt || submitting) return;
    setSubmitting(true);
    try {
      const payload = activeAttempt.answers.map((a) => ({
        questionId: a.questionId,
        selectedIndex: answersMap[a.questionId]?.selectedIndex ?? null,
        isMarkedForReview: answersMap[a.questionId]?.isMarkedForReview ?? false,
      }));
      const res = await api.post<{ attempt: ExamAttempt }>(`/practice/${activeAttempt._id}/submit`, {
        answers: payload,
        timeTakenSeconds: elapsedSec,
      });
      setActiveAttempt(res.data.attempt);
      setReviewModalOpen(false);
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => undefined);
        setIsFullscreen(false);
      }
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
      await queryClient.invalidateQueries({ queryKey: ['attempts'] });
      showToast({ kind: 'success', title: 'Mock examination submitted' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Submission error', message: getApiErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Browser may block fullscreen if gesture expires
    }
  };

  const handleDeleteExam = async (id: string) => {
    try {
      await api.delete(`/exams/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['examinations'] });
      showToast({ kind: 'info', title: 'Examination removed' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  // Full-Screen Active Exam Runner
  if (activeAttempt && activeAttempt.status === 'in_progress') {
    const q = activeAttempt.answers[currentIdx];
    const st = answersMap[q.questionId] || { selectedIndex: null, isMarkedForReview: false };
    const answeredCount = Object.values(answersMap).filter((v) => v.selectedIndex !== null).length;

    return (
      <div className="fixed inset-0 z-50 bg-[var(--bg-primary)] overflow-y-auto p-4 sm:p-6">
        <div className="max-w-6xl mx-auto space-y-5">
          <GlassCard variant="elevated" className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="purple">Mock Exam Mode</Badge>
                {activeAttempt.negativeMarking > 0 && (
                  <Badge tone="rose">-{activeAttempt.negativeMarking} Negative Marking</Badge>
                )}
              </div>
              <h1 className="text-lg font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {activeAttempt.title}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="px-4 py-2 rounded-xl glass-subtle font-mono-num text-sm flex items-center gap-2 text-cyan-400">
                <Clock className="w-4 h-4" />
                <span>{formatClock(remainingSec)}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={toggleFullscreen}>
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </Button>
              <Button onClick={() => setReviewModalOpen(true)}>Review &amp; Submit</Button>
            </div>
          </GlassCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <GlassCard variant="elevated" className="lg:col-span-8 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono-num text-cyan-400">
                  Question {currentIdx + 1} / {activeAttempt.totalQuestions}
                </span>
                <button
                  onClick={() =>
                    setAnswersMap((prev) => ({
                      ...prev,
                      [q.questionId]: { ...st, isMarkedForReview: !st.isMarkedForReview },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border cursor-pointer ${
                    st.isMarkedForReview
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'glass-subtle'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {st.isMarkedForReview ? 'Marked' : 'Mark for Review'}
                </button>
              </div>

              <p className="text-lg font-medium" style={{ color: 'var(--text-primary)' }}>
                {q.questionSnapshot.question}
              </p>

              <div className="space-y-2.5">
                {q.questionSnapshot.options.map((opt, idx) => {
                  const sel = st.selectedIndex === idx;
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        setAnswersMap((prev) => ({
                          ...prev,
                          [q.questionId]: { ...st, selectedIndex: idx },
                        }))
                      }
                      className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm flex items-center gap-3 cursor-pointer ${
                        sel ? 'border-violet-400 bg-violet-500/20' : 'glass-subtle hover:bg-white/10'
                      }`}
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg font-mono-num text-xs font-bold flex items-center justify-center ${
                          sel ? 'btn-primary-gradient' : 'bg-white/10'
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-between pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <Button
                  variant="secondary"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => i - 1)}
                  leftIcon={<ChevronLeft className="w-4 h-4" />}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={currentIdx >= activeAttempt.totalQuestions - 1}
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  rightIcon={<ChevronRight className="w-4 h-4" />}
                >
                  Next
                </Button>
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Exam Navigator
                </h3>
                <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {answeredCount}/{activeAttempt.totalQuestions}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {activeAttempt.answers.map((ans, idx) => {
                  const s = answersMap[ans.questionId];
                  let cls = 'glass-subtle';
                  if (s?.isMarkedForReview) cls = 'bg-amber-500/25 border-amber-400 text-amber-200';
                  else if (s?.selectedIndex !== null && s?.selectedIndex !== undefined)
                    cls = 'bg-emerald-500/25 border-emerald-400 text-emerald-200';
                  return (
                    <button
                      key={ans.questionId}
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-9 rounded-xl border text-xs font-mono-num font-semibold cursor-pointer ${cls} ${
                        idx === currentIdx ? 'ring-2 ring-cyan-400' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </GlassCard>
          </div>
        </div>

        <Modal
          open={reviewModalOpen}
          onClose={() => setReviewModalOpen(false)}
          title="Exam Review Summary"
          subtitle="Verify your answered and marked questions before final submission."
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl glass-subtle">
                <div className="text-xl font-bold font-mono-num text-emerald-400">{answeredCount}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Answered</div>
              </div>
              <div className="p-3 rounded-xl glass-subtle">
                <div className="text-xl font-bold font-mono-num text-amber-400">
                  {Object.values(answersMap).filter((v) => v.isMarkedForReview).length}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Marked</div>
              </div>
              <div className="p-3 rounded-xl glass-subtle">
                <div className="text-xl font-bold font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {activeAttempt.totalQuestions - answeredCount}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Unanswered</div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReviewModalOpen(false)}>
                Continue Exam
              </Button>
              <Button isLoading={submitting} onClick={submitMockExam}>
                Confirm &amp; Submit Exam
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // Final Performance Report after Mock Exam Submission or Auto-Expiry
  if (activeAttempt && (activeAttempt.status === 'completed' || activeAttempt.status === 'expired')) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button variant="ghost" size="sm" onClick={() => setActiveAttempt(null)} leftIcon={<ChevronLeft className="w-4 h-4" />}>
              Back to Mock Examinations
            </Button>
            <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
              {activeAttempt.title} — Performance Report
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeAttempt.status === 'expired' && (
              <Badge tone="amber" className="text-sm px-3 py-1.5">
                Time Expired • Auto-Submitted
              </Badge>
            )}
            <Badge tone={activeAttempt.passed ? 'emerald' : 'rose'} className="text-sm px-4 py-1.5">
              {activeAttempt.passed ? 'PASSED' : 'NEEDS IMPROVEMENT'} (Pass ≥ {activeAttempt.passingPercentage}%)
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() =>
                navigate(`/dashboard/downloads?sourceType=attempt_results&sourceId=${activeAttempt._id}`)
              }
            >
              Export Report PDF
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { label: 'Net Score', value: `${activeAttempt.netScore}/${activeAttempt.maxScore}` },
            { label: 'Percentage', value: `${activeAttempt.percentage}%` },
            { label: 'Correct', value: activeAttempt.correctCount },
            { label: 'Incorrect', value: activeAttempt.incorrectCount },
            { label: 'Unanswered', value: activeAttempt.unansweredCount },
            { label: 'Time Used', value: formatClock(activeAttempt.timeTakenSeconds) },
          ].map((stat) => (
            <GlassCard key={stat.label} padding="sm" className="text-center">
              <div className="text-xl font-bold font-mono-num" style={{ color: 'var(--text-primary)' }}>
                {stat.value}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {stat.label}
              </div>
            </GlassCard>
          ))}
        </div>

        <div className="space-y-3">
          {activeAttempt.answers.map((ans, idx) => (
            <GlassCard key={`${ans.questionId}-${idx}`} className="space-y-2.5">
              <div className="flex items-center gap-2">
                {ans.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400" />
                )}
                <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  Q{idx + 1}. {ans.questionSnapshot.question}
                </span>
              </div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Correct Answer:{' '}
                <strong className="text-emerald-400">
                  {String.fromCharCode(65 + ans.questionSnapshot.correctAnswerIndex)}.{' '}
                  {ans.questionSnapshot.options[ans.questionSnapshot.correctAnswerIndex]}
                </strong>
                {ans.selectedIndex !== null && !ans.isCorrect && (
                  <>
                    {' '}
                    • Your Answer:{' '}
                    <span className="text-rose-400">
                      {String.fromCharCode(65 + ans.selectedIndex)}.{' '}
                      {ans.questionSnapshot.options[ans.selectedIndex]}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {ans.questionSnapshot.explanation}
              </p>
            </GlassCard>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Mock Examinations
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Build custom full-screen mock tests with strict timers, negative marking, and passing thresholds.
        </p>
      </div>

      {/* Create Mock Exam Form */}
      <GlassCard gradientBorder>
        <form onSubmit={handleCreateExam} className="space-y-4">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Configure New Mock Examination
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              label="Exam Title"
              required
              placeholder="e.g. Midterm Comprehensive Assessment"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label="Subject"
              required
              placeholder="e.g. Thermodynamics"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Source MCQ Set (Optional)
              </label>
              <select
                value={mcqSetId}
                onChange={(e) => setMcqSetId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="" className="bg-slate-900">
                  Draw across selected PDFs / chapters
                </option>
                {mcqSets.map((s) => (
                  <option key={s._id} value={s._id} className="bg-slate-900">
                    {s.title} ({s.generatedCount} MCQs)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!mcqSetId && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium uppercase" style={{ color: 'var(--text-secondary)' }}>
                  Filter by Documents
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {documents.map((d) => {
                    const sel = selectedDocIds.includes(d._id);
                    return (
                      <button
                        key={d._id}
                        type="button"
                        onClick={() =>
                          setSelectedDocIds((prev) =>
                            prev.includes(d._id) ? prev.filter((x) => x !== d._id) : [...prev, d._id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                          sel ? 'btn-primary-gradient' : 'glass-subtle'
                        }`}
                      >
                        {d.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium uppercase" style={{ color: 'var(--text-secondary)' }}>
                  Filter by Analyzed Chapters
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {(structure?.chapters || []).map((ch) => {
                    const sel = selectedChapterIds.includes(ch._id);
                    return (
                      <button
                        key={ch._id}
                        type="button"
                        onClick={() =>
                          setSelectedChapterIds((prev) =>
                            prev.includes(ch._id) ? prev.filter((x) => x !== ch._id) : [...prev, ch._id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer ${
                          sel ? 'btn-primary-gradient' : 'glass-subtle'
                        }`}
                      >
                        Ch {ch.chapterNumber}: {ch.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Input
              label="Questions"
              type="number"
              min={1}
              max={100}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
            />
            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className="w-full h-11 px-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="mixed" className="bg-slate-900">Mixed</option>
                <option value="easy" className="bg-slate-900">Easy</option>
                <option value="medium" className="bg-slate-900">Medium</option>
                <option value="hard" className="bg-slate-900">Hard</option>
              </select>
            </div>
            <Input
              label="Duration (min)"
              type="number"
              min={5}
              max={360}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            />
            <Input
              label="Negative Marking"
              type="number"
              step="0.25"
              min={0}
              max={2}
              value={negativeMarking}
              onChange={(e) => setNegativeMarking(Number(e.target.value))}
            />
            <Input
              label="Passing %"
              type="number"
              min={1}
              max={100}
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Number(e.target.value))}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" isLoading={creating} leftIcon={<Plus className="w-4 h-4" />}>
              Create Mock Examination
            </Button>
          </div>
        </form>
      </GlassCard>

      {/* Created Mock Exams List */}
      {examinations.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-6 h-6" />}
          title="No mock examinations created yet"
          description="Create your first custom mock examination above using questions from your generated MCQ sets."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {examinations.map((exam) => (
            <GlassCard key={exam._id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {exam.title}
                    </h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {exam.subject} • {exam.questionCount} questions • {exam.durationMinutes} mins
                    </p>
                  </div>
                  <Badge tone="purple">{exam.difficulty}</Badge>
                </div>

                <div className="flex flex-wrap gap-2 mt-3 text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  <span>Pass: {exam.passingPercentage}%</span>
                  <span>• Negative: -{exam.negativeMarking}</span>
                  {exam.chapterNames.length > 0 && <span>• Chapters: {exam.chapterNames.slice(0, 2).join(', ')}</span>}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    leftIcon={<Play className="w-3.5 h-3.5" />}
                    onClick={() => startMockExam(exam._id)}
                  >
                    Launch Full-Screen Exam
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => navigate(`/dashboard/downloads?sourceType=examination&sourceId=${exam._id}`)}
                  >
                    Paper PDF
                  </Button>
                </div>
                <button
                  onClick={() => handleDeleteExam(exam._id)}
                  className="p-2 rounded-xl glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                  aria-label="Delete examination"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
};
