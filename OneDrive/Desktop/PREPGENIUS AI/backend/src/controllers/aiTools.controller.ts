import { Type, type Schema } from '@google/genai';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDbClient } from '../config/supabase.js';
import type { StudyDocumentRow } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { generateStructuredJson, generateTextContent } from '../services/gemini/gemini.service.js';
import { SYSTEM_PROMPTS } from '../services/gemini/prompts.js';
import { computeSimilarity } from '../services/mcq/mcq.service.js';
import { buildUserAnalytics } from '../services/analytics.service.js';

export const docsToolSchema = z.object({
  documentIds: z.array(z.string().uuid()).min(1),
  focusTopic: z.string().trim().max(120).optional(),
  count: z.coerce.number().int().min(5).max(30).optional(),
});

export const pyqToolSchema = z.object({
  pyqDocumentId: z.string().uuid(),
  studyDocumentIds: z.array(z.string().uuid()).default([]),
});

export const assistantChatSchema = z.object({
  documentIds: z.array(z.string().uuid()).min(1),
  question: z.string().trim().min(2).max(2000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string() }))
    .optional()
    .default([]),
});

export const duplicateScanSchema = z.object({
  mcqSetId: z.string().uuid().optional(),
});

async function loadDocsContext(
  userId: string,
  accessToken: string | undefined,
  documentIds: string[],
  maxChars = 28000
) {
  const db = getDbClient(accessToken);
  const { data: docsRaw, error } = await db
    .from('documents')
    .select('*')
    .in('id', documentIds)
    .eq('user_id', userId);

  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');
  const docs = (docsRaw || []) as StudyDocumentRow[];
  if (docs.length === 0) throw new AppError('Select at least one extracted PDF.', 400, 'NO_DOCUMENTS');

  let contextText = '';
  for (const doc of docs) {
    const pages = doc.pages_json || [];
    if (pages.length === 0) continue;
    contextText += `\n=== DOCUMENT: ${doc.title} (${doc.page_count} pages) ===\n`;
    const budget = Math.floor(maxChars / docs.length);
    let len = 0;
    for (const p of pages) {
      if (!p.text?.trim()) continue;
      const line = `[PAGE ${p.pageNumber}] ${p.text.trim()}\n`;
      if (len + line.length > budget) break;
      contextText += line;
      len += line.length;
    }
  }

  if (!contextText.trim()) {
    throw new AppError('Selected PDFs have no extracted text yet.', 400, 'NOT_EXTRACTED');
  }

  return { docs, contextText };
}

export const generateStudyNotes = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, focusTopic } = req.body as z.infer<typeof docsToolSchema>;
  const { contextText } = await loadDocsContext(req.user!.id, req.accessToken, documentIds);

  const zodOut = z.object({
    title: z.string(),
    overview: z.string(),
    sections: z.array(
      z.object({
        heading: z.string(),
        keyPoints: z.array(z.string()),
        definitions: z.array(z.string()).default([]),
        formulasOrRules: z.array(z.string()).default([]),
        pageReference: z.string().default(''),
      })
    ),
    examTips: z.array(z.string()),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      overview: { type: Type.STRING },
      sections: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            heading: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            definitions: { type: Type.ARRAY, items: { type: Type.STRING } },
            formulasOrRules: { type: Type.ARRAY, items: { type: Type.STRING } },
            pageReference: { type: Type.STRING },
          },
          required: ['heading', 'keyPoints'],
        },
      },
      examTips: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['title', 'overview', 'sections', 'examTips'],
  };

  const payload = await generateStructuredJson({
    prompt: `Build structured exam study notes strictly from these PDF excerpts.${
      focusTopic ? ` Focus especially on: ${focusTopic}.` : ''
    }\n\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(res, { output: { toolType: 'study_notes', title: payload.title, payload } }, 'Study notes generated', 201);
});

export const generateFlashcards = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, count } = req.body as z.infer<typeof docsToolSchema>;
  const { contextText } = await loadDocsContext(req.user!.id, req.accessToken, documentIds);

  const zodOut = z.object({
    flashcards: z.array(
      z.object({
        front: z.string(),
        back: z.string(),
        topic: z.string(),
        pageReference: z.string().default(''),
      })
    ),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      flashcards: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING },
            back: { type: Type.STRING },
            topic: { type: Type.STRING },
            pageReference: { type: Type.STRING },
          },
          required: ['front', 'back', 'topic'],
        },
      },
    },
    required: ['flashcards'],
  };

  const payload = await generateStructuredJson({
    prompt: `Generate ${count ?? 12} active-recall flashcards strictly from:\n\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(
    res,
    { output: { toolType: 'flashcards', title: `Flashcards (${payload.flashcards.length})`, payload } },
    'Flashcards generated',
    201
  );
});

