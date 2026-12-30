import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Sparkles,
  BookOpen,
  Layers,
  Sigma,
  BookMarked,
  Repeat,
  CheckSquare,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ChapterItem, DocumentAnalysis, StudyDocument, TopicItem } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../context/ToastContext';

export const AnalysisPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialDocs = searchParams.get('docs')?.split(',').filter(Boolean) || [];
  const initialAnalysisId = searchParams.get('id') || '';

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(initialDocs);
  const [sessionTitle, setSessionTitle] = useState('');
  const [activeAnalysisId, setActiveAnalysisId] = useState(initialAnalysisId);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'chapters' | 'topics' | 'definitions' | 'formulas' | 'overlaps'
  >('overview');
  const [starting, setStarting] = useState(false);

  const { data: documents = [] } = useQuery<StudyDocument[]>({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await api.get<{ documents: StudyDocument[] }>('/documents');
      return res.data.documents;
    },
  });

  const { data: analyses = [] } = useQuery<DocumentAnalysis[]>({
    queryKey: ['analyses'],
    queryFn: async () => {
      const res = await api.get<{ analyses: DocumentAnalysis[] }>('/analysis');
      return res.data.analyses;
    },
    refetchInterval: (query) => {
      const list = query.state.data || [];
      return list.some((a) => a.status === 'queued' || a.status === 'processing') ? 2000 : false;
    },
  });

  useEffect(() => {
    if (!activeAnalysisId && analyses.length > 0) {
      setActiveAnalysisId(analyses[0]._id);
    }
  }, [analyses, activeAnalysisId]);

  const { data: detail } = useQuery<{
    analysis: DocumentAnalysis;
    chapters: ChapterItem[];
    topics: TopicItem[];
  }>({
    queryKey: ['analysis-detail', activeAnalysisId],
    queryFn: async () => {
      const res = await api.get(`/analysis/${activeAnalysisId}`);
      return res.data;
    },
    enabled: Boolean(activeAnalysisId),
    refetchInterval: (query) => {
      const status = query.state.data?.analysis?.status;
      return status === 'queued' || status === 'processing' ? 1800 : false;
    },
  });

  const extractedDocs = documents.filter((d) => d.extractionStatus === 'extracted');

  const handleStartAnalysis = async () => {
    if (selectedDocIds.length === 0) {
      showToast({ kind: 'error', title: 'Select at least one extracted PDF' });
      return;
    }
    setStarting(true);
    try {
      const res = await api.post<{ analysis: DocumentAnalysis }>('/analysis', {
        documentIds: selectedDocIds,
        title: sessionTitle.trim() || undefined,
      });
      setActiveAnalysisId(res.data.analysis._id);
      setSearchParams({ id: res.data.analysis._id });
      setSessionTitle('');
      await queryClient.invalidateQueries({ queryKey: ['analyses'] });
      showToast({ kind: 'success', title: 'Gemini AI analysis started' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Could not start analysis', message: getApiErrorMessage(err) });
    } finally {
      setStarting(false);
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      await api.delete(`/analysis/${id}`);
      if (activeAnalysisId === id) setActiveAnalysisId('');
      await queryClient.invalidateQueries({ queryKey: ['analyses'] });
      showToast({ kind: 'success', title: 'Analysis deleted' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  const active = detail?.analysis;
  const chapters = detail?.chapters || [];
  const topics = detail?.topics || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Gemini AI Document Analysis
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Analyze single PDFs or combine multiple study documents into a unified topic &amp; chapter knowledge base.
          </p>
        </div>
      </div>

      {/* Launch Analysis Panel */}
      <GlassCard gradientBorder>
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              1. Select Extracted PDFs ({selectedDocIds.length} selected)
            </h2>
            {extractedDocs.length === 0 ? (
              <p className="text-xs py-3" style={{ color: 'var(--text-muted)' }}>
                No extracted PDFs ready yet. Upload PDFs in My Documents first.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {extractedDocs.map((doc) => {
                  const checked = selectedDocIds.includes(doc._id);
                  return (
                    <label
                      key={doc._id}
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 cursor-pointer transition-all ${
                        checked ? 'border-violet-400/60 bg-violet-500/15' : 'glass-subtle'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDocIds((prev) =>
                            prev.includes(doc._id) ? prev.filter((x) => x !== doc._id) : [...prev, doc._id]
                          )
                        }
                        className="accent-violet-500"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {doc.title}
                        </div>
                        <div style={{ color: 'var(--text-muted)' }}>{doc.pageCount} pages</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:w-80 space-y-4 flex flex-col justify-between">
            <Input
              label="Session Title (Optional)"
              placeholder="e.g. Midterm Combined Pack"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
            />
            <Button
              size="lg"
              isLoading={starting}
              disabled={selectedDocIds.length === 0}
              leftIcon={<Sparkles className="w-4 h-4" />}
              onClick={handleStartAnalysis}
            >
              {selectedDocIds.length > 1 ? 'Run Combined AI Analysis' : 'Run AI Analysis'}
            </Button>
          </div>
        </div>
      </GlassCard>

      {/* Existing Analyses & Detail View */}
      {analyses.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-6 h-6" />}
          title="No AI analyses run yet"
          description="Select one or more uploaded PDFs above to extract chapters, key definitions, formulas, and repeated topics."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: History List */}
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider px-1" style={{ color: 'var(--text-muted)' }}>
              Analysis Sessions
            </h2>
            {analyses.map((a) => (
              <GlassCard
                key={a._id}
                interactive
                padding="sm"
                onClick={() => setActiveAnalysisId(a._id)}
                className={`cursor-pointer ${
                  activeAnalysisId === a._id ? 'ring-1 ring-violet-400/70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {a.title}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {a.analysisType === 'combined' ? 'Multi-PDF Combined' : 'Single PDF'} •{' '}
                      {a.totalPages} pages
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge
                      tone={
                        a.status === 'completed'
                          ? 'emerald'
                          : a.status === 'failed'
                          ? 'rose'
                          : 'cyan'
                      }
                    >
                      {a.status === 'processing' ? `${a.progress}%` : a.status}
                    </Badge>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteAnalysis(a._id);
                      }}
                      className="p-1 rounded-md hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                      aria-label="Delete analysis"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>

          {/* Right: Progress Screen or Knowledge Explorer */}
          <div className="lg:col-span-8">
            {active && (active.status === 'queued' || active.status === 'processing') && (
              <GlassCard variant="elevated" gradientBorder padding="lg" className="text-center space-y-5">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
                  className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center glass-gradient-border"
                  style={{ background: 'var(--gradient-primary-soft)', color: 'var(--accent-cyan)' }}
                >
                  <Sparkles className="w-7 h-7" />
                </motion.div>

                <div>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    Gemini AI Analysis in Progress
                  </h2>
                  <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {active.currentPhase}
                  </p>
                </div>

                <div className="max-w-lg mx-auto space-y-2">
                  <div className="flex justify-between text-xs font-mono-num">
                    <span style={{ color: 'var(--text-muted)' }}>
                      Chunks: {active.chunksCompleted} / {active.chunksTotal || '?'}
                    </span>
                    <span className="text-cyan-400">{active.progress}%</span>
                  </div>
                  <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 via-blue-500 to-cyan-400 transition-all duration-300"
                      style={{ width: `${active.progress}%` }}
                    />
                  </div>
                  <p className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                    Pages processed: {active.pagesProcessed} / {active.totalPages}
                  </p>
                </div>
              </GlassCard>
            )}

            {active && active.status === 'failed' && (
              <GlassCard className="border-rose-500/30 space-y-3">
                <div className="flex items-center gap-2 text-rose-400 font-semibold">
                  <AlertCircle className="w-5 h-5" />
                  <span>Analysis Failed</span>
                </div>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {active.errorMessage || 'An unexpected error occurred during Gemini processing.'}
                </p>
              </GlassCard>
            )}

            {active && active.status === 'completed' && (
              <GlassCard variant="elevated" className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                        {active.title}
                      </h2>
                    </div>
                    <p className="text-xs mt-0.5 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {active.pagesProcessed} pages • {chapters.length} chapters • {topics.length} topics •{' '}
                      {active.definitions.length} definitions • {active.formulas.length} formulas
                    </p>
                  </div>
                  <Button
                    size="sm"
                    leftIcon={<CheckSquare className="w-3.5 h-3.5" />}
                    onClick={() =>
                      navigate(
                        `/dashboard/mcq-generator?docs=${active.documentIds
                          .map((d) => (typeof d === 'string' ? d : (d as unknown as { _id: string })._id))
                          .join(',')}`
                      )
                    }
                  >
                    Generate MCQs
                  </Button>
                </div>

                {/* Result Explorer Tabs */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'overview', label: 'Summary', icon: Sparkles },
                    { id: 'chapters', label: `Chapters (${chapters.length})`, icon: BookOpen },
                    { id: 'topics', label: `Topics (${topics.length})`, icon: Layers },
                    { id: 'definitions', label: `Definitions (${active.definitions.length})`, icon: BookMarked },
                    { id: 'formulas', label: `Formulas (${active.formulas.length})`, icon: Sigma },
                    { id: 'overlaps', label: 'Repeated & Overlaps', icon: Repeat },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isAct = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as typeof activeTab)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                          isAct ? 'btn-primary-gradient' : 'glass-subtle hover:bg-white/10'
                        }`}
                        style={isAct ? undefined : { color: 'var(--text-secondary)' }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'overview' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl glass-subtle text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                      {active.summary}
                    </div>
                    {active.keyConcepts.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                          Key Concepts &amp; Connections
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {active.keyConcepts.map((kc, idx) => (
                            <div key={idx} className="p-3.5 rounded-xl glass-subtle space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {kc.concept}
                                </span>
                                {kc.pageReference && (
                                  <span className="text-[11px] font-mono-num text-cyan-400">
                                    p. {kc.pageReference}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {kc.description}
                              </p>
                              {kc.relatedConcepts?.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {kc.relatedConcepts.map((rel) => (
                                    <Badge key={rel} tone="neutral">
                                      {rel}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'chapters' && (
                  <div className="space-y-3">
                    {chapters.map((ch) => (
                      <div key={ch._id} className="p-4 rounded-xl glass-subtle space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                            Chapter {ch.chapterNumber}: {ch.title}
                          </h3>
                          <span className="text-xs font-mono-num text-cyan-400">
                            {ch.sourceDocumentTitle} • pp. {ch.startPage}–{ch.endPage}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {ch.summary}
                        </p>
                        {ch.keyPoints.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {ch.keyPoints.map((kp, i) => (
                              <li key={i}>{kp}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'topics' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {topics.map((tp) => (
                      <div key={tp._id} className="p-3.5 rounded-xl glass-subtle space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {tp.name}
                          </span>
                          <Badge
                            tone={
                              tp.importance === 'high'
                                ? 'purple'
                                : tp.importance === 'medium'
                                ? 'blue'
                                : 'neutral'
                            }
                          >
                            {tp.importance} ({tp.importanceScore})
                          </Badge>
                        </div>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {tp.summary}
                        </p>
                        <div className="text-[11px] font-mono-num flex flex-wrap gap-2" style={{ color: 'var(--text-muted)' }}>
                          <span>{tp.chapterTitle}</span>
                          {tp.pageReferences.length > 0 && <span>• pp. {tp.pageReferences.join(', ')}</span>}
                          {tp.isRepeated && <span className="text-emerald-400">• Repeated {tp.repetitionCount}×</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'definitions' && (
                  <div className="space-y-2.5">
                    {active.definitions.length === 0 ? (
                      <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                        No explicit glossary definitions extracted from these documents.
                      </p>
                    ) : (
                      active.definitions.map((d, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl glass-subtle">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-semibold text-violet-300">{d.term}</span>
                            {d.pageReference && (
                              <span className="text-xs font-mono-num text-cyan-400">
                                {d.documentTitle} • p. {d.pageReference}
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                            {d.definition}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'formulas' && (
                  <div className="space-y-2.5">
                    {active.formulas.length === 0 ? (
                      <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                        No mathematical formulas detected in these documents.
                      </p>
                    ) : (
                      active.formulas.map((f, idx) => (
                        <div key={idx} className="p-4 rounded-xl glass-subtle space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {f.name}
                            </span>
                            {f.pageReference && (
                              <span className="text-xs font-mono-num text-cyan-400">
                                {f.documentTitle} • p. {f.pageReference}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-num text-sm text-violet-300 py-1">{f.expression}</div>
                          {f.variables && (
                            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                              Variables: {f.variables}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'overlaps' && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                        Repeated Topics
                      </h3>
                      <div className="space-y-2">
                        {active.repeatedTopics.length === 0 ? (
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            None detected.
                          </p>
                        ) : (
                          active.repeatedTopics.map((r, i) => (
                            <div key={i} className="p-3.5 rounded-xl glass-subtle">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {r.topic}
                                </span>
                                <Badge tone="emerald">{r.occurrences}× occurrences</Badge>
                              </div>
                              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {r.notes}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                        Overlapping Cross-Document Concepts
                      </h3>
                      <div className="space-y-2">
                        {active.overlappingConcepts.length === 0 ? (
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            Run a combined multi-PDF analysis to detect overlapping concepts across documents.
                          </p>
                        ) : (
                          active.overlappingConcepts.map((o, i) => (
                            <div key={i} className="p-3.5 rounded-xl glass-subtle">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {o.topic}
                                </span>
                                <span className="text-xs text-cyan-400">{o.documentTitles.join(', ')}</span>
                              </div>
                              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {o.notes}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </GlassCard>
            )}

            {!active && (
              <GlassCard className="py-16 text-center">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-400" />
              </GlassCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
