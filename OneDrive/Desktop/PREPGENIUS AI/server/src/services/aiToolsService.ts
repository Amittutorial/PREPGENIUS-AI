import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { Types } from 'mongoose';
import { StudyDocument } from '../models/Document.js';
import { Chapter } from '../models/Chapter.js';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { StudyToolOutput } from '../models/StudyToolOutput.js';
import { generateStructuredJson, generateTextContent } from './geminiService.js';
import { getUserAnalyticsOverview } from './analyticsService.js';
import { computeTextSimilarity } from './mcqService.js';
import { AppError } from '../utils/AppError.js';

async function loadDocumentContext(userId: string, documentIds: string[], maxChars = 28000) {
  const docs = await StudyDocument.find({
    _id: { $in: documentIds },
    userId,
  }).select('+pages');

  if (docs.length === 0) {
    throw new AppError('Select at least one extracted PDF document.', 400, 'NO_DOCUMENTS');
  }

  let combined = '';
  for (const doc of docs) {
    if (!doc.pages || doc.pages.length === 0) continue;
    combined += `\n=== DOCUMENT: ${doc.title} (${doc.pageCount} pages) ===\n`;
    const perDocBudget = Math.floor(maxChars / docs.length);
    let docLen = 0;
    for (const p of doc.pages) {
      if (!p.text.trim()) continue;
      const piece = `[PAGE ${p.pageNumber}] ${p.text.trim()}\n`;
      if (docLen + piece.length > perDocBudget) break;
      combined += piece;
      docLen += piece.length;
    }
  }

  if (!combined.trim()) {
    throw new AppError('Selected documents must be extracted before running AI study tools.', 400, 'NOT_EXTRACTED');
  }

  return { docs, contextText: combined };
}

