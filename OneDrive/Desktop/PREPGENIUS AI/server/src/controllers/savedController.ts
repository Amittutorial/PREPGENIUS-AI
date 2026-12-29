import type { Request, Response } from 'express';
import { z } from 'zod';
import { Question } from '../models/Question.js';
import { SavedQuestion } from '../models/SavedQuestion.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const toggleSavedSchema = z.object({
  questionId: z.string().min(1),
  notes: z.string().max(500).optional(),
  tags: z.array(z.string().max(40)).optional(),
});

export const updateSavedSchema = z.object({
  notes: z.string().max(500).optional(),
  tags: z.array(z.string().max(40)).optional(),
});

export const listSavedQuestions = asyncHandler(async (req: Request, res: Response) => {
  const saved = await SavedQuestion.find({ userId: req.user!._id })
    .populate('questionId')
    .sort({ createdAt: -1 });

  const valid = saved.filter((s) => Boolean(s.questionId));
  res.json({ success: true, savedQuestions: valid });
});

export const toggleSavedQuestion = asyncHandler(async (req: Request, res: Response) => {
  const { questionId, notes, tags } = req.body as z.infer<typeof toggleSavedSchema>;

  const question = await Question.findOne({ _id: questionId, userId: req.user!._id });
  if (!question) throw new AppError('Question not found.', 404, 'NOT_FOUND');

  const existing = await SavedQuestion.findOne({ userId: req.user!._id, questionId });
  if (existing) {
    await SavedQuestion.deleteOne({ _id: existing._id });
    res.json({ success: true, saved: false });
    return;
  }

  const created = await SavedQuestion.create({
    userId: req.user!._id,
    questionId,
    notes: notes || '',
    tags: tags || [],
  });

  res.status(201).json({ success: true, saved: true, record: created });
});

export const updateSavedQuestion = asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body as z.infer<typeof updateSavedSchema>;
  const record = await SavedQuestion.findOneAndUpdate(
    { _id: req.params.id, userId: req.user!._id },
    updates,
    { new: true }
  ).populate('questionId');

  if (!record) throw new AppError('Saved question not found.', 404, 'NOT_FOUND');
  res.json({ success: true, record });
});

export const removeSavedQuestion = asyncHandler(async (req: Request, res: Response) => {
  const record = await SavedQuestion.findOneAndDelete({
    _id: req.params.id,
    userId: req.user!._id,
  });
  if (!record) throw new AppError('Saved question not found.', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Removed from saved questions.' });
});
