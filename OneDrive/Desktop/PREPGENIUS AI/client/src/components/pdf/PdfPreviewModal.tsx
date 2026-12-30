import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { getStoredAccessToken } from '../../lib/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  documentId: string | null;
  documentTitle?: string;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  open,
  onClose,
  documentId,
  documentTitle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !documentId) return;
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    setLoading(true);
    setError('');
    setPageNumber(1);

    (async () => {
      try {
        const apiBase = import.meta.env.VITE_API_URL || '/api/v1';
        const token = getStoredAccessToken();
        const resp = await fetch(`${apiBase}/documents/${documentId}/file`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!resp.ok) throw new Error('Unable to load PDF preview');
        const arrayBuffer = await resp.arrayBuffer();
        const task = pdfjsLib.getDocument({ data: arrayBuffer });
        const doc = await task.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load PDF');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.destroy();
      setPdfDoc(null);
    };
  }, [open, documentId]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancelled renders
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={documentTitle || 'PDF Preview'}
      subtitle={totalPages > 0 ? `Page ${pageNumber} of ${totalPages}` : undefined}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 glass-subtle rounded-xl p-2.5">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pageNumber <= 1 || loading}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
            >
              Prev
            </Button>
            <span className="text-xs font-mono-num px-2" style={{ color: 'var(--text-primary)' }}>
              {pageNumber} / {totalPages || '-'}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={pageNumber >= totalPages || loading}
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              Next
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setScale((s) => Math.max(0.6, Math.round((s - 0.15) * 100) / 100))}
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span className="text-xs font-mono-num w-12 text-center" style={{ color: 'var(--text-secondary)' }}>
              {Math.round(scale * 100)}%
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setScale((s) => Math.min(2.2, Math.round((s + 0.15) * 100) / 100))}
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="min-h-[380px] rounded-xl glass-subtle p-3 overflow-auto flex items-start justify-center">
          {loading ? (
            <div className="py-20 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Rendering PDF pages...
              </span>
            </div>
          ) : error ? (
            <div className="py-20 text-sm text-rose-400">{error}</div>
          ) : (
            <canvas ref={canvasRef} className="rounded-lg shadow-lg max-w-full h-auto" />
          )}
        </div>
      </div>
    </Modal>
  );
};
