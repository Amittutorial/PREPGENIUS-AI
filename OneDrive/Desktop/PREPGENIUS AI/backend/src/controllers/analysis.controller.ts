import type { Request, Response } from 'express';
import type { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { enqueueAnalysisJob } from '../services/gemini/analysis.service.js';
import type { startAnalysisSchema } from '../validators/analysis.validators.js';

async function launchAnalysisForDocs(
  req: Request,
  documentIds: string[],
  customTitle?: string
) {
  const db = getDbClient(req.accessToken);

  const { data: docs, error: docErr } = await db
    .from('documents')
    .select('id,title,page_count,extraction_status')
    .in('id', documentIds)
    .eq('user_id', req.user!.id);

  if (docErr) throw new AppError(docErr.message, 500, 'DB_QUERY_FAILED');
  if (!docs || docs.length !== documentIds.length) {
    throw new AppError('One or more selected documents were not found.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const analysisType = docs.length > 1 ? 'combined' : 'single';
  const title =
    customTitle?.trim() ||
    (docs.length === 1
      ? `${docs[0].title} — AI Analysis`
      : `Combined Analysis (${docs.length} PDFs)`);

  const totalPages = docs.reduce((sum, d) => sum + (d.page_count || 0), 0);

  const { data: analysis, error: insertErr } = await db
    .from('document_analysis')
    .insert({
      user_id: req.user!.id,
      document_id: docs[0].id,
      analysis_type: analysisType,
      title,
      status: 'queued',
      progress: 2,
      current_phase: 'Queued for Gemini document analysis...',
      total_pages: totalPages,
    })
    .select('*')
    .single();

  if (insertErr || !analysis) {
    throw new AppError(insertErr?.message || 'Failed to create analysis session.', 500, 'DB_INSERT_FAILED');
  }

  await db.from('document_analysis_documents').insert(
    docs.map((d) => ({
      analysis_id: analysis.id,
      document_id: d.id,
      user_id: req.user!.id,
    }))
  );

  await db
    .from('documents')
    .update({ analysis_status: 'queued' })
    .in('id', documentIds)
    .eq('user_id', req.user!.id);

  enqueueAnalysisJob(analysis.id, documentIds, req.user!.id, req.accessToken);
  return analysis;
}

export const startMultiAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, title } = req.body as z.infer<typeof startAnalysisSchema>;
  const analysis = await launchAnalysisForDocs(req, documentIds, title);
  sendSuccess(res, { analysis }, 'Document analysis queued', 202);
});

export const startSingleDocumentAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const docId = String(req.params.documentId);
  const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
  const analysis = await launchAnalysisForDocs(req, [docId], title);
  sendSuccess(res, { analysis }, 'Document analysis queued', 202);
});

export const listAnalyses = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: analyses, error } = await db
    .from('document_analysis')
    .select('*, document_analysis_documents(document_id)')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  sendSuccess(res, { analyses: analyses || [] }, 'Analyses listed');
});

export const getAnalysisByIdOrDocument = asyncHandler(async (req: Request, res: Response) => {
  const targetId = String(req.params.documentId);
  const db = getDbClient(req.accessToken);

  // Allow querying by either analysis.id OR document_id
  let { data: analysis, error } = await db
    .from('document_analysis')
    .select('*, document_analysis_documents(document_id)')
    .eq('user_id', req.user!.id)
    .eq('id', targetId)
    .maybeSingle();

  if (!analysis && !error) {
    const byDoc = await db
      .from('document_analysis')
      .select('*, document_analysis_documents(document_id)')
      .eq('user_id', req.user!.id)
      .eq('document_id', targetId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    analysis = byDoc.data;
    error = byDoc.error;
  }

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  if (!analysis) throw new AppError('Document analysis not found.', 404, 'ANALYSIS_NOT_FOUND');

  const [{ data: chapters }, { data: topics }] = await Promise.all([
    db
      .from('chapters')
      .select('*')
      .eq('analysis_id', analysis.id)
      .eq('user_id', req.user!.id)
      .order('chapter_number', { ascending: true }),
    db
      .from('topics')
      .select('*')
      .eq('analysis_id', analysis.id)
      .eq('user_id', req.user!.id)
      .order('importance_score', { ascending: false }),
  ]);

  sendSuccess(
    res,
    {
      analysis,
      chapters: chapters || [],
      topics: topics || [],
    },
    'Analysis retrieved'
  );
});

export const getAnalysisStatus = asyncHandler(async (req: Request, res: Response) => {
  const targetId = String(req.params.documentId);
  const db = getDbClient(req.accessToken);

  let { data: analysis } = await db
    .from('document_analysis')
    .select(
      'id,document_id,status,progress,current_phase,chunks_total,chunks_completed,pages_processed,total_pages,failed_pages,page_coverage,error_message,updated_at'
    )
    .eq('user_id', req.user!.id)
    .eq('id', targetId)
    .maybeSingle();

  if (!analysis) {
    const byDoc = await db
      .from('document_analysis')
      .select(
        'id,document_id,status,progress,current_phase,chunks_total,chunks_completed,pages_processed,total_pages,failed_pages,page_coverage,error_message,updated_at'
      )
      .eq('user_id', req.user!.id)
      .eq('document_id', targetId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    analysis = byDoc.data;
  }

  if (!analysis) throw new AppError('Analysis not found.', 404, 'ANALYSIS_NOT_FOUND');
  sendSuccess(res, { status: analysis }, 'Analysis status fetched');
});

export const getChaptersAndTopics = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const docParam = typeof req.query.documentIds === 'string' ? req.query.documentIds : '';
  const docIds = docParam.split(',').filter(Boolean);

  let chQ = db
    .from('chapters')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('chapter_number', { ascending: true });
  let tpQ = db
    .from('topics')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('importance_score', { ascending: false });

  if (docIds.length > 0) {
    chQ = chQ.in('document_id', docIds);
    tpQ = tpQ.in('document_id', docIds);
  }

  const [{ data: chapters }, { data: topics }] = await Promise.all([chQ, tpQ]);
  sendSuccess(res, { chapters: chapters || [], topics: topics || [] }, 'Chapters and topics retrieved');
});

export const deleteAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const db = getDbClient(req.accessToken);
  const { data: deleted, error } = await db
    .from('document_analysis')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user!.id)
    .select('id')
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DB_DELETE_FAILED');
  if (!deleted) throw new AppError('Analysis session not found.', 404, 'ANALYSIS_NOT_FOUND');

  sendSuccess(res, { deletedId: deleted.id }, 'Analysis session deleted');
});