export async function generateStudyNotes(userId: string, documentIds: string[], focusTopic?: string) {
  const { docs, contextText } = await loadDocumentContext(userId, documentIds);
  const title = focusTopic
    ? `Study Notes: ${focusTopic}`
    : `Study Notes: ${docs.map((d) => d.title).join(', ').slice(0, 80)}`;

  const notesSchemaZod = z.object({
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
    prompt: `Create structured, high-clarity exam study notes strictly from these PDF excerpts.${
      focusTopic ? ` Focus especially on: ${focusTopic}.` : ''
    }\n\n${contextText}`,
    responseSchema: schema,
    validator: notesSchemaZod,
    temperature: 0.25,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'study_notes',
    title,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function generateChapterSummariesTool(userId: string, documentIds: string[]) {
  const chapters = await Chapter.find({
    userId,
    documentId: { $in: documentIds },
  }).sort({ chapterNumber: 1 });

  if (chapters.length > 0) {
    return StudyToolOutput.create({
      userId,
      toolType: 'chapter_summaries',
      title: `Chapter Summaries (${chapters.length} chapters)`,
      documentIds,
      payload: {
        source: 'analyzed_chapters',
        chapters: chapters.map((c) => ({
          chapterNumber: c.chapterNumber,
          title: c.title,
          summary: c.summary,
          pageRange: `pp. ${c.startPage}–${c.endPage}`,
          keyPoints: c.keyPoints,
          documentTitle: c.sourceDocumentTitle,
        })),
      },
    });
  }

  const { docs, contextText } = await loadDocumentContext(userId, documentIds);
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
    prompt: `Extract concise chapter-by-chapter summaries with page ranges and key takeaways from:\n\n${contextText}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.2,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'chapter_summaries',
    title: `Chapter Summaries (${docs.map((d) => d.title).join(', ').slice(0, 70)})`,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function generateFlashcardsTool(userId: string, documentIds: string[], count = 15) {
  const { docs, contextText } = await loadDocumentContext(userId, documentIds);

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
    prompt: `Create ${Math.min(30, Math.max(5, count))} active-recall flashcards (concise question/prompt on front, crisp accurate answer on back) strictly from:\n\n${contextText}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.25,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'flashcards',
    title: `Flashcard Deck (${payload.flashcards.length} cards)`,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function generateImportantQuestionsTool(userId: string, documentIds: string[]) {
  const { docs, contextText } = await loadDocumentContext(userId, documentIds);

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
    prompt: `Identify the 12 most exam-important questions (conceptual, derivation/formula, short-answer, and high-yield analytical questions) strictly grounded in:\n\n${contextText}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.25,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'important_questions',
    title: `Important Questions: ${docs.map((d) => d.title).join(', ').slice(0, 60)}`,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function runPyqAnalysisTool(
  userId: string,
  pyqDocumentId: string,
  studyDocumentIds: string[]
) {
  const allIds = Array.from(new Set([pyqDocumentId, ...studyDocumentIds]));
  const { docs, contextText } = await loadDocumentContext(userId, allIds, 30000);
  const pyqDoc = docs.find((d) => d._id.toString() === pyqDocumentId);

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
    prompt: `Analyze the Previous Year Question Paper "${pyqDoc?.title || 'PYQ Paper'}" against the accompanying study material PDFs. Identify recurring topics, topic weightage frequency, and actionable study priorities.\n\n${contextText}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.2,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'pyq_analysis',
    title: `PYQ Analysis: ${pyqDoc?.title || 'Exam Paper'}`,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function runSmartRevisionTool(userId: string, documentIds: string[]) {
  const analytics = await getUserAnalyticsOverview(userId);
  const { docs, contextText } = await loadDocumentContext(userId, documentIds, 24000);

  const weakSummary =
    analytics.weakTopics.length > 0
      ? analytics.weakTopics
          .map((w) => `- ${w.topic} (Chapter: ${w.chapter}, Accuracy: ${w.accuracy}%, Missed: ${w.incorrect})`)
          .join('\n')
      : 'No exam errors logged yet; prioritize highest-yield core concepts from the uploaded PDFs.';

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
    prompt: `Build a targeted Smart Revision briefing combining the student's actual weak topics with their uploaded study PDFs.\n\nWEAK TOPICS FROM REAL ATTEMPTS:\n${weakSummary}\n\nSTUDY MATERIAL EXCERPTS:\n${contextText}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.25,
  });

  return StudyToolOutput.create({
    userId,
    toolType: 'smart_revision',
    title: `Smart Revision (${docs.map((d) => d.title).join(', ').slice(0, 60)})`,
    documentIds: docs.map((d) => d._id),
    payload,
  });
}

export async function runStudyAssistantChat(
  userId: string,
  documentIds: string[],
  question: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = []
) {
  const { docs, contextText } = await loadDocumentContext(userId, documentIds, 26000);

  const convoText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n');

  const answer = await generateTextContent({
    systemInstruction:
      'You are PrepGenius AI Study Assistant. Answer strictly based on the supplied PDF excerpts, citing document name and [PAGE N] references whenever possible. If the documents do not cover the question, clearly state that it is not in the uploaded PDFs.',
    prompt: `${convoText ? `CONVERSATION HISTORY:\n${convoText}\n\n` : ''}STUDENT QUESTION:\n${question}\n\nUPLOADED DOCUMENT EXCERPTS:\n${contextText}`,
    temperature: 0.3,
  });

  return {
    answer,
    sources: docs.map((d) => ({ _id: d._id, title: d.title, pageCount: d.pageCount })),
  };
}

export async function runWeakTopicDiagnostic(userId: string) {
  const analytics = await getUserAnalyticsOverview(userId);
  if (analytics.weakTopics.length === 0) {
    return {
      weakTopics: [],
      diagnosticSummary:
        analytics.stats.completedTests === 0
          ? 'Complete at least one practice test or mock examination to generate a weak topic diagnostic.'
          : 'No weak topics detected — your accuracy across attempted topics is strong!',
      remediationSteps: [],
    };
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

  const aiInsight = await generateStructuredJson({
    prompt: `Analyze these real student quiz weaknesses and recommend focused study remediation:\n${JSON.stringify(
      analytics.weakTopics
    )}`,
    responseSchema: schema,
    validator: zodOut,
    temperature: 0.25,
  });

  return {
    weakTopics: analytics.weakTopics,
    ...aiInsight,
  };
}

export async function detectDuplicateMcqs(userId: string, mcqSetId?: string) {
  const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
  if (mcqSetId) {
    const ownedSet = await MCQSet.findOne({ _id: mcqSetId, userId });
    if (!ownedSet) throw new AppError('MCQ set not found', 404, 'NOT_FOUND');
    filter.mcqSetId = ownedSet._id;
  }

  const questions = await Question.find(filter).sort({ createdAt: 1 });
  const duplicatePairs: Array<{
    similarity: number;
    keep: { _id: string; question: string; chapter: string };
    duplicate: { _id: string; question: string; chapter: string; mcqSetId: string };
  }> = [];

  for (let i = 0; i < questions.length; i++) {
    for (let j = i + 1; j < questions.length; j++) {
      const sim = computeTextSimilarity(questions[i].question, questions[j].question);
      if (sim >= 0.72) {
        duplicatePairs.push({
          similarity: Math.round(sim * 100),
          keep: {
            _id: questions[i]._id.toString(),
            question: questions[i].question,
            chapter: questions[i].chapter,
          },
          duplicate: {
            _id: questions[j]._id.toString(),
            question: questions[j].question,
            chapter: questions[j].chapter,
            mcqSetId: questions[j].mcqSetId.toString(),
          },
        });
      }
    }
  }

  return {
    totalScanned: questions.length,
    duplicateCount: duplicatePairs.length,
    duplicates: duplicatePairs,
  };
}
