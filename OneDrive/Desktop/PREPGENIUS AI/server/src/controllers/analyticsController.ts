import type { Request, Response } from 'express';
import { getUserAnalyticsOverview } from '../services/analyticsService.js';
import { StudyDocument } from '../models/Document.js';
import { MCQSet } from '../models/MCQSet.js';
import { Examination } from '../models/Examination.js';
import { Topic } from '../models/Topic.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await getUserAnalyticsOverview(req.user!._id.toString());
  res.json({ success: true, ...data });
});

export const globalSearch = asyncHandler(async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.json({ success: true, documents: [], topics: [], mcqSets: [], examinations: [] });
    return;
  }

  const regex = { $regex: q, $options: 'i' };
  const uid = req.user!._id;

  const [documents, topics, mcqSets, examinations] = await Promise.all([
    StudyDocument.find({ userId: uid, $or: [{ title: regex }, { subject: regex }] })
      .select('title subject pageCount analysisStatus')
      .limit(5),
    Topic.find({ userId: uid, $or: [{ name: regex }, { chapterTitle: regex }] })
      .select('name chapterTitle importance sourceDocumentTitle')
      .limit(5),
    MCQSet.find({ userId: uid, $or: [{ title: regex }, { subject: regex }] })
      .select('title subject generatedCount')
      .limit(5),
    Examination.find({ userId: uid, $or: [{ title: regex }, { subject: regex }] })
      .select('title subject questionCount durationMinutes')
      .limit(5),
  ]);

  res.json({ success: true, documents, topics, mcqSets, examinations });
});
