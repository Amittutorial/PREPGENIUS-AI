import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { getDbClient } from '../../config/supabase.js';
import type { StudyDocumentRow } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { sanitizeFileSlug } from '../../utils/pdfValidation.js';
import { extractPdfPagesAndOcr } from './textExtraction.service.js';

const activeExtractionJobs = new Map<string, Promise<void>>();

export async function uploadPdfToStorage(options: {
  accessToken: string;
  userId: string;
  originalFileName: string;
  buffer: Buffer;
}): Promise<{ bucket: string; path: string }> {
  const db = getDbClient(options.accessToken);
  const slug = sanitizeFileSlug(options.originalFileName);
  const storagePath = `${options.userId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${slug}.pdf`;

  const { error } = await db.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, options.buffer, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new AppError(
      `Failed to store "${options.originalFileName}" in Supabase Storage: ${error.message}`,
      502,
      'STORAGE_UPLOAD_FAILED'
    );
  }

  return {
    bucket: env.SUPABASE_STORAGE_BUCKET,
    path: storagePath,
  };
}

export async function downloadPdfFromStorage(options: {
  accessToken?: string;
  bucket: string;
  path: string;
}): Promise<Buffer> {
  const db = getDbClient(options.accessToken);
  const { data, error } = await db.storage.from(options.bucket).download(options.path);
  if (error || !data) {
    throw new AppError(
      error?.message || 'Unable to download PDF from Supabase Storage.',
      404,
      'STORAGE_DOWNLOAD_FAILED'
    );
  }
  const ab = await data.arrayBuffer();
  return Buffer.from(ab);
}

export async function createSignedStorageUrl(options: {
  accessToken?: string;
  bucket: string;
  path: string;
  expiresInSeconds?: number;
  downloadFileName?: string;
}): Promise<string> {
  const db = getDbClient(options.accessToken);
  const { data, error } = await db.storage
    .from(options.bucket)
    .createSignedUrl(options.path, options.expiresInSeconds ?? 900, {
      ...(options.downloadFileName ? { download: options.downloadFileName } : {}),
    });

  if (error || !data?.signedUrl) {
    throw new AppError(
      error?.message || 'Failed to generate signed URL.',
      500,
      'SIGNED_URL_FAILED'
    );
  }

  return data.signedUrl;
}

export async function deleteStorageObject(options: {
  accessToken?: string;
  bucket: string;
  path: string;
}): Promise<void> {
  const db = getDbClient(options.accessToken);
  const { error } = await db.storage.from(options.bucket).remove([options.path]);
  if (error) {
    logger.warn({ bucket: options.bucket, path: options.path, err: error.message }, 'Storage delete warning');
  }
}

export function enqueueDocumentExtraction(
  documentId: string,
  accessToken?: string,
  preloadedBuffer?: Buffer
): Promise<void> {
  const existing = activeExtractionJobs.get(documentId);
  if (existing) return existing;

  const job = (async () => {
    const db = getDbClient(accessToken);
    try {
      const { data: doc, error } = await db
        .from('documents')
        .select('*')
        .eq('id', documentId)
        .single();

      if (error || !doc) return;
      const typedDoc = doc as StudyDocumentRow;

      await db
        .from('documents')
        .update({
          extraction_status: 'extracting',
          processing_progress: 5,
          processing_message: 'Loading PDF for page-by-page extraction...',
          error_message: null,
        })
        .eq('id', documentId);

      const pdfBuffer =
        preloadedBuffer ||
        (await downloadPdfFromStorage({
          accessToken,
          bucket: typedDoc.storage_bucket,
          path: typedDoc.storage_path,
        }));

      const result = await extractPdfPagesAndOcr(pdfBuffer, async (progress, message, phase) => {
        await db
          .from('documents')
          .update({
            extraction_status: phase,
            processing_progress: progress,
            processing_message: message,
          })
          .eq('id', documentId);
      });

      if (result.extractionMode === 'none') {
        await db
          .from('documents')
          .update({
            page_count: result.pageCount,
            pages_json: result.pages,
            failed_pages: result.failedPages,
            extraction_status: 'failed',
            processing_progress: 0,
            processing_message: 'No readable text or OCR content could be extracted.',
            error_message: 'The PDF contains no extractable text or legible scanned text.',
          })
          .eq('id', documentId);
        return;
      }

      await db
        .from('documents')
        .update({
          page_count: result.pageCount,
          pages_json: result.pages,
          failed_pages: result.failedPages,
          extraction_mode: result.extractionMode,
          ocr_pages_count: result.ocrPagesCount,
          page_coverage: result.pageCoverage,
          extraction_status: 'extracted',
          processing_progress: 100,
          processing_message: `Extracted ${result.pageCount} page(s) (${result.pageCoverage}% coverage${
            result.ocrPagesCount > 0 ? `, ${result.ocrPagesCount} via OCR` : ''
          }).`,
          error_message:
            result.failedPages.length > 0
              ? `Pages with low/unreadable content: ${result.failedPages.join(', ')}`
              : null,
        })
        .eq('id', documentId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF extraction failed';
      logger.error({ documentId, err: msg }, 'Document extraction failed');
      await db
        .from('documents')
        .update({
          extraction_status: 'failed',
          processing_progress: 0,
          processing_message: 'Extraction failed',
          error_message: msg,
        })
        .eq('id', documentId);
    } finally {
      activeExtractionJobs.delete(documentId);
    }
  })();

  activeExtractionJobs.set(documentId, job);
  return job;
}
