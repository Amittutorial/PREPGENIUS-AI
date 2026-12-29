import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { Types } from 'mongoose';
import { StudyDocument } from '../models/Document.js';
import { Chapter } from '../models/Chapter.js';
import { Topic } from '../models/Topic.js';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { Notification } from '../models/Notification.js';
import { generateStructuredJson } from './geminiService.js';
import { AppError } from '../utils/AppError.js';

const mcqItemZod = z.object({
  question: z.string().min(10),
  options: z.array(z.string().min(1)).length(4),
  correctAnswerIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(10),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  questionType: z.string().default('conceptual'),
  chapter: z.string().default('General'),
  topic: z.string().default('General'),
  sourceDocumentName: z.string().default('Study Document'),
  pageReference: z.number().int().min(1).nullable().optional(),
});

const mcqBatchZod = z.object({
  questions: z.array(mcqItemZod),
});

const mcqBatchSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctAnswerIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          difficulty: { type: Type.STRING },
          questionType: { type: Type.STRING },
          chapter: { type: Type.STRING },
          topic: { type: Type.STRING },
          sourceDocumentName: { type: Type.STRING },
          pageReference: { type: Type.INTEGER, nullable: true },
        },
        required: [
          'question',
          'options',
          'correctAnswerIndex',
          'explanation',
          'difficulty',
          'questionType',
          'chapter',
          'topic',
          'sourceDocumentName',
        ],
      },
    },
  },
  required: ['questions'],
};

