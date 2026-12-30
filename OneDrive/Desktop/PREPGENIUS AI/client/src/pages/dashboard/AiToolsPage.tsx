import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  BookOpen,
  Layers,
  Star,
  FileSearch,
  Zap,
  MessageSquare,
  AlertTriangle,
  CopyCheck,
  Send,
  Trash2,
  RotateCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { MCQSet, StudyDocument } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../context/ToastContext';

type ToolId =
  | 'study_notes'
  | 'chapter_summaries'
  | 'flashcards'
  | 'important_questions'
  | 'pyq_analysis'
  | 'smart_revision'
  | 'study_assistant'
  | 'weak_topics'
  | 'duplicate_detection';

const TOOL_CARDS: Array<{ id: ToolId; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'study_notes', label: 'AI Study Notes', desc: 'Structured notes with definitions & rules', icon: FileText },
  { id: 'chapter_summaries', label: 'Chapter Summaries', desc: 'Chapter-by-chapter executive digests', icon: BookOpen },
  { id: 'flashcards', label: 'Flashcards', desc: 'Interactive flip cards for active recall', icon: Layers },
  { id: 'important_questions', label: 'Important Question Finder', desc: 'High-yield conceptual & derivation prompts', icon: Star },
  { id: 'pyq_analysis', label: 'Previous Year Paper Analysis', desc: 'Map PYQ frequency against your notes', icon: FileSearch },
  { id: 'smart_revision', label: 'Smart Revision', desc: 'Targeted revision based on weak areas', icon: Zap },
  { id: 'study_assistant', label: 'AI Study Assistant', desc: 'Ask questions grounded in your PDFs', icon: MessageSquare },
  { id: 'weak_topics', label: 'Weak Topic Detection', desc: 'Diagnose real test mistakes & fixes', icon: AlertTriangle },
  { id: 'duplicate_detection', label: 'Duplicate MCQ Detection', desc: 'Scan MCQ sets for overlapping questions', icon: CopyCheck },
];

