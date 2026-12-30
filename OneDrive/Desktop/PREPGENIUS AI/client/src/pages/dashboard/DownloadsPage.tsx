import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, FileType, Trash2, Sparkles } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { DownloadRecord, ExamAttempt, Examination, MCQSet } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const FORMAT_OPTIONS = [
  { id: 'questions_pdf', label: 'Questions-only PDF' },
  { id: 'answer_key_pdf', label: 'Questions + Answer Key PDF' },
  { id: 'explanations_pdf', label: 'Questions + Detailed Explanations PDF' },
  { id: 'docx', label: 'Editable DOCX (Word)' },
  { id: 'exam_paper_pdf', label: 'Printable Examination Paper PDF' },
] as const;

export const DownloadsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [sourceType, setSourceType] = useState<'mcq_set' | 'examination' | 'attempt_results'>(
    (searchParams.get('sourceType') as 'mcq_set' | 'examination' | 'attempt_results') || 'mcq_set'
  );
  const [sourceId, setSourceId] = useState(searchParams.get('sourceId') || '');
  const [format, setFormat] = useState<(typeof FORMAT_OPTIONS)[number]['id']>('explanations_pdf');

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [studentName, setStudentName] = useState(user?.name || '');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [duration, setDuration] = useState('60 mins');
  const [maxMarks, setMaxMarks] = useState('');
  const [instructions, setInstructions] = useState(
    'Answer all questions carefully. Each question has one best choice.'
  );
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [headerText, setHeaderText] = useState('PrepGenius AI Assessment');
  const [footerText, setFooterText] = useState('Upload. Understand. Practice. Achieve.');
  const [exporting, setExporting] = useState(false);

  const { data: mcqSets = [] } = useQuery<MCQSet[]>({
    queryKey: ['mcq-sets'],
    queryFn: async () => {
      const res = await api.get<{ mcqSets: MCQSet[] }>('/mcq/sets');
      return res.data.mcqSets.filter((s) => s.status === 'completed');
    },
  });

  const { data: examinations = [] } = useQuery<Examination[]>({
    queryKey: ['examinations'],
    queryFn: async () => {
      const res = await api.get<{ examinations: Examination[] }>('/exams');
      return res.data.examinations;
    },
  });

  const { data: attempts = [] } = useQuery<ExamAttempt[]>({
    queryKey: ['attempts'],
    queryFn: async () => {
      const res = await api.get<{ attempts: ExamAttempt[] }>('/practice');
      return res.data.attempts.filter((a) => a.status === 'completed');
    },
  });

  const { data: downloads = [] } = useQuery<DownloadRecord[]>({
    queryKey: ['downloads'],
    queryFn: async () => {
      const res = await api.get<{ downloads: DownloadRecord[] }>('/downloads');
      return res.data.downloads;
    },
  });

  useEffect(() => {
    if (sourceId) {
      if (sourceType === 'mcq_set') {
        const s = mcqSets.find((x) => x._id === sourceId);
        if (s) {
          setTitle(s.title);
          setSubject(s.subject);
          setMaxMarks(String(s.generatedCount));
        }
      } else if (sourceType === 'examination') {
        const e = examinations.find((x) => x._id === sourceId);
        if (e) {
          setTitle(e.title);
          setSubject(e.subject);
          setDuration(`${e.durationMinutes} mins`);
          setMaxMarks(String(e.questionCount));
          setInstructions(e.instructions);
        }
      } else if (sourceType === 'attempt_results') {
        const a = attempts.find((x) => x._id === sourceId);
        if (a) {
          setTitle(`${a.title} — Results Report`);
          setSubject(a.subject);
          setMaxMarks(String(a.totalQuestions));
        }
      }
      return;
    }

    // Default auto-select first available item
    if (sourceType === 'mcq_set' && mcqSets[0]) {
      setSourceId(mcqSets[0]._id);
    } else if (sourceType === 'examination' && examinations[0]) {
      setSourceId(examinations[0]._id);
    } else if (sourceType === 'attempt_results' && attempts[0]) {
      setSourceId(attempts[0]._id);
    }
  }, [sourceType, sourceId, mcqSets, examinations, attempts]);

  const handleGenerateExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId) {
      showToast({ kind: 'error', title: 'Select a question source first' });
      return;
    }
    setExporting(true);
    try {
      const res = await api.post<{ download: DownloadRecord; downloadUrl?: string }>('/downloads', {
        sourceType,
        sourceId,
        format,
        settings: {
          title: title.trim() || 'PrepGenius Study Paper',
          subject: subject.trim() || 'General',
          studentName: studentName.trim(),
          examDate,
          duration,
          maxMarks,
          instructions,
          includePageNumbers,
          headerText,
          footerText,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['downloads'] });
      showToast({ kind: 'success', title: 'Document generated', message: 'Download starting...' });
      if (res.data.downloadUrl) {
        window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        triggerFileDownload(res.data.download._id);
      }
    } catch (err) {
      showToast({ kind: 'error', title: 'Export failed', message: getApiErrorMessage(err) });
    } finally {
      setExporting(false);
    }
  };

  const triggerFileDownload = async (id: string) => {
    try {
      const res = await api.get<{ downloadUrl: string }>(`/downloads/${id}/url`);
      window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast({ kind: 'error', title: 'Download failed', message: getApiErrorMessage(err) });
    }
  };

  const handleDeleteDownload = async (id: string) => {
    try {
      await api.delete(`/downloads/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['downloads'] });
      showToast({ kind: 'info', title: 'Export deleted' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  const activeList =
    sourceType === 'mcq_set' ? mcqSets : sourceType === 'examination' ? examinations : attempts;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Download Center
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Export your actual generated MCQs, mock exams, and scored test reports as custom PDFs or editable DOCX files.
        </p>
      </div>

      {/* Export Builder */}
      <GlassCard gradientBorder>
        <form onSubmit={handleGenerateExport} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Source Type
              </label>
              <select
                value={sourceType}
                onChange={(e) => {
                  setSourceType(e.target.value as typeof sourceType);
                  setSourceId('');
                }}
                className="w-full h-11 px-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="mcq_set" className="bg-slate-900">Generated MCQ Set</option>
                <option value="examination" className="bg-slate-900">Mock Examination</option>
                <option value="attempt_results" className="bg-slate-900">Completed Attempt Report</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Select Source
              </label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="" className="bg-slate-900">-- Select --</option>
                {activeList.map((item) => (
                  <option key={item._id} value={item._id} className="bg-slate-900">
                    {item.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Export Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as typeof format)}
                className="w-full h-11 px-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id} className="bg-slate-900">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom Paper Settings */}
          <div className="pt-3 border-t space-y-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Custom Paper Settings
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input label="Paper Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
              <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <Input label="Student Name" value={studentName} onChange={(e) => setStudentName(e.target.value)} />
              <Input label="Exam Date" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
              <Input label="Duration" value={duration} onChange={(e) => setDuration(e.target.value)} />
              <Input label="Maximum Marks" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} />
              <Input label="Header Text" value={headerText} onChange={(e) => setHeaderText(e.target.value)} />
              <Input label="Footer Text" value={footerText} onChange={(e) => setFooterText(e.target.value)} />
              <label className="flex items-center gap-2.5 text-sm pt-6 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={includePageNumbers}
                  onChange={(e) => setIncludePageNumbers(e.target.checked)}
                  className="w-4 h-4 accent-violet-500"
                />
                <span>Include Page Numbers</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Examination Instructions
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full p-3 rounded-xl text-sm border bg-transparent"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="lg"
              isLoading={exporting}
              disabled={!sourceId}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate &amp; Download File
            </Button>
          </div>
        </form>
      </GlassCard>

      {/* Download History */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
          Generated Files History
        </h2>
        {downloads.length === 0 ? (
          <EmptyState
            icon={<Download className="w-6 h-6" />}
            title="No downloads created yet"
            description="Select an MCQ set, mock examination, or test report above to build a printable PDF or editable DOCX."
          />
        ) : (
          <div className="space-y-2.5">
            {downloads.map((dl) => (
              <GlassCard key={dl._id} interactive className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300 shrink-0">
                    {dl.format === 'docx' ? <FileType className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {dl.title}
                      </span>
                      <Badge tone={dl.format === 'docx' ? 'blue' : 'purple'}>
                        {dl.format.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-xs font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {dl.questionCount} questions • {(dl.fileSize / 1024).toFixed(1)} KB •{' '}
                      {new Date(dl.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => triggerFileDownload(dl._id)}
                  >
                    Download
                  </Button>
                  <button
                    onClick={() => handleDeleteDownload(dl._id)}
                    className="p-2 rounded-xl glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                    aria-label="Delete export"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