function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeTextSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeQuestionText(a).split(' ').filter((w) => w.length > 2));
  const tokensB = new Set(normalizeQuestionText(b).split(' ').filter((w) => w.length > 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isValidMcqCandidate(
  item: z.infer<typeof mcqItemZod>,
  existingQuestions: string[]
): boolean {
  const uniqueOpts = new Set(item.options.map((o) => o.trim().toLowerCase()));
  if (uniqueOpts.size !== 4) return false;
  if (item.correctAnswerIndex < 0 || item.correctAnswerIndex > 3) return false;
  if (!item.options[item.correctAnswerIndex]?.trim()) return false;

  const norm = normalizeQuestionText(item.question);
  if (norm.length < 12) return false;

  for (const existing of existingQuestions) {
    if (normalizeQuestionText(existing) === norm) return false;
    if (computeTextSimilarity(existing, item.question) >= 0.78) return false;
  }

  return true;
}

interface ExcerptSlice {
  documentId: Types.ObjectId;
  documentTitle: string;
  pageNumbers: number[];
  text: string;
}

async function buildSourceExcerpts(mcqSetId: string): Promise<{
  excerpts: ExcerptSlice[];
  docLookupByName: Map<string, Types.ObjectId>;
  chapterLookupByTitle: Map<string, Types.ObjectId>;
}> {
  const mcqSet = await MCQSet.findById(mcqSetId);
  if (!mcqSet) throw new Error('MCQ set not found');

  const docs = await StudyDocument.find({
    _id: { $in: mcqSet.documentIds },
    userId: mcqSet.userId,
  }).select('+pages');

  if (docs.length === 0) {
    throw new Error('No uploaded documents found for MCQ generation.');
  }

  const docLookupByName = new Map<string, Types.ObjectId>();
  for (const doc of docs) {
    docLookupByName.set(doc.title.trim().toLowerCase(), doc._id as Types.ObjectId);
  }

  const chapters = await Chapter.find({
    userId: mcqSet.userId,
    documentId: { $in: mcqSet.documentIds },
    ...(mcqSet.chapterIds.length > 0 ? { _id: { $in: mcqSet.chapterIds } } : {}),
  });

  const chapterLookupByTitle = new Map<string, Types.ObjectId>();
  for (const ch of chapters) {
    chapterLookupByTitle.set(ch.title.trim().toLowerCase(), ch._id as Types.ObjectId);
  }

  const importantTopics = await Topic.find({
    userId: mcqSet.userId,
    documentId: { $in: mcqSet.documentIds },
    $or: [{ importance: 'high' }, { isRepeated: true }],
  });

  const allowedPagesByDoc = new Map<string, Set<number>>();
  if (mcqSet.coverageMode === 'chapters' && chapters.length > 0) {
    for (const ch of chapters) {
      const key = ch.documentId.toString();
      const set = allowedPagesByDoc.get(key) || new Set<number>();
      for (let p = ch.startPage; p <= ch.endPage; p++) set.add(p);
      allowedPagesByDoc.set(key, set);
    }
  } else if (mcqSet.coverageMode === 'important_topics' && importantTopics.length > 0) {
    for (const tp of importantTopics) {
      const key = tp.documentId.toString();
      const set = allowedPagesByDoc.get(key) || new Set<number>();
      for (const p of tp.pageReferences) set.add(p);
      allowedPagesByDoc.set(key, set);
    }
  }

  const excerpts: ExcerptSlice[] = [];
  for (const doc of docs) {
    const allowedSet = allowedPagesByDoc.get(doc._id.toString());
    const relevantPages =
      allowedSet && allowedSet.size > 0
        ? doc.pages.filter((p) => allowedSet.has(p.pageNumber))
        : doc.pages;

    const pagesToUse = relevantPages.length > 0 ? relevantPages : doc.pages;

    let bufferText = '';
    let bufferPages: number[] = [];
    for (const page of pagesToUse) {
      if (!page.text.trim()) continue;
      const chunkPiece = `[DOC: ${doc.title} | PAGE ${page.pageNumber}]\n${page.text.trim()}\n`;
      if (bufferText.length + chunkPiece.length > 10000 && bufferText.length > 0) {
        excerpts.push({
          documentId: doc._id as Types.ObjectId,
          documentTitle: doc.title,
          pageNumbers: [...bufferPages],
          text: bufferText,
        });
        bufferText = '';
        bufferPages = [];
      }
      bufferText += chunkPiece + '\n';
      bufferPages.push(page.pageNumber);
    }
    if (bufferText.length > 0) {
      excerpts.push({
        documentId: doc._id as Types.ObjectId,
        documentTitle: doc.title,
        pageNumbers: [...bufferPages],
        text: bufferText,
      });
    }
  }

  if (excerpts.length === 0) {
    throw new Error('Selected documents do not contain extracted text yet.');
  }

  return { excerpts, docLookupByName, chapterLookupByTitle };
}

export function enqueueMcqGeneration(mcqSetId: string): void {
  void (async () => {
    try {
      const mcqSet = await MCQSet.findById(mcqSetId);
      if (!mcqSet) return;

      await MCQSet.findByIdAndUpdate(mcqSetId, {
        status: 'generating',
        progress: 5,
      });

      const { excerpts, docLookupByName, chapterLookupByTitle } = await buildSourceExcerpts(mcqSetId);
      const targetTotal = mcqSet.requestedCount;
      const batchSize = 15;
      const collectedQuestions: z.infer<typeof mcqItemZod>[] = [];
      const existingStems: string[] = [];

      let attemptLoop = 0;
      const maxLoops = Math.ceil(targetTotal / batchSize) + 4;

      while (collectedQuestions.length < targetTotal && attemptLoop < maxLoops) {
        const remaining = targetTotal - collectedQuestions.length;
        const askCount = Math.min(batchSize, remaining + 2); // request slight buffer for dedup safety
        const excerpt = excerpts[attemptLoop % excerpts.length];
        attemptLoop++;

        const topicGuidance =
          mcqSet.customTopics.length > 0
            ? `Focus specifically on these custom topics where covered in the text: ${mcqSet.customTopics.join(', ')}.`
            : mcqSet.topicNames.length > 0
            ? `Prioritize these topics: ${mcqSet.topicNames.join(', ')}.`
            : 'Cover diverse concepts across the supplied pages.';

        const avoidList =
          existingStems.length > 0
            ? `\nDO NOT repeat or rephrase any of these already-generated questions:\n${existingStems
                .slice(-25)
                .map((s, idx) => `${idx + 1}. ${s}`)
                .join('\n')}`
            : '';

        const prompt = `
Generate ${askCount} high-quality, unambiguous Multiple Choice Questions (MCQs) strictly grounded in the study material excerpt below.

CONFIGURATION:
- Difficulty: ${mcqSet.difficulty} (if mixed, balance easy/medium/hard; otherwise match "${mcqSet.difficulty}")
- Question Types to include: ${mcqSet.questionTypes.join(', ')}
- Coverage mode: ${mcqSet.coverageMode}
- ${topicGuidance}

STRICT QUALITY RULES:
1. Every question MUST be directly answerable from the supplied excerpt. Never fabricate facts outside the text.
2. Each question MUST have EXACTLY 4 distinct, plausible answer options and exactly ONE indisputably correct option (correctAnswerIndex 0-3).
3. Include a clear explanation citing why the correct answer is right, referencing the source PDF title ("${excerpt.documentTitle}") and page number when visible in [PAGE N].
4. Output valid JSON matching the schema.
${avoidList}

SOURCE MATERIAL EXCERPT:
${excerpt.text}
`;

        const result = await generateStructuredJson({
          prompt,
          systemInstruction:
            'You are a senior university exam author creating rigorously verified MCQs strictly from source PDFs.',
          responseSchema: mcqBatchSchema,
          validator: mcqBatchZod,
          temperature: 0.3,
        });

        for (const candidate of result.questions) {
          if (collectedQuestions.length >= targetTotal) break;
          if (!isValidMcqCandidate(candidate, existingStems)) continue;

          // Normalize difficulty if fixed
          const normalizedDiff =
            mcqSet.difficulty === 'mixed'
              ? candidate.difficulty
              : (mcqSet.difficulty as 'easy' | 'medium' | 'hard');

          collectedQuestions.push({
            ...candidate,
            difficulty: normalizedDiff,
            sourceDocumentName: candidate.sourceDocumentName || excerpt.documentTitle,
            pageReference: candidate.pageReference ?? excerpt.pageNumbers[0] ?? null,
          });
          existingStems.push(candidate.question);
        }

        const pct = Math.min(95, Math.round((collectedQuestions.length / targetTotal) * 95));
        await MCQSet.findByIdAndUpdate(mcqSetId, {
          generatedCount: collectedQuestions.length,
          progress: pct,
        });
      }

      if (collectedQuestions.length === 0) {
        throw new Error('Could not generate validated MCQs from the provided document content.');
      }

      const defaultDocId = mcqSet.documentIds[0];
      const docsToInsert = collectedQuestions.map((q) => {
        const matchedDocId =
          docLookupByName.get(q.sourceDocumentName.trim().toLowerCase()) || defaultDocId;
        const matchedChapterId = chapterLookupByTitle.get(q.chapter.trim().toLowerCase());
        const cleanOptions = q.options.map((o) => o.trim()) as [string, string, string, string];
        return {
          userId: mcqSet.userId,
          mcqSetId: mcqSet._id,
          question: q.question.trim(),
          options: cleanOptions,
          correctAnswerIndex: q.correctAnswerIndex,
          correctAnswer: cleanOptions[q.correctAnswerIndex],
          explanation: q.explanation.trim(),
          difficulty: q.difficulty,
          questionType: q.questionType || 'conceptual',
          chapter: q.chapter.trim() || 'General',
          chapterId: matchedChapterId,
          topic: q.topic.trim() || 'General',
          sourceDocumentId: matchedDocId,
          sourceDocumentName: q.sourceDocumentName.trim(),
          pageReference: q.pageReference ?? null,
          isEdited: false,
        };
      });

      await Question.insertMany(docsToInsert);

      await MCQSet.findByIdAndUpdate(mcqSetId, {
        status: 'completed',
        generatedCount: docsToInsert.length,
        progress: 100,
      });

      await Notification.create({
        userId: mcqSet.userId,
        type: 'success',
        title: 'MCQ Set Ready',
        message: `Generated ${docsToInsert.length} validated MCQs for "${mcqSet.title}".`,
        link: `/dashboard/mcq-generator?setId=${mcqSetId}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCQ generation failed';
      const failedSet = await MCQSet.findByIdAndUpdate(
        mcqSetId,
        {
          status: 'failed',
          errorMessage: msg,
        },
        { new: true }
      );
      if (failedSet) {
        await Notification.create({
          userId: failedSet.userId,
          type: 'error',
          title: 'MCQ Generation Failed',
          message: msg,
          link: `/dashboard/mcq-generator?setId=${mcqSetId}`,
        });
      }
    }
  })();
}

export async function regenerateSingleQuestion(userId: string, questionId: string) {
  const existing = await Question.findOne({ _id: questionId, userId });
  if (!existing) throw new AppError('Question not found', 404, 'NOT_FOUND');

  const mcqSet = await MCQSet.findById(existing.mcqSetId);
  if (!mcqSet) throw new AppError('Parent MCQ set not found', 404, 'NOT_FOUND');

  const siblingQuestions = await Question.find({ mcqSetId: existing.mcqSetId }).select('question');
  const existingStems = siblingQuestions.map((q) => q.question);

  const { excerpts } = await buildSourceExcerpts(mcqSet._id.toString());
  const matchingExcerpt =
    excerpts.find((e) => e.documentTitle === existing.sourceDocumentName) || excerpts[0];

  const prompt = `
Generate 1 completely NEW Multiple Choice Question to replace an existing question.
Match difficulty "${existing.difficulty}" and type "${existing.questionType}".
Focus on chapter "${existing.chapter}" / topic "${existing.topic}" if present in the excerpt.
DO NOT duplicate or paraphrase any of these questions:
${existingStems.slice(0, 30).map((s, idx) => `${idx + 1}. ${s}`).join('\n')}

SOURCE EXCERPT:
${matchingExcerpt.text}
`;

  const batch = await generateStructuredJson({
    prompt,
    systemInstruction: 'Generate 1 unique, strictly document-grounded MCQ with 4 unambiguous options.',
    responseSchema: mcqBatchSchema,
    validator: mcqBatchZod,
    temperature: 0.45,
  });

  const candidate = batch.questions.find((q) => isValidMcqCandidate(q, existingStems)) || batch.questions[0];
  if (!candidate) {
    throw new AppError('Failed to generate a distinct replacement question.', 502, 'REGENERATE_FAILED');
  }

  const cleanOptions = candidate.options.map((o) => o.trim()) as [string, string, string, string];
  existing.question = candidate.question.trim();
  existing.options = cleanOptions;
  existing.correctAnswerIndex = candidate.correctAnswerIndex;
  existing.correctAnswer = cleanOptions[candidate.correctAnswerIndex];
  existing.explanation = candidate.explanation.trim();
  existing.chapter = candidate.chapter.trim() || existing.chapter;
  existing.topic = candidate.topic.trim() || existing.topic;
  existing.pageReference = candidate.pageReference ?? existing.pageReference;
  existing.isEdited = false;

  await existing.save();
  return existing;
}
