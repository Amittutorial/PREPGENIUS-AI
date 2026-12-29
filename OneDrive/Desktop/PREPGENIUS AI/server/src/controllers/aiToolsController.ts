import type { Request, Response } from 'express';
import { z } from 'zod';
import { StudyToolOutput } from '../models/StudyToolOutput.js';
import {
  detectDuplicateMcqs,
  generateChapterSummariesTool,
  generateFlashcardsTool,
  generateImportantQuestionsTool,
  generateStudyNotes,
  runPyqAnalysisTool,
  runSmartRevisionTool,
  runStudyAssistantChat,
  runWeakTopicDiagnostic,
} from '../services/aiToolsService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const studyNotesSchema = z.object({
  documentIds: z.array(z.string().min(1)).min(1),
  focusTopic: z.string().trim().max(120).optional(),
});

export const docsOnlySchema = z.object({
  documentIds: z.array(z.string().min(1)).min(1),
  count: z.coerce.number().int().min(5).max(30).optional(),
});

export const pyqSchema = z.object({
  pyqDocumentId: z.string().min(1),
  studyDocumentIds: z.array(z.string().min(1)).default([]),
});

export const assistantSchema = z.object({
  documentIds: z.array(z.string().min(1)).min(1),
  question: z.string().trim().min(2).max(2000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string() }))
    .optional()
    .default([]),
});

export const duplicateScanSchema = z.object({
  mcqSetId: z.string().optional(),
});

export const listToolOutputs = asyncHandler(async (req: Request, res: Response) => {
  const toolType = typeof req.query.toolType === 'string' ? req.query.toolType : undefined;
  const filter: Record<string, unknown> = { userId: req.user!._id };
  if (toolType) filter.toolType = toolType;

  const outputs = await StudyToolOutput.find(filter).sort({ createdAt: -1 }).limit(25);
  res.json({ success: true, outputs });
});

export const deleteToolOutput = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await StudyToolOutput.findOneAndDelete({
    _id: req.params.id,
    userId: req.user!._id,
  });
  if (!deleted) throw new AppError('Saved tool output not found.', 404, 'NOT_FOUND');
  res.json({ success: true });
});

export const createStudyNotes = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, focusTopic } = req.body as z.infer<typeof studyNotesSchema>;
  const output = await generateStudyNotes(req.user!._id.toString(), documentIds, focusTopic);
  res.status(201).json({ success: true, output });
});

export const createChapterSummaries = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsOnlySchema>;
  const output = await generateChapterSummariesTool(req.user!._id.toString(), documentIds);
  res.status(201).json({ success: true, output });
});

export const createFlashcards = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, count } = req.body as z.infer<typeof docsOnlySchema>;
  const output = await generateFlashcardsTool(req.user!._id.toString(), documentIds, count);
  res.status(201).json({ success: true, output });
});

export const createImportantQuestions = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsOnlySchema>;
  const output = await generateImportantQuestionsTool(req.user!._id.toString(), documentIds);
  res.status(201).json({ success: true, output });
});

export const createPyqAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const { pyqDocumentId, studyDocumentIds } = req.body as z.infer<typeof pyqSchema>;
  const output = await runPyqAnalysisTool(
    req.user!._id.toString(),
    pyqDocumentId,
    studyDocumentIds
  );
  res.status(201).json({ success: true, output });
});

export const createSmartRevision = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsOnlySchema>;
  const output = await runSmartRevisionTool(req.user!._id.toString(), documentIds);
  res.status(201).json({ success: true, output });
});

export const askStudyAssistant = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, question, history } = req.body as z.infer<typeof assistantSchema>;
  const result = await runStudyAssistantChat(
    req.user!._id.toString(),
    documentIds,
    question,
    history
  );
  res.json({ success: true, ...result });
});

export const getWeakTopicsDiagnostic = asyncHandler(async (req: Request, res: Response) => {
  const result = await runWeakTopicDiagnostic(req.user!._id.toString());
  res.json({ success: true, ...result });
});

export const scanDuplicateMcqs = asyncHandler(async (req: Request, res: Response) => {
  const { mcqSetId } = req.body as z.infer<typeof duplicateScanSchema>;
  const result = await detectDuplicateMcqs(req.user!._id.toString(), mcqSetId);
  res.json({ success: true, ...result });
});
