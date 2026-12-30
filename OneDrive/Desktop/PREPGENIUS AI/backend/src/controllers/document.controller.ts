import fs from 'node:fs/promises';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import type { StudyDocumentRow } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  inspectPdfBuffer,
  safeUnlink,
  sanitizeDisplayName,
  verifyPdfMagicBytes,
} from '../utils/pdfValidation.js';
import {
  createSignedStorageUrl,
  deleteStorageObject,
  downloadPdfFromStorage,
  enqueueDocumentExtraction,
  uploadPdfToStorage,
} from '../services/pdf/pdf.service.js';
import type { updateDocumentSchema } from '../validators/document.validators.js';

function toPublicDocumentSummary(doc: StudyDocumentRow) {
  return {
    id: doc.id,
    user_id: doc.user_id,
    title: doc.title,
    subject: doc.subject,
    original_file_name: doc.original_file_name,
    mime_type: doc.mime_type,
    file_size: doc.file_size,
    page_count: doc.page_count,
    extraction_status: doc.extraction_status,
    analysis_status: doc.analysis_status,
    processing_progress: doc.processing_progress,
    processing_message: doc.processing_message,
    extraction_mode: doc.extraction_mode,
    ocr_pages_count: doc.ocr_pages_count,
    page_coverage: Number(doc.page_coverage),
    failed_pages: doc.failed_pages || [],
    error_message: doc.error_message,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  };
}

export const uploadDocuments = asyncHandler(async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    throw new AppError('Select at least one PDF file to upload.', 400, 'NO_FILES');
  }

  let customNames: string[] = [];
  if (typeof req.body?.customNames === 'string') {
    try {
      const parsed = JSON.parse(req.body.customNames);
      if (Array.isArray(parsed)) customNames = parsed.map(String);
    } catch {
      customNames = [];
    }
  }

  const subject =
    typeof req.body?.subject === 'string' && req.body.subject.trim()
      ? req.body.subject.trim().slice(0, 100)
      : 'General';

  const db = getDbClient(req.accessToken);
  const uploadedDocs: ReturnType<typeof toPublicDocumentSummary>[] = [];
  const rejected: Array<{ fileName: string; reason: string }> = [];

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const hasMagicHeader = await verifyPdfMagicBytes(file.path);
        if (!hasMagicHeader) {
          rejected.push({ fileName: file.originalname, reason: 'Invalid PDF file signature' });
          continue;
        }

        const buffer = await fs.readFile(file.path);
        const { pageCount } = inspectPdfBuffer(buffer, file.originalname);

        const stored = await uploadPdfToStorage({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          originalFileName: file.originalname,
          buffer,
        });

        const title = customNames[i]?.trim()
          ? customNames[i].trim().slice(0, 160)
          : sanitizeDisplayName(file.originalname);

        const { data: docRow, error: insertErr } = await db
          .from('documents')
          .insert({
            user_id: req.user!.id,
            title,
            subject,
            original_file_name: file.originalname,
            storage_bucket: stored.bucket,
            storage_path: stored.path,
            mime_type: 'application/pdf',
            file_size: file.size,
            page_count: pageCount,
            extraction_status: 'uploaded',
            analysis_status: 'pending',
            processing_progress: 0,
            processing_message: 'Stored in private vault; queued for text & OCR extraction...',
          })
          .select('*')
          .single();

        if (insertErr || !docRow) {
          await deleteStorageObject({
            accessToken: req.accessToken,
            bucket: stored.bucket,
            path: stored.path,
          });
          throw new AppError(insertErr?.message || 'Database insert failed', 500, 'DB_INSERT_FAILED');
        }

        const typedDoc = docRow as StudyDocumentRow;
        uploadedDocs.push(toPublicDocumentSummary(typedDoc));
        void enqueueDocumentExtraction(typedDoc.id, req.accessToken, buffer);
      } catch (fileErr) {
        if (files.length === 1) throw fileErr;
        rejected.push({
          fileName: file.originalname,
          reason: fileErr instanceof Error ? fileErr.message : 'Invalid PDF',
        });
      }
    }
  } finally {
    await Promise.all(files.map((f) => safeUnlink(f.path)));
  }

  if (uploadedDocs.length === 0) {
    throw new AppError(
      rejected[0]?.reason || 'No valid PDF documents could be uploaded.',
      400,
      'ALL_FILES_REJECTED',
      rejected
    );
  }

  sendSuccess(
    res,
    {
      documents: uploadedDocs,
      rejected,
      ...(rejected.length > 0
        ? {
            warning: `Skipped ${rejected.length} invalid file(s): ${rejected
              .map((r) => `${r.fileName} (${r.reason})`)
              .join(', ')}`,
          }
        : {}),
    },
    `${uploadedDocs.length} PDF document(s) uploaded and queued for extraction`,
    201
  );
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const db = getDbClient(req.accessToken);

  let query = db
    .from('documents')
    .select(
      'id,user_id,title,subject,original_file_name,mime_type,file_size,page_count,extraction_status,analysis_status,processing_progress,processing_message,extraction_mode,ocr_pages_count,page_coverage,failed_pages,error_message,created_at,updated_at'
    )
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (search) {
    const clean = search.replace(/[%_,]/g, '');
    query = query.or(`title.ilike.%${clean}%,subject.ilike.%${clean}%`);
  }

  const { data, error } = await query;
  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');

  sendSuccess(
    res,
    { documents: (data || []).map((d) => toPublicDocumentSummary(d as StudyDocumentRow)) },
    'Documents fetched'
  );
});

