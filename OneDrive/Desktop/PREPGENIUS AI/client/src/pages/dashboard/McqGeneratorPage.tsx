import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  Sparkles,
  Edit3,
  RefreshCw,
  Bookmark,
  Trash2,
  Play,
  Download,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ChapterItem, MCQQuestion, MCQSet, StudyDocument } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

const COUNTS = [10, 20, 30, 50, 100];
const DIFFICULTIES = ['easy', 'medium', 'hard', 'mixed'] as const;
const COVERAGES = [
  { id: 'complete', label: 'Complete Document(s)' },
  { id: 'chapters', label: 'Selected Chapters' },
  { id: 'important_topics', label: 'Important Topics' },
  { id: 'selected_pdfs', label: 'Selected PDFs' },
  { id: 'custom_topics', label: 'Custom Topics' },
] as const;

const QUESTION_TYPES = [
  { id: 'conceptual', label: 'Conceptual' },
  { id: 'definition', label: 'Definition-based' },
  { id: 'formula', label: 'Formula-based' },
  { id: 'application', label: 'Application-based' },
  { id: 'numerical', label: 'Numerical' },
] as const;

export const McqGeneratorPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDocs = searchParams.get('docs')?.split(',').filter(Boolean) || [];
  const initialSetId = searchParams.get('setId') || '';

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(initialDocs);
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [customTopicsInput, setCustomTopicsInput] = useState('');
  const [requestedCount, setRequestedCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('mixed');
  const [coverageMode, setCoverageMode] =
    useState<(typeof COVERAGES)[number]['id']>('complete');
  const [questionTypes, setQuestionTypes] = useState<string[]>(['conceptual', 'application']);
  const [generating, setGenerating] = useState(false);

  const [activeSetId, setActiveSetId] = useState(initialSetId);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [editingQ, setEditingQ] = useState<MCQQuestion | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const { data: documents = [] } = useQuery<StudyDocument[]>({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await api.get<{ documents: StudyDocument[] }>('/documents');
      return res.data.documents;
    },
  });

  const extractedDocs = documents.filter((d) => d.extractionStatus === 'extracted');

  const { data: structure } = useQuery<{ chapters: ChapterItem[] }>({
    queryKey: ['structure', selectedDocIds],
    queryFn: async () => {
      const q = selectedDocIds.length ? `?documentIds=${selectedDocIds.join(',')}` : '';
      const res = await api.get(`/analysis/structure${q}`);
      return res.data;
    },
  });

  const { data: mcqSets = [] } = useQuery<MCQSet[]>({
    queryKey: ['mcq-sets'],
    queryFn: async () => {
      const res = await api.get<{ mcqSets: MCQSet[] }>('/mcq/sets');
      return res.data.mcqSets;
    },
    refetchInterval: (query) => {
      const list = query.state.data || [];
      return list.some((s) => s.status === 'generating') ? 2000 : false;
    },
  });

  useEffect(() => {
    if (!activeSetId && mcqSets.length > 0) {
      setActiveSetId(mcqSets[0]._id);
    }
  }, [mcqSets, activeSetId]);

  const { data: activeDetail } = useQuery<{ mcqSet: MCQSet; questions: MCQQuestion[] }>({
    queryKey: ['mcq-set-detail', activeSetId],
    queryFn: async () => {
      const res = await api.get(`/mcq/sets/${activeSetId}`);
      return res.data;
    },
    enabled: Boolean(activeSetId),
    refetchInterval: (query) =>
      query.state.data?.mcqSet?.status === 'generating' ? 1800 : false,
  });

  const handleGenerate = async () => {
    if (selectedDocIds.length === 0) {
      showToast({ kind: 'error', title: 'Select at least one extracted PDF' });
      return;
    }
    if (questionTypes.length === 0) {
      showToast({ kind: 'error', title: 'Select at least one question type' });
      return;
    }

    setGenerating(true);
    try {
      const customTopics = customTopicsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.post<{ mcqSet: MCQSet }>('/mcq/generate', {
        title: title.trim() || undefined,
        subject: subject.trim() || undefined,
        documentIds: selectedDocIds,
        chapterIds: coverageMode === 'chapters' ? selectedChapterIds : [],
        customTopics: coverageMode === 'custom_topics' ? customTopics : [],
        coverageMode,
        difficulty,
        questionTypes,
        requestedCount,
      });

      setActiveSetId(res.data.mcqSet._id);
      setSearchParams({ setId: res.data.mcqSet._id });
      await queryClient.invalidateQueries({ queryKey: ['mcq-sets'] });
      showToast({ kind: 'success', title: 'MCQ generation started' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Generation failed', message: getApiErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateQuestion = async (questionId: string) => {
    setRegeneratingId(questionId);
    try {
      await api.post(`/mcq/questions/${questionId}/regenerate`);
      await queryClient.invalidateQueries({ queryKey: ['mcq-set-detail', activeSetId] });
      showToast({ kind: 'success', title: 'Question regenerated' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Regenerate failed', message: getApiErrorMessage(err) });
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleToggleSave = async (questionId: string) => {
    try {
      const res = await api.post<{ saved: boolean }>(`/mcq/questions/${questionId}/save`, {});
      await queryClient.invalidateQueries({ queryKey: ['mcq-set-detail', activeSetId] });
      await queryClient.invalidateQueries({ queryKey: ['saved-questions'] });
      showToast({ kind: 'info', title: res.data.saved ? 'Saved to question bank' : 'Removed from saved' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Action failed', message: getApiErrorMessage(err) });
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQ) return;
    setSavingEdit(true);
    try {
      await api.patch(`/mcq/questions/${editingQ._id}`, {
        question: editingQ.question,
        options: editingQ.options,
        correctAnswerIndex: editingQ.correctAnswerIndex,
        explanation: editingQ.explanation,
        difficulty: editingQ.difficulty,
        chapter: editingQ.chapter,
        topic: editingQ.topic,
        sourcePage: editingQ.pageReference ?? null,
      });
      setEditingQ(null);
      await queryClient.invalidateQueries({ queryKey: ['mcq-set-detail', activeSetId] });
      showToast({ kind: 'success', title: 'Question updated' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Update failed', message: getApiErrorMessage(err) });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    try {
      await api.delete(`/mcq/questions/${questionId}`);
      await queryClient.invalidateQueries({ queryKey: ['mcq-set-detail', activeSetId] });
      await queryClient.invalidateQueries({ queryKey: ['mcq-sets'] });
      showToast({ kind: 'info', title: 'Question deleted' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  const handleStartPracticeFromSet = async (setId: string) => {
    try {
      const res = await api.post<{ attempt: { _id: string } }>('/practice/start', { mcqSetId: setId });
      navigate(`/dashboard/practice?attemptId=${res.data.attempt._id}`);
    } catch (err) {
      showToast({ kind: 'error', title: 'Could not start practice', message: getApiErrorMessage(err) });
    }
  };

  const handleDeleteSet = async (id: string) => {
    try {
      await api.delete(`/mcq/sets/${id}`);
      if (activeSetId === id) setActiveSetId('');
      await queryClient.invalidateQueries({ queryKey: ['mcq-sets'] });
      showToast({ kind: 'success', title: 'MCQ set deleted' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  const activeSet = activeDetail?.mcqSet;
  const questions = activeDetail?.questions || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          AI MCQ Generator
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Generate validated, duplicate-checked MCQs grounded in your PDFs with full chapter &amp; page references.
        </p>
      </div>

      {/* Configuration Panel */}
      <GlassCard gradientBorder className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="MCQ Set Title (Optional)"
            placeholder="e.g. Organic Reactions Practice Pack"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            label="Subject (Optional)"
            placeholder="e.g. Chemistry, Computer Science"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>

        {/* Source PDF Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Source PDFs ({selectedDocIds.length} selected)
          </label>
          {extractedDocs.length === 0 ? (
            <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
              No extracted PDFs available yet. Upload PDFs in My Documents first.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {extractedDocs.map((doc) => {
                const selected = selectedDocIds.includes(doc._id);
                return (
                  <button
                    key={doc._id}
                    type="button"
                    onClick={() =>
                      setSelectedDocIds((prev) =>
                        prev.includes(doc._id) ? prev.filter((x) => x !== doc._id) : [...prev, doc._id]
                      )
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                      selected ? 'btn-primary-gradient border-transparent' : 'glass-subtle'
                    }`}
                    style={selected ? undefined : { color: 'var(--text-secondary)' }}
                  >
                    {doc.title} ({doc.pageCount}p)
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Question Count, Difficulty, Coverage */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Question Count
            </label>
            <div className="flex flex-wrap gap-2">
              {COUNTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setRequestedCount(c)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono-num font-semibold cursor-pointer ${
                    requestedCount === c ? 'btn-primary-gradient' : 'glass-subtle'
                  }`}
                  style={requestedCount === c ? undefined : { color: 'var(--text-secondary)' }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Difficulty
            </label>
            <div className="flex flex-wrap gap-2">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                    difficulty === d ? 'btn-primary-gradient' : 'glass-subtle'
                  }`}
                  style={difficulty === d ? undefined : { color: 'var(--text-secondary)' }}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Coverage Mode
            </label>
            <select
              value={coverageMode}
              onChange={(e) => setCoverageMode(e.target.value as typeof coverageMode)}
              className="w-full h-10 px-3 rounded-xl text-xs border bg-transparent"
              style={{
                background: 'var(--glass-bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {COVERAGES.map((cov) => (
                <option key={cov.id} value={cov.id} className="bg-slate-900 text-slate-100">
                  {cov.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Conditional Chapter / Custom Topic pickers */}
        {coverageMode === 'chapters' && (
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Select Analyzed Chapters
            </label>
            {!structure?.chapters?.length ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Run AI Analysis on your selected PDF(s) first to unlock chapter-level filtering.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {structure.chapters.map((ch) => {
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
                      className={`px-3 py-1.5 rounded-xl text-xs cursor-pointer ${
                        sel ? 'btn-primary-gradient' : 'glass-subtle'
                      }`}
                      style={sel ? undefined : { color: 'var(--text-secondary)' }}
                    >
                      Ch {ch.chapterNumber}: {ch.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {coverageMode === 'custom_topics' && (
          <Input
            label="Custom Topics (Comma-separated)"
            placeholder="e.g. Entropy, Gibbs Free Energy, Reversible Cycle"
            value={customTopicsInput}
            onChange={(e) => setCustomTopicsInput(e.target.value)}
          />
        )}

        {/* Question Types */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Question Types
            </label>
            <div className="flex flex-wrap gap-2">
              {QUESTION_TYPES.map((qt) => {
                const active = questionTypes.includes(qt.id);
                return (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() =>
                      setQuestionTypes((prev) =>
                        prev.includes(qt.id) ? prev.filter((x) => x !== qt.id) : [...prev, qt.id]
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                      active ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-300' : 'glass-subtle'
                    }`}
                    style={active ? undefined : { color: 'var(--text-secondary)' }}
                  >
                    {qt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Button
            size="lg"
            isLoading={generating}
            disabled={selectedDocIds.length === 0}
            leftIcon={<Sparkles className="w-4 h-4" />}
            onClick={handleGenerate}
            className="shrink-0"
          >
            Generate {requestedCount} MCQs
          </Button>
        </div>
      </GlassCard>

      {/* Generated MCQ Sets & Questions Inspector */}
      {mcqSets.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-6 h-6" />}
          title="No MCQ sets generated yet"
          description="Select your uploaded PDFs and configure your desired question count and difficulty above."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider px-1" style={{ color: 'var(--text-muted)' }}>
              Generated MCQ Sets
            </h2>
            {mcqSets.map((s) => (
              <GlassCard
                key={s._id}
                interactive
                padding="sm"
                onClick={() => setActiveSetId(s._id)}
                className={`cursor-pointer ${activeSetId === s._id ? 'ring-1 ring-violet-400/70' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {s.title}
                    </p>
                    <p className="text-xs mt-0.5 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {s.generatedCount}/{s.requestedCount} MCQs • {s.difficulty}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Badge
                      tone={s.status === 'completed' ? 'emerald' : s.status === 'failed' ? 'rose' : 'cyan'}
                    >
                      {s.status === 'generating' ? `${s.progress}%` : s.status}
                    </Badge>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSet(s._id);
                      }}
                      className="p-1 rounded-md hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                      aria-label="Delete MCQ set"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {activeSet && activeSet.status === 'generating' && (
              <GlassCard variant="elevated" className="text-center py-10 space-y-4">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-cyan-400" />
                <div>
                  <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Generating &amp; Validating MCQs ({activeSet.generatedCount}/{activeSet.requestedCount})
                  </h3>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    Checking uniqueness, answer key accuracy, and source references...
                  </p>
                </div>
                <div className="max-w-md mx-auto h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
                    style={{ width: `${activeSet.progress}%` }}
                  />
                </div>
              </GlassCard>
            )}

            {activeSet && activeSet.status === 'completed' && (
              <>
                <GlassCard variant="elevated" className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      {activeSet.title}
                    </h2>
                    <p className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {questions.length} verified questions • Subject: {activeSet.subject}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                      onClick={() => handleStartPracticeFromSet(activeSet._id)}
                    >
                      Practice Now
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                      onClick={() => navigate(`/dashboard/downloads?sourceType=mcq_set&sourceId=${activeSet._id}`)}
                    >
                      Export PDF/DOCX
                    </Button>
                  </div>
                </GlassCard>

                <div className="space-y-3">
                  {questions.map((q, idx) => (
                    <GlassCard key={q._id} className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono-num font-bold text-cyan-400">Q{idx + 1}</span>
                          <Badge tone={q.difficulty === 'hard' ? 'rose' : q.difficulty === 'easy' ? 'emerald' : 'purple'}>
                            {q.difficulty}
                          </Badge>
                          <Badge tone="blue">{q.questionType}</Badge>
                          {q.isEdited && <Badge tone="amber">Edited</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleSave(q._id)}
                            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                              q.isSaved ? 'bg-amber-500/20 text-amber-300' : 'glass-subtle hover:bg-white/10'
                            }`}
                            style={q.isSaved ? undefined : { color: 'var(--text-secondary)' }}
                            title="Bookmark question"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingQ({ ...q })}
                            className="p-1.5 rounded-lg glass-subtle hover:bg-white/10 cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                            title="Edit question"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleRegenerateQuestion(q._id)}
                            disabled={regeneratingId === q._id}
                            className="p-1.5 rounded-lg glass-subtle hover:bg-white/10 cursor-pointer disabled:opacity-50"
                            style={{ color: 'var(--text-secondary)' }}
                            title="Regenerate this question"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${regeneratingId === q._id ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            onClick={() => handleDeleteQuestion(q._id)}
                            className="p-1.5 rounded-lg glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                            title="Delete question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-sm font-medium leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {q.question}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctAnswerIndex;
                          return (
                            <div
                              key={optIdx}
                              className={`px-3 py-2 rounded-xl text-xs border flex items-center justify-between gap-2 ${
                                isCorrect
                                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                                  : 'glass-subtle'
                              }`}
                              style={isCorrect ? undefined : { color: 'var(--text-secondary)' }}
                            >
                              <span>
                                <strong className="font-mono-num mr-1.5">{String.fromCharCode(65 + optIdx)}.</strong>
                                {opt}
                              </span>
                              {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      <div className="p-3 rounded-xl glass-subtle text-xs space-y-1">
                        <p style={{ color: 'var(--text-secondary)' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>Explanation:</strong> {q.explanation}
                        </p>
                        <p className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Chapter: {q.chapter} • Topic: {q.topic} • Source: {q.sourceDocumentName}
                          {q.pageReference ? ` (Page ${q.pageReference})` : ''}
                        </p>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Question Modal */}
      <Modal
        open={Boolean(editingQ)}
        onClose={() => setEditingQ(null)}
        title="Edit MCQ Question"
        maxWidthClass="max-w-2xl"
      >
        {editingQ && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium uppercase mb-1" style={{ color: 'var(--text-secondary)' }}>
                Question Stem
              </label>
              <textarea
                rows={3}
                required
                value={editingQ.question}
                onChange={(e) => setEditingQ({ ...editingQ, question: e.target.value })}
                className="w-full p-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {editingQ.options.map((opt, idx) => (
                <div key={idx}>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Option {String.fromCharCode(65 + idx)}
                  </label>
                  <input
                    required
                    value={opt}
                    onChange={(e) => {
                      const next = [...editingQ.options] as [string, string, string, string];
                      next[idx] = e.target.value;
                      setEditingQ({ ...editingQ, options: next });
                    }}
                    className="w-full h-10 px-3 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Correct Option
                </label>
                <select
                  value={editingQ.correctAnswerIndex}
                  onChange={(e) =>
                    setEditingQ({ ...editingQ, correctAnswerIndex: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl text-sm border bg-transparent"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  {[0, 1, 2, 3].map((i) => (
                    <option key={i} value={i} className="bg-slate-900">
                      Option {String.fromCharCode(65 + i)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Difficulty
                </label>
                <select
                  value={editingQ.difficulty}
                  onChange={(e) =>
                    setEditingQ({ ...editingQ, difficulty: e.target.value as 'easy' | 'medium' | 'hard' })
                  }
                  className="w-full h-10 px-3 rounded-xl text-sm border bg-transparent"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <option value="easy" className="bg-slate-900">Easy</option>
                  <option value="medium" className="bg-slate-900">Medium</option>
                  <option value="hard" className="bg-slate-900">Hard</option>
                </select>
              </div>
              <Input
                label="Chapter"
                value={editingQ.chapter}
                onChange={(e) => setEditingQ({ ...editingQ, chapter: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase mb-1" style={{ color: 'var(--text-secondary)' }}>
                Explanation
              </label>
              <textarea
                rows={2}
                required
                value={editingQ.explanation}
                onChange={(e) => setEditingQ({ ...editingQ, explanation: e.target.value })}
                className="w-full p-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditingQ(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={savingEdit}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