export const AiToolsPage: React.FC = () => {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTool = (searchParams.get('tool') as ToolId) || 'study_notes';

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [focusTopic, setFocusTopic] = useState('');
  const [flashcardCount, setFlashcardCount] = useState(12);
  const [pyqDocId, setPyqDocId] = useState('');
  const [selectedMcqSetId, setSelectedMcqSetId] = useState('');
  const [running, setRunning] = useState(false);

  // Interactive Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Study Assistant Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  // Ephemeral tool results & local tool output cache
  const [diagnosticResult, setDiagnosticResult] = useState<Record<string, unknown> | null>(null);
  const [removedDuplicateIds, setRemovedDuplicateIds] = useState<string[]>([]);
  const [removingDupId, setRemovingDupId] = useState<string | null>(null);

  const handleRemoveDuplicate = async (duplicateId: string) => {
    setRemovingDupId(duplicateId);
    try {
      await api.delete(`/mcq/questions/${duplicateId}`);
      setRemovedDuplicateIds((prev) => (prev.includes(duplicateId) ? prev : [...prev, duplicateId]));
      showToast({ kind: 'success', title: 'Duplicate question removed' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    } finally {
      setRemovingDupId(null);
    }
  };
  const [duplicateResult, setDuplicateResult] = useState<Record<string, unknown> | null>(null);
  const [toolOutputs, setToolOutputs] = useState<
    Record<string, Array<{ _id: string; toolType: ToolId; title: string; payload: Record<string, unknown>; createdAt: string }>>
  >({});

  const { data: documents = [] } = useQuery<StudyDocument[]>({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await api.get<{ documents: StudyDocument[] }>('/documents');
      return res.data.documents.filter((d) => d.extractionStatus === 'extracted');
    },
  });

  const { data: mcqSets = [] } = useQuery<MCQSet[]>({
    queryKey: ['mcq-sets'],
    queryFn: async () => {
      const res = await api.get<{ mcqSets: MCQSet[] }>('/mcq/sets');
      return res.data.mcqSets;
    },
  });

  const outputs = toolOutputs[activeTool] || [];

  const toggleDoc = (id: string) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runSelectedTool = async () => {
    setRunning(true);
    try {
      let apiRes: { data: { output?: { toolType: ToolId; title: string; payload: Record<string, unknown> } } } | null = null;
      if (activeTool === 'study_notes') {
        apiRes = await api.post('/ai-tools/study-notes', { documentIds: selectedDocIds, focusTopic: focusTopic || undefined });
      } else if (activeTool === 'chapter_summaries') {
        apiRes = await api.post('/ai-tools/chapter-summaries', { documentIds: selectedDocIds });
      } else if (activeTool === 'flashcards') {
        apiRes = await api.post('/ai-tools/flashcards', { documentIds: selectedDocIds, count: flashcardCount });
        setCardIndex(0);
        setCardFlipped(false);
      } else if (activeTool === 'important_questions') {
        apiRes = await api.post('/ai-tools/important-questions', { documentIds: selectedDocIds });
      } else if (activeTool === 'pyq_analysis') {
        apiRes = await api.post('/ai-tools/pyq-analysis', { pyqDocumentId: pyqDocId, studyDocumentIds: selectedDocIds });
      } else if (activeTool === 'smart_revision') {
        apiRes = await api.post('/ai-tools/smart-revision', { documentIds: selectedDocIds });
      } else if (activeTool === 'weak_topics') {
        const res = await api.post('/ai-tools/weak-topics');
        setDiagnosticResult(res.data);
      } else if (activeTool === 'duplicate_detection') {
        const res = await api.post('/ai-tools/duplicate-detection', {
          mcqSetId: selectedMcqSetId || undefined,
        });
        setDuplicateResult(res.data);
      }
      if (apiRes?.data?.output) {
        const item = {
          _id: `${Date.now()}`,
          toolType: activeTool,
          title: apiRes.data.output.title,
          payload: apiRes.data.output.payload,
          createdAt: new Date().toISOString(),
        };
        setToolOutputs((prev) => ({
          ...prev,
          [activeTool]: [item, ...(prev[activeTool] || [])],
        }));
      }
      showToast({ kind: 'success', title: 'AI tool completed' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Tool error', message: getApiErrorMessage(err) });
    } finally {
      setRunning(false);
    }
  };

  const sendAssistantMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || selectedDocIds.length === 0) return;
    const question = chatInput.trim();
    const nextHistory = [...chatMessages, { role: 'user' as const, text: question }];
    setChatMessages(nextHistory);
    setChatInput('');
    setRunning(true);
    try {
      const res = await api.post<{ answer: string }>('/ai-tools/study-assistant', {
        documentIds: selectedDocIds,
        question,
        history: chatMessages,
      });
      setChatMessages([...nextHistory, { role: 'assistant', text: res.data.answer }]);
    } catch (err) {
      showToast({ kind: 'error', title: 'Assistant error', message: getApiErrorMessage(err) });
    } finally {
      setRunning(false);
    }
  };

  const handleDeleteOutput = (id: string) => {
    setToolOutputs((prev) => ({
      ...prev,
      [activeTool]: (prev[activeTool] || []).filter((x) => x._id !== id),
    }));
  };

  const latestOutput = outputs[0];
  const needsDocuments = !['weak_topics', 'duplicate_detection'].includes(activeTool);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Advanced AI Study Tools
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Nine specialized Gemini tools operating directly on your uploaded PDFs and actual quiz history.
        </p>
      </div>

      {/* Tool Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TOOL_CARDS.map((t) => {
          const Icon = t.icon;
          const isAct = activeTool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSearchParams({ tool: t.id })}
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                isAct ? 'glass-elevated border-violet-400/60 ring-1 ring-violet-400/40' : 'glass-panel hover:bg-white/5'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isAct ? 'btn-primary-gradient' : 'glass-subtle text-cyan-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {t.label}
                </div>
                <div className="text-xs mt-0.5 line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                  {t.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls Bar */}
      <GlassCard gradientBorder className="space-y-4">
        {needsDocuments && (
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Select Extracted PDFs ({selectedDocIds.length} selected)
            </label>
            {documents.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Upload and extract a PDF in My Documents first.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {documents.map((doc) => {
                  const sel = selectedDocIds.includes(doc._id);
                  return (
                    <button
                      key={doc._id}
                      type="button"
                      onClick={() => toggleDoc(doc._id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                        sel ? 'btn-primary-gradient' : 'glass-subtle'
                      }`}
                      style={sel ? undefined : { color: 'var(--text-secondary)' }}
                    >
                      {doc.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTool === 'study_notes' && (
          <Input
            label="Optional Topic Focus"
            placeholder="e.g. Reaction Mechanisms, Dynamic Programming"
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value)}
          />
        )}

        {activeTool === 'flashcards' && (
          <div className="max-w-xs">
            <Input
              label="Number of Flashcards (5-30)"
              type="number"
              min={5}
              max={30}
              value={flashcardCount}
              onChange={(e) => setFlashcardCount(Number(e.target.value))}
            />
          </div>
        )}

        {activeTool === 'pyq_analysis' && (
          <div>
            <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Previous Year Question Paper PDF
            </label>
            <select
              value={pyqDocId}
              onChange={(e) => setPyqDocId(e.target.value)}
              className="w-full max-w-md h-10 px-3 rounded-xl text-sm border bg-transparent"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="" className="bg-slate-900">Select PYQ PDF...</option>
              {documents.map((d) => (
                <option key={d._id} value={d._id} className="bg-slate-900">
                  {d.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {activeTool === 'duplicate_detection' && (
          <div>
            <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              MCQ Set to Scan (Optional — leave blank to scan all sets)
            </label>
            <select
              value={selectedMcqSetId}
              onChange={(e) => setSelectedMcqSetId(e.target.value)}
              className="w-full max-w-md h-10 px-3 rounded-xl text-sm border bg-transparent"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="" className="bg-slate-900">All My MCQ Sets</option>
              {mcqSets.map((s) => (
                <option key={s._id} value={s._id} className="bg-slate-900">
                  {s.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {activeTool !== 'study_assistant' && (
          <div className="flex justify-end">
            <Button
              isLoading={running}
              disabled={
                (needsDocuments && activeTool !== 'pyq_analysis' && selectedDocIds.length === 0) ||
                (activeTool === 'pyq_analysis' && !pyqDocId)
              }
              onClick={runSelectedTool}
            >
              Run {TOOL_CARDS.find((t) => t.id === activeTool)?.label}
            </Button>
          </div>
        )}
      </GlassCard>

      {/* AI Study Assistant Chat Interface */}
      {activeTool === 'study_assistant' && (
        <GlassCard variant="elevated" className="space-y-4">
          <div className="min-h-[260px] max-h-[420px] overflow-y-auto space-y-3 p-2">
            {chatMessages.length === 0 ? (
              <p className="text-sm text-center py-16" style={{ color: 'var(--text-muted)' }}>
                Select one or more PDFs above and ask any question about definitions, derivations, or concepts.
              </p>
            ) : (
              chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-2xl text-sm whitespace-pre-wrap max-w-[85%] ${
                    m.role === 'user'
                      ? 'ml-auto bg-violet-500/20 border border-violet-400/35'
                      : 'mr-auto glass-subtle'
                  }`}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <div className="text-[10px] font-semibold uppercase mb-1 text-cyan-400">
                    {m.role === 'user' ? 'You' : 'PrepGenius AI Tutor'}
                  </div>
                  {m.text}
                </div>
              ))
            )}
          </div>

          <form onSubmit={sendAssistantMessage} className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                selectedDocIds.length === 0
                  ? 'Select at least one PDF above first...'
                  : 'Ask a question grounded in your selected PDFs...'
              }
              disabled={selectedDocIds.length === 0 || running}
              className="flex-1 h-11 px-4 rounded-xl text-sm border bg-transparent"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <Button
              type="submit"
              isLoading={running}
              disabled={selectedDocIds.length === 0 || !chatInput.trim()}
              leftIcon={<Send className="w-4 h-4" />}
            >
              Ask
            </Button>
          </form>
        </GlassCard>
      )}

      {/* Weak Topic Detection Result */}
      {activeTool === 'weak_topics' && diagnosticResult && (
        <GlassCard variant="elevated" className="space-y-4">
          <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Weak Topic Diagnostic
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {String(diagnosticResult.diagnosticSummary || '')}
          </p>
          {Array.isArray(diagnosticResult.remediationSteps) &&
            (diagnosticResult.remediationSteps as Array<{ topic: string; rootCauseHint: string; recommendedAction: string }>).map(
              (step, idx) => (
                <div key={idx} className="p-3.5 rounded-xl glass-subtle space-y-1">
                  <div className="text-sm font-semibold text-amber-300">{step.topic}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {step.rootCauseHint}
                  </div>
                  <div className="text-xs text-cyan-400 font-medium">{step.recommendedAction}</div>
                </div>
              )
            )}
        </GlassCard>
      )}

      {/* Duplicate MCQ Scan Result */}
      {activeTool === 'duplicate_detection' && duplicateResult && (
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Duplicate Scan Report
            </h2>
            <Badge tone={(duplicateResult.duplicateCount as number) > 0 ? 'amber' : 'emerald'}>
              {String(duplicateResult.duplicateCount)} potential duplicate(s) across{' '}
              {String(duplicateResult.totalScanned)} MCQs
            </Badge>
          </div>
          {Array.isArray(duplicateResult.duplicates) &&
            (duplicateResult.duplicates as Array<{
              similarity: number;
              keep: { question: string };
              duplicate: { _id: string; question: string };
            }>)
              .filter((pair) => !removedDuplicateIds.includes(pair.duplicate._id))
              .map((pair, i) => (
                <div key={pair.duplicate._id || i} className="p-4 rounded-xl glass-subtle space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="amber">{pair.similarity}% similarity</Badge>
                    <Button
                      size="sm"
                      variant="danger"
                      isLoading={removingDupId === pair.duplicate._id}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => handleRemoveDuplicate(pair.duplicate._id)}
                    >
                      Remove Duplicate
                    </Button>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-primary)' }}>
                    <strong>Original:</strong> {pair.keep.question}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <strong>Duplicate:</strong> {pair.duplicate.question}
                  </p>
                </div>
              ))}
        </GlassCard>
      )}

      {/* Persisted Output Viewers (Notes, Chapters, Flashcards, Important Qs, PYQ, Smart Revision) */}
      {!['study_assistant', 'weak_topics', 'duplicate_detection'].includes(activeTool) && latestOutput && (
        <GlassCard variant="elevated" className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {latestOutput.title}
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Generated {new Date(latestOutput.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              onClick={() => handleDeleteOutput(latestOutput._id)}
              className="p-2 rounded-xl glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
              aria-label="Delete output"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {activeTool === 'flashcards' && Array.isArray(latestOutput.payload.flashcards) && (() => {
            const cards = latestOutput.payload.flashcards as Array<{
              front: string;
              back: string;
              topic: string;
              pageReference?: string;
            }>;
            const current = cards[cardIndex] || cards[0];
            if (!current) return null;
            return (
              <div className="space-y-4 max-w-xl mx-auto py-4">
                <div
                  onClick={() => setCardFlipped((f) => !f)}
                  className="min-h-[210px] p-6 rounded-2xl glass-panel glass-gradient-border flex flex-col items-center justify-center text-center cursor-pointer select-none"
                >
                  <Badge tone="cyan" className="mb-3">
                    {cardFlipped ? 'ANSWER' : 'QUESTION'} • {current.topic}
                  </Badge>
                  <p className="text-base font-medium leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {cardFlipped ? current.back : current.front}
                  </p>
                  <span className="mt-4 text-[11px] inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                    <RotateCw className="w-3 h-3" /> Click card to flip
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={cardIndex === 0}
                    onClick={() => {
                      setCardIndex((i) => i - 1);
                      setCardFlipped(false);
                    }}
                  >
                    Previous Card
                  </Button>
                  <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    {cardIndex + 1} / {cards.length}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={cardIndex >= cards.length - 1}
                    onClick={() => {
                      setCardIndex((i) => i + 1);
                      setCardFlipped(false);
                    }}
                  >
                    Next Card
                  </Button>
                </div>
              </div>
            );
          })()}

          {activeTool === 'study_notes' && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {String(latestOutput.payload.overview || '')}
              </p>
              {Array.isArray(latestOutput.payload.sections) &&
                (latestOutput.payload.sections as Array<{
                  heading: string;
                  keyPoints: string[];
                  definitions?: string[];
                  formulasOrRules?: string[];
                  pageReference?: string;
                }>).map((sec, idx) => (
                  <div key={idx} className="p-4 rounded-xl glass-subtle space-y-2">
                    <div className="flex justify-between">
                      <h3 className="text-sm font-semibold text-violet-300">{sec.heading}</h3>
                      {sec.pageReference && (
                        <span className="text-xs font-mono-num text-cyan-400">{sec.pageReference}</span>
                      )}
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                      {sec.keyPoints.map((kp, i) => (
                        <li key={i}>{kp}</li>
                      ))}
                    </ul>
                    {Array.isArray(sec.definitions) && sec.definitions.length > 0 && (
                      <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 mb-1">
                          Key Definitions
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {sec.definitions.map((def, i) => (
                            <li key={i}>{def}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(sec.formulasOrRules) && sec.formulasOrRules.length > 0 && (
                      <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-1">
                          Formulas &amp; Rules
                        </p>
                        <ul className="list-disc pl-4 space-y-1 text-xs font-mono-num" style={{ color: 'var(--text-primary)' }}>
                          {sec.formulasOrRules.map((rule, i) => (
                            <li key={i}>{rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}

          {activeTool === 'chapter_summaries' && Array.isArray(latestOutput.payload.chapters) && (
            <div className="space-y-3">
              {(latestOutput.payload.chapters as Array<{
                chapterNumber: number;
                title: string;
                summary: string;
                pageRange: string;
                keyPoints: string[];
              }>).map((ch, idx) => (
                <div key={idx} className="p-4 rounded-xl glass-subtle space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Chapter {ch.chapterNumber}: {ch.title}
                    </span>
                    <span className="text-xs font-mono-num text-cyan-400">{ch.pageRange}</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {ch.summary}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTool === 'important_questions' && Array.isArray(latestOutput.payload.questions) && (
            <div className="space-y-3">
              {(latestOutput.payload.questions as Array<{
                question: string;
                weightage: string;
                questionFormat: string;
                modelAnswerOutline: string;
                sourceReference: string;
              }>).map((q, idx) => (
                <div key={idx} className="p-4 rounded-xl glass-subtle space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Badge tone={q.weightage === 'high' ? 'purple' : 'blue'}>{q.weightage} yield</Badge>
                    <Badge tone="neutral">{q.questionFormat}</Badge>
                    <span className="text-xs font-mono-num text-cyan-400">{q.sourceReference}</span>
                  </div>
                  <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    {idx + 1}. {q.question}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <strong>Key Outline:</strong> {q.modelAnswerOutline}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTool === 'pyq_analysis' && (
            <div className="space-y-4">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {String(latestOutput.payload.patternSummary || '')}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Array.isArray(latestOutput.payload.topicFrequency) &&
                  (latestOutput.payload.topicFrequency as Array<{
                    topic: string;
                    questionCount: number;
                    priority: string;
                  }>).map((tf, i) => (
                    <div key={i} className="p-3 rounded-xl glass-subtle flex justify-between items-center">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {tf.topic}
                      </span>
                      <Badge tone={tf.priority === 'high' ? 'rose' : 'blue'}>
                        {tf.questionCount} Qs • {tf.priority}
                      </Badge>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {activeTool === 'smart_revision' && (
            <div className="space-y-4">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {String(latestOutput.payload.revisionPlanSummary || '')}
              </p>
              {Array.isArray(latestOutput.payload.focusAreas) &&
                (latestOutput.payload.focusAreas as Array<{
                  topic: string;
                  whyPrioritized: string;
                  rapidSummary: string;
                  commonPitfalls: string[];
                  quickRecallChecks: string[];
                }>).map((fa, idx) => (
                  <div key={idx} className="p-4 rounded-xl glass-subtle space-y-2">
                    <div className="text-sm font-semibold text-cyan-300">{fa.topic}</div>
                    <div className="text-xs text-amber-300">{fa.whyPrioritized}</div>
                    <p className="text-xs" style={{ color: 'var(--text-primary)' }}>
                      {fa.rapidSummary}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
};