export const generateChapterSummaries = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsToolSchema>;
  const db = getDbClient(req.accessToken);
  const { data: chapters } = await db
    .from('chapters')
    .select('*')
    .in('document_id', documentIds)
    .eq('user_id', req.user!.id)
    .order('chapter_number', { ascending: true });

  if (chapters && chapters.length > 0) {
    sendSuccess(
      res,
      {
        output: {
          toolType: 'chapter_summaries',
          title: `Chapter Summaries (${chapters.length} chapters)`,
          payload: {
            chapters: chapters.map((c) => ({
              chapterNumber: c.chapter_number,
              title: c.title,
              summary: c.summary,
              pageRange: `pp. ${c.start_page}–${c.end_page}`,
              keyPoints: c.key_points || [],
            })),
          },
        },
      },
      'Chapter summaries loaded'
    );
    return;
  }

  const { contextText } = await loadDocsContext(req.user!.id, req.accessToken, documentIds);
  const zodOut = z.object({
    chapters: z.array(
      z.object({
        chapterNumber: z.number().int(),
        title: z.string(),
        summary: z.string(),
        pageRange: z.string(),
        keyPoints: z.array(z.string()),
      })
    ),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      chapters: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            chapterNumber: { type: Type.INTEGER },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            pageRange: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['chapterNumber', 'title', 'summary', 'pageRange', 'keyPoints'],
        },
      },
    },
    required: ['chapters'],
  };

  const payload = await generateStructuredJson({
    prompt: `Extract chapter-by-chapter summaries with page ranges from:\n\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(
    res,
    { output: { toolType: 'chapter_summaries', title: 'Chapter Summaries', payload } },
    'Chapter summaries generated',
    201
  );
});

export const generateImportantQuestions = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsToolSchema>;
  const { contextText } = await loadDocsContext(req.user!.id, req.accessToken, documentIds);

  const zodOut = z.object({
    questions: z.array(
      z.object({
        question: z.string(),
        weightage: z.enum(['high', 'medium']),
        questionFormat: z.string(),
        modelAnswerOutline: z.string(),
        sourceReference: z.string(),
      })
    ),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            weightage: { type: Type.STRING },
            questionFormat: { type: Type.STRING },
            modelAnswerOutline: { type: Type.STRING },
            sourceReference: { type: Type.STRING },
          },
          required: ['question', 'weightage', 'questionFormat', 'modelAnswerOutline', 'sourceReference'],
        },
      },
    },
    required: ['questions'],
  };

  const payload = await generateStructuredJson({
    prompt: `Identify the 12 highest-yield exam questions strictly grounded in:\n\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(
    res,
    { output: { toolType: 'important_questions', title: 'Important Exam Questions', payload } },
    'Important questions extracted',
    201
  );
});

export const runPyqAnalysis = asyncHandler(async (req: Request, res: Response) => {
  const { pyqDocumentId, studyDocumentIds } = req.body as z.infer<typeof pyqToolSchema>;
  const allIds = Array.from(new Set([pyqDocumentId, ...studyDocumentIds]));
  const { docs, contextText } = await loadDocsContext(req.user!.id, req.accessToken, allIds, 30000);
  const pyqDoc = docs.find((d) => d.id === pyqDocumentId);

  const zodOut = z.object({
    paperTitle: z.string(),
    topicFrequency: z.array(
      z.object({
        topic: z.string(),
        questionCount: z.number().int().min(1),
        priority: z.enum(['high', 'medium', 'low']),
        coveredInStudyDocs: z.boolean(),
      })
    ),
    patternSummary: z.string(),
    preparationStrategy: z.array(z.string()),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      paperTitle: { type: Type.STRING },
      topicFrequency: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            questionCount: { type: Type.INTEGER },
            priority: { type: Type.STRING },
            coveredInStudyDocs: { type: Type.BOOLEAN },
          },
          required: ['topic', 'questionCount', 'priority', 'coveredInStudyDocs'],
        },
      },
      patternSummary: { type: Type.STRING },
      preparationStrategy: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['paperTitle', 'topicFrequency', 'patternSummary', 'preparationStrategy'],
  };

  const payload = await generateStructuredJson({
    prompt: `Analyze the previous year question paper "${pyqDoc?.title || 'PYQ'}" against the accompanying study material PDFs.\n\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(
    res,
    { output: { toolType: 'pyq_analysis', title: `PYQ Analysis: ${pyqDoc?.title || 'Paper'}`, payload } },
    'PYQ analysis complete',
    201
  );
});

export const runSmartRevision = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds } = req.body as z.infer<typeof docsToolSchema>;
  const [analytics, { contextText }] = await Promise.all([
    buildUserAnalytics(req.user!.id, req.accessToken),
    loadDocsContext(req.user!.id, req.accessToken, documentIds, 24000),
  ]);

  const weakStr =
    analytics.weakTopics.length > 0
      ? analytics.weakTopics
          .map((w) => `- ${w.topic} (${w.chapter}, accuracy ${w.accuracy}%, missed ${w.incorrect})`)
          .join('\n')
      : 'No test mistakes logged yet; focus on highest-yield core concepts.';

  const zodOut = z.object({
    focusAreas: z.array(
      z.object({
        topic: z.string(),
        whyPrioritized: z.string(),
        rapidSummary: z.string(),
        commonPitfalls: z.array(z.string()),
        quickRecallChecks: z.array(z.string()),
      })
    ),
    revisionPlanSummary: z.string(),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      focusAreas: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            whyPrioritized: { type: Type.STRING },
            rapidSummary: { type: Type.STRING },
            commonPitfalls: { type: Type.ARRAY, items: { type: Type.STRING } },
            quickRecallChecks: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['topic', 'whyPrioritized', 'rapidSummary', 'commonPitfalls', 'quickRecallChecks'],
        },
      },
      revisionPlanSummary: { type: Type.STRING },
    },
    required: ['focusAreas', 'revisionPlanSummary'],
  };

  const payload = await generateStructuredJson({
    prompt: `Build a targeted Smart Revision briefing combining actual weak topics with study PDF excerpts.\n\nWEAK TOPICS:\n${weakStr}\n\nEXCERPTS:\n${contextText}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(
    res,
    { output: { toolType: 'smart_revision', title: 'Smart Revision Briefing', payload } },
    'Smart revision generated',
    201
  );
});

