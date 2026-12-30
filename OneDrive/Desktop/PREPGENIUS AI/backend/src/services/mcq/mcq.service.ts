import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { getDbClient } from '../../config/supabase.js';
import type { StudyDocumentRow } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';
import { generateStructuredJson } from '../gemini/gemini.service.js';
import { SYSTEM_PROMPTS } from '../gemini/prompts.js';

const mcqCandidateZod = z.object({
  question: z.string().min(10),
  options: z.array(z.string().min(1)).length(4),
  correctAnswerIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(10),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  questionType: z.string().default('conceptual'),
  chapter: z.string().default('General'),
  topic: z.string().default('General'),
  sourceDocumentName: z.string().default('Study Material'),
  sourcePage: z.number().int().min(1).nullable().optional(),
});

const mcqBatchZod = z.object({
  questions: z.array(mcqCandidateZod),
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
          sourcePage: { type: Type.INTEGER, nullable: true },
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

export function normalizeDifficulty(val: string): 'Easy' | 'Medium' | 'Hard' | 'Mixed' {
  const low = val.toLowerCase();
  if (low === 'easy') return 'Easy';
  if (low === 'medium') return 'Medium';
  if (low === 'hard') return 'Hard';
  return 'Mixed';
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeText(a).split(' ').filter((w) => w.length > 2));
  const tb = new Set(normalizeText(b).split(' ').filter((w) => w.length > 2));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  const union = ta.size + tb.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function validateMcqCandidate(
  item: z.infer<typeof mcqCandidateZod>,
  existingStems: string[]
): boolean {
  const cleanOpts = item.options.map((o) => o.trim());
  const uniqueOpts = new Set(cleanOpts.map((o) => o.toLowerCase()));
  if (uniqueOpts.size !== 4) return false;
  if (item.correctAnswerIndex < 0 || item.correctAnswerIndex > 3) return false;
  if (!cleanOpts[item.correctAnswerIndex]) return false;

  const stemNorm = normalizeText(item.question);
  if (stemNorm.length < 12) return false;

  for (const prev of existingStems) {
    if (normalizeText(prev) === stemNorm) return false;
    if (computeSimilarity(prev, item.question) >= 0.78) return false;
  }

  return true;
}

interface SourceExcerpt {
  documentId: string;
  documentTitle: string;
  pageNumbers: number[];
  text: string;
}

async function buildMcqSourceContext(
  mcqSetId: string,
  userId: string,
  accessToken?: string
): Promise<{
  mcqSet: Record<string, unknown>;
  excerpts: SourceExcerpt[];
  docIdByName: Map<string, string>;
  chapterIdByTitle: Map<string, string>;
}> {
  const db = getDbClient(accessToken);

  const { data: mcqSet, error: setErr } = await db
    .from('mcq_sets')
    .select('*')
    .eq('id', mcqSetId)
    .eq('user_id', userId)
    .single();

  if (setErr || !mcqSet) {
    throw new Error('MCQ set not found.');
  }

  const { data: junctionRows } = await db
    .from('mcq_set_documents')
    .select('document_id')
    .eq('mcq_set_id', mcqSetId)
    .eq('user_id', userId);

  const docIds = (junctionRows || []).map((r) => r.document_id as string);
  if (docIds.length === 0) {
    throw new Error('No source documents linked to this MCQ set.');
  }

  const { data: docsRaw } = await db
    .from('documents')
    .select('*')
    .in('id', docIds)
    .eq('user_id', userId);

  const docs = (docsRaw || []) as StudyDocumentRow[];
  if (docs.length === 0) {
    throw new Error('Source PDF documents not found.');
  }

  const docIdByName = new Map<string, string>();
  docs.forEach((d) => docIdByName.set(d.title.trim().toLowerCase(), d.id));

  const chapterIds = (mcqSet.chapter_ids as string[]) || [];
  let chQuery = db.from('chapters').select('*').eq('user_id', userId).in('document_id', docIds);
  if (chapterIds.length > 0) chQuery = chQuery.in('id', chapterIds);
  const { data: chapters } = await chQuery;

  const chapterIdByTitle = new Map<string, string>();
  (chapters || []).forEach((c) => {
    chapterIdByTitle.set(String(c.title).trim().toLowerCase(), String(c.id));
  });

  const { data: importantTopics } = await db
    .from('topics')
    .select('*')
    .eq('user_id', userId)
    .in('document_id', docIds)
    .or('importance.eq.high,is_repeated.eq.true');

  const allowedPagesByDoc = new Map<string, Set<number>>();
  if (mcqSet.coverage_mode === 'chapters' && chapters && chapters.length > 0) {
    for (const ch of chapters) {
      const set = allowedPagesByDoc.get(ch.document_id) || new Set<number>();
      for (let p = ch.start_page; p <= ch.end_page; p++) set.add(p);
      allowedPagesByDoc.set(ch.document_id, set);
    }
  } else if (
    mcqSet.coverage_mode === 'important_topics' &&
    importantTopics &&
    importantTopics.length > 0
  ) {
    for (const tp of importantTopics) {
      const set = allowedPagesByDoc.get(tp.document_id) || new Set<number>();
      ((tp.page_references as number[]) || []).forEach((p) => set.add(p));
      allowedPagesByDoc.set(tp.document_id, set);
    }
  }

  const excerpts: SourceExcerpt[] = [];
  for (const doc of docs) {
    const allowed = allowedPagesByDoc.get(doc.id);
    const pages = doc.pages_json || [];
    const filtered = allowed && allowed.size > 0 ? pages.filter((p) => allowed.has(p.pageNumber)) : pages;
    const pagesToUse = filtered.length > 0 ? filtered : pages;

    let buf = '';
    let bufPages: number[] = [];
    for (const page of pagesToUse) {
      if (!page.text?.trim()) continue;
      const line = `[DOC: ${doc.title} | PAGE ${page.pageNumber}]\n${page.text.trim()}\n`;
      if (buf.length + line.length > 10000 && buf.length > 0) {
        excerpts.push({
          documentId: doc.id,
          documentTitle: doc.title,
          pageNumbers: [...bufPages],
          text: buf,
        });
        buf = '';
        bufPages = [];
      }
      buf += line + '\n';
      bufPages.push(page.pageNumber);
    }
    if (buf.length > 0) {
      excerpts.push({
        documentId: doc.id,
        documentTitle: doc.title,
        pageNumbers: [...bufPages],
        text: buf,
      });
    }
  }

  if (excerpts.length === 0) {
    throw new Error('Selected PDFs have no extracted text yet.');
  }

  return { mcqSet, excerpts, docIdByName, chapterIdByTitle };
}

export function enqueueMcqGeneration(
  mcqSetId: string,
  userId: string,
  accessToken?: string
): void {
  void (async () => {
    const db = getDbClient(accessToken);
    try {
      await db.from('mcq_sets').update({ status: 'generating', progress: 5 }).eq('id', mcqSetId);

      const { mcqSet, excerpts, docIdByName, chapterIdByTitle } = await buildMcqSourceContext(
        mcqSetId,
        userId,
        accessToken
      );

      const requestedCount = Number(mcqSet.requested_count) || 10;
      const difficulty = String(mcqSet.difficulty || 'Mixed');
      const coverageMode = String(mcqSet.coverage_mode || 'complete');
      const questionTypes = (mcqSet.question_types as string[]) || ['conceptual'];
      const customTopics = (mcqSet.custom_topics as string[]) || [];
      const topicNames = (mcqSet.topic_names as string[]) || [];

      const batchSize = 15;
      const collected: Array<z.infer<typeof mcqCandidateZod> & { resolvedDocId: string }> = [];
      const stems: string[] = [];

      let loop = 0;
      const maxLoops = Math.ceil(requestedCount / batchSize) + 4;

      while (collected.length < requestedCount && loop < maxLoops) {
        const remaining = requestedCount - collected.length;
        const askCount = Math.min(batchSize, remaining + 2);
        const excerpt = excerpts[loop % excerpts.length];
        loop++;

        const topicGuidance =
          customTopics.length > 0
            ? `Prioritize these custom topics where present: ${customTopics.join(', ')}.`
            : topicNames.length > 0
            ? `Prioritize these topics: ${topicNames.join(', ')}.`
            : 'Cover key ideas evenly across these pages.';

        const avoidClause =
          stems.length > 0
            ? `\nNEVER repeat or paraphrase any of these already-created questions:\n${stems
                .slice(-25)
                .map((s, idx) => `${idx + 1}. ${s}`)
                .join('\n')}`
            : '';

        const prompt = `
Generate ${askCount} unambiguous Multiple Choice Questions strictly grounded in the study material below.

REQUIREMENTS:
- Difficulty: ${difficulty} (use 'Easy', 'Medium', or 'Hard' per question)
- Question types: ${questionTypes.join(', ')}
- Coverage mode: ${coverageMode}
- ${topicGuidance}
- Every question MUST have 4 distinct options, exactly 1 correct option (correctAnswerIndex 0-3), and an explanation matching that exact correct option.
- Preserve sourceDocumentName ("${excerpt.documentTitle}") and sourcePage from [PAGE N].
${avoidClause}

SOURCE MATERIAL:
${excerpt.text}
`;

        const batch = await generateStructuredJson({
          prompt,
          systemInstruction: SYSTEM_PROMPTS.MCQ_AUTHOR,
          responseSchema: mcqBatchSchema,
          validator: mcqBatchZod,
          temperature: 0.25,
        });

        for (const candidate of batch.questions) {
          if (collected.length >= requestedCount) break;
          const fixedDiff =
            difficulty === 'Mixed'
              ? candidate.difficulty
              : (normalizeDifficulty(difficulty) as 'Easy' | 'Medium' | 'Hard');

          const normalizedCandidate = {
            ...candidate,
            difficulty: fixedDiff,
            sourceDocumentName: candidate.sourceDocumentName || excerpt.documentTitle,
            sourcePage: candidate.sourcePage ?? excerpt.pageNumbers[0] ?? null,
          };

          if (!validateMcqCandidate(normalizedCandidate, stems)) continue;

          const docId =
            docIdByName.get(normalizedCandidate.sourceDocumentName.trim().toLowerCase()) ||
            excerpt.documentId;

          collected.push({ ...normalizedCandidate, resolvedDocId: docId });
          stems.push(normalizedCandidate.question);
        }

        const pct = Math.min(95, Math.round((collected.length / requestedCount) * 95));
        await db
          .from('mcq_sets')
          .update({ generated_count: collected.length, progress: pct })
          .eq('id', mcqSetId);
      }

      if (collected.length === 0) {
        throw new Error('Could not generate valid MCQs from the extracted PDF text.');
      }

      const rowsToInsert = collected.map((q) => {
        const cleanOpts = q.options.map((o) => o.trim());
        const chId = chapterIdByTitle.get(q.chapter.trim().toLowerCase()) || null;
        return {
          user_id: userId,
          mcq_set_id: mcqSetId,
          source_document_id: q.resolvedDocId,
          chapter_id: chId,
          question: q.question.trim(),
          options: cleanOpts,
          correct_answer: cleanOpts[q.correctAnswerIndex],
          correct_answer_index: q.correctAnswerIndex,
          explanation: q.explanation.trim(),
          difficulty: q.difficulty,
          question_type: q.questionType || 'conceptual',
          chapter: q.chapter.trim() || 'General',
          topic: q.topic.trim() || 'General',
          source_document_name: q.sourceDocumentName.trim(),
          source_page: q.sourcePage ?? null,
        };
      });

      const { error: qErr } = await db.from('questions').insert(rowsToInsert);
      if (qErr) throw new Error(qErr.message);

      await db
        .from('mcq_sets')
        .update({
          status: 'completed',
          generated_count: rowsToInsert.length,
          progress: 100,
        })
        .eq('id', mcqSetId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCQ generation failed';
      logger.error({ mcqSetId, err: msg }, 'MCQ generation failed');
      await db
        .from('mcq_sets')
        .update({
          status: 'failed',
          error_message: msg,
        })
        .eq('id', mcqSetId);
    }
  })();
}

export async function regenerateSingleMcq(
  userId: string,
  questionId: string,
  accessToken?: string
) {
  const db = getDbClient(accessToken);

  const { data: existing, error: qErr } = await db
    .from('questions')
    .select('*')
    .eq('id', questionId)
    .eq('user_id', userId)
    .maybeSingle();

  if (qErr) throw new AppError(qErr.message, 500, 'DB_QUERY_FAILED');
  if (!existing) throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');

  const { data: siblings } = await db
    .from('questions')
    .select('question')
    .eq('mcq_set_id', existing.mcq_set_id)
    .eq('user_id', userId);

  const existingStems = (siblings || []).map((s) => String(s.question));
  const { excerpts } = await buildMcqSourceContext(existing.mcq_set_id, userId, accessToken);
  const matchingExcerpt =
    excerpts.find((e) => e.documentId === existing.source_document_id) || excerpts[0];

  const prompt = `
Generate 1 completely NEW Multiple Choice Question to replace an existing question.
Match difficulty "${existing.difficulty}" and type "${existing.question_type}".
Focus on chapter "${existing.chapter}" / topic "${existing.topic}" if covered in the text.
DO NOT duplicate or paraphrase any of these questions:
${existingStems.slice(0, 30).map((s, i) => `${i + 1}. ${s}`).join('\n')}

SOURCE EXCERPT:
${matchingExcerpt.text}
`;

  const batch = await generateStructuredJson({
    prompt,
    systemInstruction: SYSTEM_PROMPTS.MCQ_AUTHOR,
    responseSchema: mcqBatchSchema,
    validator: mcqBatchZod,
    temperature: 0.4,
  });

  const candidate =
    batch.questions.find((q) => validateMcqCandidate(q, existingStems)) || batch.questions[0];

  if (!candidate) {
    throw new AppError('Failed to generate a distinct replacement MCQ.', 502, 'REGENERATE_FAILED');
  }

  const cleanOpts = candidate.options.map((o) => o.trim());
  const { data: updated, error: updErr } = await db
    .from('questions')
    .update({
      question: candidate.question.trim(),
      options: cleanOpts,
      correct_answer: cleanOpts[candidate.correctAnswerIndex],
      correct_answer_index: candidate.correctAnswerIndex,
      explanation: candidate.explanation.trim(),
      chapter: candidate.chapter.trim() || existing.chapter,
      topic: candidate.topic.trim() || existing.topic,
      source_page: candidate.sourcePage ?? existing.source_page,
      is_edited: false,
    })
    .eq('id', questionId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (updErr || !updated) {
    throw new AppError(updErr?.message || 'Failed to save regenerated question.', 500, 'DB_UPDATE_FAILED');
  }

  return updated;
}
