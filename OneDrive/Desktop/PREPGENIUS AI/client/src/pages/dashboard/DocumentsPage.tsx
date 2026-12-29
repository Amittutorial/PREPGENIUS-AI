import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileUp,
  FileText,
  Eye,
  Trash2,
  Edit3,
  Check,
  X,
  Sparkles,
  CheckSquare,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import type { StudyDocument } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { PdfPreviewModal } from '../../components/pdf/PdfPreviewModal';
import { useToast } from '../../context/ToastContext';

interface QueuedFile {
  id: string;
  file: File;
  customName: string;
}

const MAX_MB = 25;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [subject, setSubject] = useState('General');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [previewDoc, setPreviewDoc] = useState<StudyDocument | null>(null);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');

  const { data: documents = [], isLoading } = useQuery<StudyDocument[]>({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await api.get<{ documents: StudyDocument[] }>('/documents');
      return res.data.documents;
    },
    refetchInterval: (query) => {
      const docs = query.state.data || [];
      const hasInProgress = docs.some(
        (d) =>
          d.extractionStatus === 'uploaded' ||
          d.extractionStatus === 'extracting' ||
          d.extractionStatus === 'ocr_running' ||
          d.analysisStatus === 'queued' ||
          d.analysisStatus === 'analyzing'
      );
      return hasInProgress ? 2500 : false;
    },
  });

  const addFilesToQueue = (fileList: FileList | null) => {
    if (!fileList) return;
    const valid: QueuedFile[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach((file) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        errors.push(`"${file.name}" is not a PDF file.`);
        return;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        errors.push(`"${file.name}" exceeds ${MAX_MB} MB limit.`);
        return;
      }
      valid.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        customName: file.name.replace(/\.pdf$/i, ''),
      });
    });

    if (errors.length > 0) {
      showToast({ kind: 'error', title: 'File validation error', message: errors.join(' ') });
    }
    if (valid.length > 0) {
      setQueuedFiles((prev) => [...prev, ...valid].slice(0, 10));
    }
  };

  const handleUploadBatch = async () => {
    if (queuedFiles.length === 0) return;

    const formData = new FormData();
    queuedFiles.forEach((item) => formData.append('files', item.file));
    formData.append('customNames', JSON.stringify(queuedFiles.map((q) => q.customName)));
    formData.append('subject', subject.trim() || 'General');

    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setUploadProgress(0);

    try {
      const res = await api.post<{ documents: StudyDocument[]; warning?: string }>(
        '/documents/upload',
        formData,
        {
          signal: controller.signal,
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (evt) => {
            if (evt.total) {
              setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          },
        }
      );

      setQueuedFiles([]);
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast({
        kind: 'success',
        title: `${res.data.documents.length} PDF(s) uploaded`,
        message: res.data.warning || 'Text & OCR extraction started automatically.',
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'CanceledError') {
        showToast({ kind: 'info', title: 'Upload cancelled' });
      } else {
        showToast({ kind: 'error', title: 'Upload failed', message: getApiErrorMessage(err) });
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
      abortRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
  };

  const handleSaveRename = async (id: string) => {
    try {
      await api.patch(`/documents/${id}`, { title: editTitle, subject: editSubject });
      setEditingDocId(null);
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      showToast({ kind: 'success', title: 'Document updated' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Update failed', message: getApiErrorMessage(err) });
    }
  };

  const handleDelete = async (doc: StudyDocument) => {
    try {
      await api.delete(`/documents/${doc._id}`);
      setSelectedDocIds((prev) => prev.filter((id) => id !== doc._id));
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast({ kind: 'success', title: `Deleted "${doc.title}"` });
    } catch (err) {
      showToast({ kind: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  };

  const handleRetryExtraction = async (id: string) => {
    try {
      await api.post(`/documents/${id}/retry-extraction`);
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      showToast({ kind: 'info', title: 'Re-extraction started' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Retry failed', message: getApiErrorMessage(err) });
    }
  };

  const toggleSelectDoc = (id: string) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            My Study Documents
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Upload single or multiple PDFs. Text and scanned pages are automatically extracted and OCR-indexed.
          </p>
        </div>

        {selectedDocIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={() => navigate(`/dashboard/analysis?docs=${selectedDocIds.join(',')}`)}
            >
              Analyze Selected ({selectedDocIds.length})
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<CheckSquare className="w-3.5 h-3.5" />}
              onClick={() => navigate(`/dashboard/mcq-generator?docs=${selectedDocIds.join(',')}`)}
            >
              Generate MCQs
            </Button>
          </div>
        )}
      </div>

      {/* Multi-PDF Dropzone */}
      <GlassCard gradientBorder>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            addFilesToQueue(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
            dragActive ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/15 hover:border-violet-400/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              addFilesToQueue(e.target.files);
              e.target.value = '';
            }}
          />

          <div
            className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center"
            style={{ background: 'var(--gradient-primary-soft)', color: 'var(--accent-cyan)' }}
          >
            <FileUp className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Drag &amp; drop multiple PDF files here
          </h3>
          <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
            Up to 10 PDFs per batch • Max {MAX_MB} MB per file • Supports text PDFs &amp; scanned PDFs via OCR
          </p>
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
            Browse PDF Files
          </Button>
        </div>

        {/* Staged Upload Queue */}
        {queuedFiles.length > 0 && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="max-w-xs w-full">
                <Input
                  label="Subject / Course Tag"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Organic Chemistry, Algorithms"
                />
              </div>
              <div className="flex items-center gap-2">
                {uploading ? (
                  <Button variant="danger" size="sm" onClick={handleCancelUpload}>
                    Cancel Upload
                  </Button>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setQueuedFiles([])}>
                      Clear Queue
                    </Button>
                    <Button size="sm" onClick={handleUploadBatch}>
                      Upload {queuedFiles.length} PDF{queuedFiles.length > 1 ? 's' : ''}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono-num">
                  <span style={{ color: 'var(--text-secondary)' }}>Uploading batch...</span>
                  <span className="text-cyan-400">{uploadProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              {queuedFiles.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={item.customName}
                      disabled={uploading}
                      onChange={(e) =>
                        setQueuedFiles((prev) =>
                          prev.map((q) => (q.id === item.id ? { ...q, customName: e.target.value } : q))
                        )
                      }
                      className="w-full text-sm font-medium bg-transparent border-b border-transparent focus:border-cyan-400 focus:outline-none pb-0.5"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {item.file.name} • {formatBytes(item.file.size)}
                    </p>
                  </div>
                  {!uploading && (
                    <button
                      onClick={() => setQueuedFiles((prev) => prev.filter((q) => q.id !== item.id))}
                      className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 self-end sm:self-center cursor-pointer"
                      aria-label="Remove queued file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Uploaded Document Library */}
      {isLoading ? (
        <div className="py-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-cyan-400" />
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="Your document library is empty"
          description="Upload one or more PDF textbooks, slides, or scanned notes above to extract pages and analyze them with Gemini AI."
        />
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => {
            const isSelected = selectedDocIds.includes(doc._id);
            const isEditing = editingDocId === doc._id;

            return (
              <GlassCard key={doc._id} interactive className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectDoc(doc._id)}
                    className="mt-1.5 w-4 h-4 accent-violet-500 cursor-pointer"
                    aria-label={`Select ${doc.title}`}
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="px-2.5 py-1 rounded-lg text-sm border bg-transparent"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        />
                        <input
                          value={editSubject}
                          onChange={(e) => setEditSubject(e.target.value)}
                          className="px-2.5 py-1 rounded-lg text-xs border bg-transparent w-36"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                        />
                        <button
                          onClick={() => handleSaveRename(doc._id)}
                          className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 cursor-pointer"
                          aria-label="Save name"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEditingDocId(null)}
                          className="p-1.5 rounded-lg bg-white/10 text-slate-300 cursor-pointer"
                          aria-label="Cancel rename"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {doc.title}
                        </h3>
                        <Badge tone="purple">{doc.subject}</Badge>
                        {doc.extractionMode !== 'none' && (
                          <Badge tone="cyan">
                            {doc.extractionMode === 'ocr'
                              ? 'OCR'
                              : doc.extractionMode === 'mixed'
                              ? 'Text + OCR'
                              : 'Text PDF'}
                          </Badge>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      <span>{doc.pageCount ? `${doc.pageCount} pages` : 'Counting pages...'}</span>
                      <span>{formatBytes(doc.fileSize)}</span>
                      <span>Coverage: {doc.pageCoverage}%</span>
                      <span className="truncate">{doc.processingMessage}</span>
                    </div>

                    {(doc.extractionStatus === 'extracting' || doc.extractionStatus === 'ocr_running') && (
                      <div className="h-1.5 max-w-md rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
                          style={{ width: `${doc.processingProgress}%` }}
                        />
                      </div>
                    )}

                    {doc.errorMessage && (
                      <div className="flex items-center gap-1.5 text-xs text-rose-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{doc.errorMessage}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Badge
                    tone={
                      doc.analysisStatus === 'completed'
                        ? 'emerald'
                        : doc.analysisStatus === 'failed' || doc.extractionStatus === 'failed'
                        ? 'rose'
                        : 'blue'
                    }
                  >
                    {doc.extractionStatus !== 'extracted'
                      ? `Extract: ${doc.extractionStatus}`
                      : `AI: ${doc.analysisStatus}`}
                  </Badge>

                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                    onClick={() => setPreviewDoc(doc)}
                  >
                    Preview
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                    disabled={doc.extractionStatus !== 'extracted'}
                    onClick={() => navigate(`/dashboard/analysis?docs=${doc._id}`)}
                  >
                    Analyze
                  </Button>

                  {doc.extractionStatus === 'failed' && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      onClick={() => handleRetryExtraction(doc._id)}
                    >
                      Retry
                    </Button>
                  )}

                  <button
                    onClick={() => {
                      setEditingDocId(doc._id);
                      setEditTitle(doc.title);
                      setEditSubject(doc.subject);
                    }}
                    className="p-2 rounded-xl glass-subtle hover:bg-white/10 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                    aria-label="Rename document"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDelete(doc)}
                    className="p-2 rounded-xl glass-subtle hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <PdfPreviewModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        documentId={previewDoc?._id || null}
        documentTitle={previewDoc?.title}
      />
    </div>
  );
};