export const getDocument = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: doc, error } = await db
    .from('documents')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!doc) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  const typed = doc as StudyDocumentRow;
  const signedUrl = await createSignedStorageUrl({
    accessToken: req.accessToken,
    bucket: typed.storage_bucket,
    path: typed.storage_path,
    expiresInSeconds: 900,
  });

  sendSuccess(
    res,
    {
      document: {
        ...toPublicDocumentSummary(typed),
        pages: (typed.pages_json || []).map((p) => ({
          pageNumber: p.pageNumber,
          charCount: p.charCount,
          usedOcr: p.usedOcr,
          ocrFailed: Boolean(p.ocrFailed),
          preview: p.text.slice(0, 220),
        })),
        signedUrl,
      },
    },
    'Document details retrieved'
  );
});

export const getDocumentPreviewUrl = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: doc, error } = await db
    .from('documents')
    .select('id,storage_bucket,storage_path,original_file_name')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!doc) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  const signedUrl = await createSignedStorageUrl({
    accessToken: req.accessToken,
    bucket: doc.storage_bucket,
    path: doc.storage_path,
    expiresInSeconds: 900,
  });

  sendSuccess(res, { signedUrl, expiresInSeconds: 900 }, 'Temporary signed preview URL generated');
});

export const streamDocumentFile = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: doc, error } = await db
    .from('documents')
    .select('id,storage_bucket,storage_path,original_file_name')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!doc) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  const buffer = await downloadPdfFromStorage({
    accessToken: req.accessToken,
    bucket: doc.storage_bucket,
    path: doc.storage_path,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${encodeURIComponent(doc.original_file_name)}"`
  );
  res.send(buffer);
});

export const updateDocument = asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body as z.infer<typeof updateDocumentSchema>;
  if (Object.keys(updates).length === 0) {
    throw new AppError('Provide title or subject to update.', 400, 'EMPTY_UPDATE');
  }

  const db = getDbClient(req.accessToken);
  const { data: updated, error } = await db
    .from('documents')
    .update(updates)
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('*')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_UPDATE_FAILED');
  if (!updated) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  sendSuccess(
    res,
    { document: toPublicDocumentSummary(updated as StudyDocumentRow) },
    'Document updated'
  );
});

export const retryDocumentExtraction = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: doc, error } = await db
    .from('documents')
    .select('id')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!doc) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  void enqueueDocumentExtraction(doc.id, req.accessToken);
  sendSuccess(res, { documentId: doc.id }, 'PDF re-extraction queued');
});

export const deleteDocument = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: doc, error } = await db
    .from('documents')
    .select('id,storage_bucket,storage_path')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!doc) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');

  await deleteStorageObject({
    accessToken: req.accessToken,
    bucket: doc.storage_bucket,
    path: doc.storage_path,
  });

  const { error: delErr } = await db
    .from('documents')
    .delete()
    .eq('id', doc.id)
    .eq('user_id', req.user!.id);

  if (delErr) throw new AppError(delErr.message, 500, 'DB_DELETE_FAILED');

  sendSuccess(res, { deletedId: doc.id }, 'Document deleted safely');
});