export const askStudyAssistant = asyncHandler(async (req: Request, res: Response) => {
  const { documentIds, question, history } = req.body as z.infer<typeof assistantChatSchema>;
  const { docs, contextText } = await loadDocsContext(req.user!.id, req.accessToken, documentIds, 26000);

  const historyBlock = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n');

  const answer = await generateTextContent({
    systemInstruction: SYSTEM_PROMPTS.STUDY_ASSISTANT,
    prompt: `${historyBlock ? `HISTORY:\n${historyBlock}\n\n` : ''}QUESTION:\n${question}\n\nEXCERPTS:\n${contextText}`,
    temperature: 0.3,
  });

  sendSuccess(
    res,
    {
      answer,
      sources: docs.map((d) => ({ id: d.id, title: d.title, pageCount: d.page_count })),
    },
    'Answer generated'
  );
});

export const getWeakTopicsDiagnostic = asyncHandler(async (req: Request, res: Response) => {
  const analytics = await buildUserAnalytics(req.user!.id, req.accessToken);
  if (analytics.weakTopics.length === 0) {
    sendSuccess(
      res,
      {
        weakTopics: [],
        diagnosticSummary:
          analytics.stats.completedTests === 0
            ? 'Complete at least one practice test or mock examination to generate weak topic diagnostics.'
            : 'No weak topics detected — accuracy across attempted topics is strong!',
        remediationSteps: [],
      },
      'Diagnostic complete'
    );
    return;
  }

  const zodOut = z.object({
    diagnosticSummary: z.string(),
    remediationSteps: z.array(
      z.object({
        topic: z.string(),
        rootCauseHint: z.string(),
        recommendedAction: z.string(),
      })
    ),
  });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      diagnosticSummary: { type: Type.STRING },
      remediationSteps: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            rootCauseHint: { type: Type.STRING },
            recommendedAction: { type: Type.STRING },
          },
          required: ['topic', 'rootCauseHint', 'recommendedAction'],
        },
      },
    },
    required: ['diagnosticSummary', 'remediationSteps'],
  };

  const insight = await generateStructuredJson({
    prompt: `Diagnose these real student weak topics and suggest actionable study remediation:\n${JSON.stringify(
      analytics.weakTopics
    )}`,
    systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
    responseSchema: schema,
    validator: zodOut,
  });

  sendSuccess(res, { weakTopics: analytics.weakTopics, ...insight }, 'Weak topic diagnostic complete');
});

export const scanDuplicateMcqs = asyncHandler(async (req: Request, res: Response) => {
  const { mcqSetId } = req.body as z.infer<typeof duplicateScanSchema>;
  const db = getDbClient(req.accessToken);

  let q = db
    .from('questions')
    .select('id,mcq_set_id,question,chapter')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: true });

  if (mcqSetId) q = q.eq('mcq_set_id', mcqSetId);
  const { data: questions, error } = await q;
  if (error) throw new AppError(error.message, 500, 'DB_QUERY_FAILED');

  const list = questions || [];
  const duplicates: Array<{
    similarity: number;
    keep: { id: string; question: string; chapter: string };
    duplicate: { id: string; question: string; chapter: string; mcqSetId: string };
  }> = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const sim = computeSimilarity(String(list[i].question), String(list[j].question));
      if (sim >= 0.72) {
        duplicates.push({
          similarity: Math.round(sim * 100),
          keep: { id: list[i].id, question: list[i].question, chapter: list[i].chapter },
          duplicate: {
            id: list[j].id,
            question: list[j].question,
            chapter: list[j].chapter,
            mcqSetId: list[j].mcq_set_id,
          },
        });
      }
    }
  }

  sendSuccess(
    res,
    { totalScanned: list.length, duplicateCount: duplicates.length, duplicates },
    'Duplicate scan complete'
  );
});
