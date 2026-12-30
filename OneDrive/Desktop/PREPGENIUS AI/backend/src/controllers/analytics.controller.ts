import type { Request, Response } from 'express';
import { getDbClient } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { buildUserAnalytics } from '../services/analytics.service.js';

export const getAnalyticsOverview = asyncHandler(async (req: Request, res: Response) => {
  const data = await buildUserAnalytics(req.user!.id, req.accessToken);
  sendSuccess(res, data, 'Analytics overview computed');
});

export const getPerformanceMetrics = asyncHandler(async (req: Request, res: Response) => {
  const data = await buildUserAnalytics(req.user!.id, req.accessToken);
  sendSuccess(
    res,
    {
      stats: data.stats,
      activityTimeline: data.activityTimeline,
      subjectPerformance: data.subjectPerformance,
      chapterPerformance: data.chapterPerformance,
      recentAttempts: data.recentAttempts,
    },
    'Performance analytics computed'
  );
});

export const getWeakTopics = asyncHandler(async (req: Request, res: Response) => {
  const data = await buildUserAnalytics(req.user!.id, req.accessToken);
  sendSuccess(
    res,
    {
      weakTopics: data.weakTopics,
      recommendations: data.recommendations,
    },
    'Weak topics computed'
  );
});

export const globalSearch = asyncHandler(async (req: Request, res: Response) => {
  const raw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!raw) {
    sendSuccess(res, { documents: [], topics: [], mcqSets: [], examinations: [] }, 'Empty query');
    return;
  }

  const clean = raw.replace(/[%_,]/g, '');
  const db = getDbClient(req.accessToken);

  const [docsRes, topicsRes, setsRes, examsRes] = await Promise.all([
    db
      .from('documents')
      .select('id,title,subject,page_count,analysis_status')
      .eq('user_id', req.user!.id)
      .or(`title.ilike.%${clean}%,subject.ilike.%${clean}%`)
      .limit(5),
    db
      .from('topics')
      .select('id,name,chapter_title,importance,source_document_title')
      .eq('user_id', req.user!.id)
      .or(`name.ilike.%${clean}%,chapter_title.ilike.%${clean}%`)
      .limit(5),
    db
      .from('mcq_sets')
      .select('id,title,subject,generated_count')
      .eq('user_id', req.user!.id)
      .or(`title.ilike.%${clean}%,subject.ilike.%${clean}%`)
      .limit(5),
    db
      .from('examinations')
      .select('id,title,subject,question_count,duration_minutes')
      .eq('user_id', req.user!.id)
      .or(`title.ilike.%${clean}%,subject.ilike.%${clean}%`)
      .limit(5),
  ]);

  sendSuccess(
    res,
    {
      documents: docsRes.data || [],
      topics: topicsRes.data || [],
      mcqSets: setsRes.data || [],
      examinations: examsRes.data || [],
    },
    'Search results retrieved'
  );
});
