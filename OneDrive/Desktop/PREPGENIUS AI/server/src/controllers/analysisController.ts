import type { Request, Response } from 'express';
import { z } from 'zod';
import { StudyDocument } from '../models/Document.js';
import { DocumentAnalysis } from '../models/DocumentAnalysis.js';
import { Chapter } from '../models/Chapter.js';
import { Topic } from '../models/Topic.js';
import { enqueueAnalysisJob } from '../services/analysisQueue.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const startAnalysisSchema = z.object({
  documentIds: z.array(z.string().min(1)).min(1, 'Select at least one PDF document'),
  title: z.string().trim().max(160).optional(),
});

export const startAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, title } = req.body as z.infer<typeof startAnalysisSchema>;

  const docs = await StudyDocument.find({
    _id: { $in: documentIds },
    userId: req.user!._id,
  });

  if (docs.length === 0) {
    throw new AppError('No matching uploaded documents found.', 404, 'DOCUMENTS_NOT_FOUND');
  }

  const analysisType = docs.length > 1 ? 'combined' : 'single';
  const resolvedTitle =
    title?.trim() ||
    (docs.length === 1
      ? `${docs[0].title} — Full Analysis`
      : `Combined Study Session (${docs.length} PDFs)`);

  const analysis = await DocumentAnalysis.create({
    userId: req.user!._id,
    analysisType,
    title: resolvedTitle,
    documentIds: docs.map((d) => d._id),
    status: 'queued',
    progress: 2,
    currentPhase: 'Queued for Gemini document analysis...',
    totalPages: docs.reduce((sum, d) => sum + (d.pageCount || 0), 0),
  });

  await StudyDocument.updateMany(
    { _id: { $in: docs.map((d) => d._id) } },
    { analysisStatus: 'queued' }
  );

  enqueueAnalysisJob(analysis._id.toString());

  res.status(202).json({
    success: true,
    analysis,
  });
});

export const listAnalyses = asyncHandler(async (req: Request, res: Response) => {
  const analyses = await DocumentAnalysis.find({ userId: req.user!._id })
    .populate('documentIds', 'title subject pageCount extractionMode')
    .sort({ createdAt: -1 });

  res.json({ success: true, analyses });
});

export const getAnalysisDetail = asyncHandler(async (req: Request, res: Response) => {
  const analysis = await DocumentAnalysis.findOne({
    _id: req.params.id,
    userId: req.user!._id,
  }).populate('documentIds', 'title subject pageCount extractionMode ocrPagesCount pageCoverage');

  if (!analysis) {
    throw new AppError('Analysis session not found.', 404, 'NOT_FOUND');
  }

  const [chapters, topics] = await Promise.all([
    Chapter.find({ userId: req.user!._id, analysisId: analysis._id }).sort({
      sourceDocumentTitle: 1,
      chapterNumber: 1,
      startPage: 1,
    }),
    Topic.find({ userId: req.user!._id, analysisId: analysis._id }).sort({
      importanceScore: -1,
    }),
  ]);

  res.json({
    success: true,
    analysis,
    chapters,
    topics,
  });
});

export const listChaptersAndTopics = asyncHandler(async (req: Request, res: Response) => {
  const documentIdsParam = typeof req.query.documentIds === 'string' ? req.query.documentIds : '';
  const filter: Record<string, unknown> = { userId: req.user!._id };

  if (documentIdsParam) {
    const ids = documentIdsParam.split(',').filter(Boolean);
    if (ids.length > 0) filter.documentId = { $in: ids };
  }

  const [chapters, topics] = await Promise.all([
    Chapter.find(filter).sort({ sourceDocumentTitle: 1, chapterNumber: 1 }),
    Topic.find(filter).sort({ importanceScore: -1 }),
  ]);

  res.json({ success: true, chapters, topics });
});

export const deleteAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const analysis = await DocumentAnalysis.findOne({
    _id: req.params.id,
    userId: req.user!._id,
  });
  if (!analysis) throw new AppError('Analysis session not found.', 404, 'NOT_FOUND');

  await Promise.all([
    Chapter.deleteMany({ analysisId: analysis._id, userId: req.user!._id }),
    Topic.deleteMany({ analysisId: analysis._id, userId: req.user!._id }),
    DocumentAnalysis.deleteOne({ _id: analysis._id }),
  ]);

  res.json({ success: true, message: 'Analysis session deleted.' });
});
