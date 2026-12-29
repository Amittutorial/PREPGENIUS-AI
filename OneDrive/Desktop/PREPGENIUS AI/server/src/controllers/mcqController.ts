import type { Request, Response } from 'express';
import { z } from 'zod';
import { StudyDocument } from '../models/Document.js';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { SavedQuestion } from '../models/SavedQuestion.js';
import { enqueueMcqGeneration, regenerateSingleQuestion } from '../services/mcqService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generateMcqSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  subject: z.string().trim().max(100).optional(),
  documentIds: z.array(z.string().min(1)).min(1, 'Select at least one PDF document'),
  chapterIds: z.array(z.string()).optional().default([]),
  topicNames: z.array(z.string()).optional().default([]),
  customTopics: z.array(z.string()).optional().default([]),
  coverageMode: z
    .enum(['complete', 'chapters', 'important_topics', 'selected_pdfs', 'custom_topics'])
    .default('complete'),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  questionTypes: z
    .array(z.enum(['conceptual', 'definition', 'formula', 'application', 'numerical']))
    .min(1)
    .default(['conceptual', 'application']),
  requestedCount: z.coerce.number().int().min(1).max(100).default(10),
});

export const updateQuestionSchema = z.object({
  question: z.string().trim().min(8),
  options: z.array(z.string().trim().min(1)).length(4),
  correctAnswerIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(5),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  chapter: z.string().trim().min(1),
  topic: z.string().trim().min(1).optional(),
  pageReference: z.number().int().min(1).nullable().optional(),
});

export const generateMcqs = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof generateMcqSchema>;

  const docs = await StudyDocument.find({
    _id: { $in: input.documentIds },
    userId: req.user!._id,
  });
  if (docs.length === 0) {
    throw new AppError('No valid uploaded documents selected.', 404, 'DOCUMENTS_NOT_FOUND');
  }

  const unextracted = docs.filter((d) => d.extractionStatus !== 'extracted');
  if (unextracted.length > 0) {
    throw new AppError(
      `Document(s) still extracting or failed: ${unextracted.map((d) => d.title).join(', ')}`,
      400,
      'DOCUMENTS_NOT_READY'
    );
  }

  const title =
    input.title?.trim() ||
    `${docs[0].title}${docs.length > 1 ? ` + ${docs.length - 1} more` : ''} (${input.requestedCount} MCQs)`;

  const mcqSet = await MCQSet.create({
    userId: req.user!._id,
    title,
    subject: input.subject?.trim() || docs[0].subject || 'General',
    documentIds: docs.map((d) => d._id),
    chapterIds: input.chapterIds,
    topicNames: input.topicNames,
    customTopics: input.customTopics,
    coverageMode: input.coverageMode,
    difficulty: input.difficulty,
    questionTypes: input.questionTypes,
    requestedCount: input.requestedCount,
    status: 'generating',
    progress: 2,
  });

  enqueueMcqGeneration(mcqSet._id.toString());

  res.status(202).json({
    success: true,
    mcqSet,
  });
});

export const listMcqSets = asyncHandler(async (req: Request, res: Response) => {
  const mcqSets = await MCQSet.find({ userId: req.user!._id })
    .populate('documentIds', 'title subject')
    .sort({ createdAt: -1 });

  res.json({ success: true, mcqSets });
});

export const getMcqSetDetail = asyncHandler(async (req: Request, res: Response) => {
  const mcqSet = await MCQSet.findOne({ _id: req.params.id, userId: req.user!._id }).populate(
    'documentIds',
    'title subject pageCount'
  );
  if (!mcqSet) throw new AppError('MCQ set not found.', 404, 'NOT_FOUND');

  const [questions, saved] = await Promise.all([
    Question.find({ mcqSetId: mcqSet._id, userId: req.user!._id }).sort({ createdAt: 1 }),
    SavedQuestion.find({ userId: req.user!._id }).select('questionId'),
  ]);

  const savedSet = new Set(saved.map((s) => s.questionId.toString()));
  const enrichedQuestions = questions.map((q) => ({
    ...q.toObject(),
    isSaved: savedSet.has(q._id.toString()),
  }));

  res.json({
    success: true,
    mcqSet,
    questions: enrichedQuestions,
  });
});

export const updateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as z.infer<typeof updateQuestionSchema>;
  const uniqueOpts = new Set(input.options.map((o) => o.toLowerCase()));
  if (uniqueOpts.size !== 4) {
    throw new AppError('All 4 options must be distinct.', 400, 'DUPLICATE_OPTIONS');
  }

  const question = await Question.findOne({ _id: req.params.questionId, userId: req.user!._id });
  if (!question) throw new AppError('Question not found.', 404, 'NOT_FOUND');

  question.question = input.question;
  question.options = input.options as [string, string, string, string];
  question.correctAnswerIndex = input.correctAnswerIndex;
  question.correctAnswer = input.options[input.correctAnswerIndex];
  question.explanation = input.explanation;
  question.difficulty = input.difficulty;
  question.chapter = input.chapter;
  if (input.topic !== undefined) question.topic = input.topic;
  if (input.pageReference !== undefined) question.pageReference = input.pageReference;
  question.isEdited = true;

  await question.save();
  res.json({ success: true, question });
});

export const regenerateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const updated = await regenerateSingleQuestion(req.user!._id.toString(), String(req.params.questionId));
  res.json({ success: true, question: updated });
});

export const deleteQuestion = asyncHandler(async (req: Request, res: Response) => {
  const question = await Question.findOne({ _id: req.params.questionId, userId: req.user!._id });
  if (!question) throw new AppError('Question not found.', 404, 'NOT_FOUND');

  await Promise.all([
    Question.deleteOne({ _id: question._id }),
    SavedQuestion.deleteMany({ questionId: question._id, userId: req.user!._id }),
  ]);

  const remaining = await Question.countDocuments({ mcqSetId: question.mcqSetId });
  await MCQSet.findByIdAndUpdate(question.mcqSetId, { generatedCount: remaining });

  res.json({ success: true, message: 'Question removed.' });
});

export const deleteMcqSet = asyncHandler(async (req: Request, res: Response) => {
  const mcqSet = await MCQSet.findOne({ _id: req.params.id, userId: req.user!._id });
  if (!mcqSet) throw new AppError('MCQ set not found.', 404, 'NOT_FOUND');

  const questionIds = await Question.find({ mcqSetId: mcqSet._id }).distinct('_id');
  await Promise.all([
    Question.deleteMany({ mcqSetId: mcqSet._id }),
    SavedQuestion.deleteMany({ questionId: { $in: questionIds }, userId: req.user!._id }),
    MCQSet.deleteOne({ _id: mcqSet._id }),
  ]);

  res.json({ success: true, message: 'MCQ set deleted.' });
});
