import fs from 'fs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { StudyDocument } from '../models/Document.js';
import { DocumentAnalysis } from '../models/DocumentAnalysis.js';
import { Chapter } from '../models/Chapter.js';
import { Topic } from '../models/Topic.js';
import { enqueueDocumentExtraction } from '../services/analysisQueue.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { safeUnlink, sanitizeDisplayName, verifyPdfMagicBytes } from '../utils/pdfMagic.js';

export const renameDocumentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subject: z.string().trim().min(1).max(100).optional(),
});

export const uploadDocuments = asyncHandler(async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    throw new AppError('Please select at least one PDF file to upload.', 400, 'NO_FILES');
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
  const subject = typeof req.body?.subject === 'string' && req.body.subject.trim()
    ? req.body.subject.trim().slice(0, 100)
    : 'General';

  // Verify PDF magic header for every uploaded file
  const validFiles: Express.Multer.File[] = [];
  const rejectedNames: string[] = [];

  for (const file of files) {
    const isPdf = await verifyPdfMagicBytes(file.path);
    if (!isPdf) {
      await safeUnlink(file.path);
      rejectedNames.push(file.originalname);
    } else {
      validFiles.push(file);
    }
  }

  if (validFiles.length === 0) {
    throw new AppError(
      `Invalid PDF file(s): ${rejectedNames.join(', ')}. Only valid PDF documents are accepted.`,
      400,
      'INVALID_PDF_CONTENT'
    );
  }

  const createdDocs = [];
  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];
    const title = customNames[i]?.trim()
      ? customNames[i].trim().slice(0, 160)
      : sanitizeDisplayName(file.originalname);

    const doc = await StudyDocument.create({
      userId: req.user!._id,
      title,
      subject,
      originalFileName: file.originalname,
      storedFileName: file.filename,
      filePath: file.path,
      mimeType: 'application/pdf',
      fileSize: file.size,
      extractionStatus: 'uploaded',
      analysisStatus: 'pending',
      processingProgress: 0,
      processingMessage: 'Queued for PDF text & OCR extraction...',
    });

    createdDocs.push(doc);
    void enqueueDocumentExtraction(doc._id.toString());
  }

  res.status(201).json({
    success: true,
    documents: createdDocs,
    ...(rejectedNames.length > 0
      ? { warning: `Skipped invalid file(s): ${rejectedNames.join(', ')}` }
      : {}),
  });
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter: Record<string, unknown> = { userId: req.user!._id };

  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { subject: { $regex: search, $options: 'i' } },
      { originalFileName: { $regex: search, $options: 'i' } },
    ];
  }

  const documents = await StudyDocument.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, documents });
});

export const getDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await StudyDocument.findOne({ _id: req.params.id, userId: req.user!._id }).select('+pages');
  if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');

  res.json({
    success: true,
    document: {
      ...doc.toObject(),
      pages: doc.pages.map((p) => ({
        pageNumber: p.pageNumber,
        charCount: p.charCount,
        usedOcr: p.usedOcr,
        preview: p.text.slice(0, 220),
      })),
    },
  });
});

export const streamDocumentFile = asyncHandler(async (req: Request, res: Response) => {
  const doc = await StudyDocument.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');

  if (!fs.existsSync(doc.filePath)) {
    throw new AppError('PDF file is missing from storage.', 404, 'FILE_MISSING');
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${encodeURIComponent(doc.originalFileName)}"`
  );
  fs.createReadStream(doc.filePath).pipe(res);
});

export const renameDocument = asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body as z.infer<typeof renameDocumentSchema>;
  const doc = await StudyDocument.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!._id },
    updates,
    { new: true }
  );
  if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');
  res.json({ success: true, document: doc });
});

export const retryExtraction = asyncHandler(async (req: Request, res: Response) => {
  const doc = await StudyDocument.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');
  if (!fs.existsSync(doc.filePath)) {
    throw new AppError('Source PDF file is unavailable for re-extraction.', 404, 'FILE_MISSING');
  }
  void enqueueDocumentExtraction(doc._id.toString());
  res.json({ success: true, message: 'Re-extraction started.', document: doc });
});

export const deleteDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await StudyDocument.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');

  await safeUnlink(doc.filePath);

  await Promise.all([
    Chapter.deleteMany({ userId: req.user!._id, documentId: doc._id }),
    Topic.deleteMany({ userId: req.user!._id, documentId: doc._id }),
    DocumentAnalysis.deleteMany({ userId: req.user!._id, documentIds: [doc._id] }),
    StudyDocument.deleteOne({ _id: doc._id }),
  ]);

  res.json({ success: true, message: 'Document and related analysis deleted safely.' });
});
