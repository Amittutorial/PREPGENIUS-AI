import type { Request, Response } from 'express';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listResults = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data, error } = await db
    .from('exam_attempts')
    .select(
      'id,mode,mcq_set_id,examination_id,title,subject,total_questions,answered_count,correct_count,incorrect_count,unanswered_count,raw_score,net_score,max_score,percentage,passed,negative_marking,passing_percentage,time_taken_seconds,status,started_at,completed_at'
    )
    .eq('user_id', req.user!.id)
    .in('status', ['completed', 'expired'])
    .order('completed_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { results: data || [] }, 'Results retrieved');
});

export const getResultById = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data, error } = await db
    .from('exam_attempts')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .in('status', ['completed', 'expired'])
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!data) throw new AppError('Result not found.', 404, 'RESULT_NOT_FOUND');

  sendSuccess(res, { result: data }, 'Result detail retrieved');
});
