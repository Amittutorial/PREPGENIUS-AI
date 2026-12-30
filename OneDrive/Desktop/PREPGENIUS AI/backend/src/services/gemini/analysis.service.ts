import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { getDbClient } from '../../config/supabase.js';
import type { StudyDocumentRow } from '../../types/domain.js';
import { logger } from '../../utils/logger.js';
import { buildPageChunks } from '../pdf/textExtraction.service.js';
import { enqueueDocumentExtraction } from '../pdf/pdf.service.js';
import { generateStructuredJson } from './gemini.service.js';
import { buildChunkAnalysisPrompt, buildSynthesisPrompt, SYSTEM_PROMPTS } from './prompts.js';

const chunkAnalysisZod = z.object({
  chunkSummary: z.string(),
  chapters: z.array(
    z.object({
      chapterNumber: z.number().int().min(1).default(1),
      title: z.string(),
      summary: z.string(),
      startPage: z.number().int().min(1),
      endPage: z.number().int().min(1),
      keyPoints: z.array(z.string()).default([]),
    })
  ),
  topics: z.array(
    z.object({
      name: z.string(),
      subtopics: z.array(z.string()).default([]),
      chapterTitle: z.string().default('General'),
      summary: z.string(),
      importance: z.enum(['high', 'medium', 'low']),
      importanceScore: z.number().min(1).max(100),
      pageReferences: z.array(z.number().int().min(1)).default([]),
      relatedTopicNames: z.array(z.string()).default([]),
    })
  ),
  definitions: z.array(
    z.object({
      term: z.string(),
      definition: z.string(),
      context: z.string().optional().default(''),
      pageReference: z.number().int().min(1).optional(),
    })
  ),
  formulas: z.array(
    z.object({
      name: z.string(),
      expression: z.string(),
      variables: z.string().optional().default(''),
      usageNotes: z.string().optional().default(''),
      pageReference: z.number().int().min(1).optional(),
    })
  ),
  keyConcepts: z.array(
    z.object({
      concept: z.string(),
      relatedConcepts: z.array(z.string()).default([]),
      description: z.string(),
      pageReference: z.number().int().min(1).optional(),
    })
  ),
  importantFacts: z
    .array(
      z.object({
        fact: z.string(),
        pageReference: z.number().int().min(1).optional(),
      })
    )
    .default([]),
  examOrientedTopics: z
    .array(
      z.object({
        topic: z.string(),
        reason: z.string(),
        pageReference: z.number().int().min(1).optional(),
      })
    )
    .default([]),
});

const chunkAnalysisSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    chunkSummary: { type: Type.STRING },
    chapters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          chapterNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          startPage: { type: Type.INTEGER },
          endPage: { type: Type.INTEGER },
          keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['chapterNumber', 'title', 'summary', 'startPage', 'endPage', 'keyPoints'],
      },
    },
    topics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
          chapterTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          importance: { type: Type.STRING },
          importanceScore: { type: Type.INTEGER },
          pageReferences: { type: Type.ARRAY, items: { type: Type.INTEGER } },
          relatedTopicNames: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['name', 'chapterTitle', 'summary', 'importance', 'importanceScore', 'pageReferences'],
      },
    },
    definitions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          definition: { type: Type.STRING },
          context: { type: Type.STRING },
          pageReference: { type: Type.INTEGER },
        },
        required: ['term', 'definition'],
      },
    },
    formulas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          expression: { type: Type.STRING },
          variables: { type: Type.STRING },
          usageNotes: { type: Type.STRING },
          pageReference: { type: Type.INTEGER },
        },
        required: ['name', 'expression'],
      },
    },
    keyConcepts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          concept: { type: Type.STRING },
          relatedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          description: { type: Type.STRING },
          pageReference: { type: Type.INTEGER },
        },
        required: ['concept', 'description'],
      },
    },
    importantFacts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fact: { type: Type.STRING },
          pageReference: { type: Type.INTEGER },
        },
        required: ['fact'],
      },
    },
    examOrientedTopics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          reason: { type: Type.STRING },
          pageReference: { type: Type.INTEGER },
        },
        required: ['topic', 'reason'],
      },
    },
  },
  required: [
    'chunkSummary',
    'chapters',
    'topics',
    'definitions',
    'formulas',
    'keyConcepts',
    'importantFacts',
    'examOrientedTopics',
  ],
};

const synthesisZod = z.object({
  overallSummary: z.string(),
  repeatedTopics: z.array(
    z.object({
      topic: z.string(),
      occurrences: z.number().int().min(1),
      documentTitles: z.array(z.string()),
      notes: z.string(),
    })
  ),
  overlappingConcepts: z.array(
    z.object({
      topic: z.string(),
      occurrences: z.number().int().min(1),
      documentTitles: z.array(z.string()),
      notes: z.string(),
    })
  ),
});

const synthesisSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallSummary: { type: Type.STRING },
    repeatedTopics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          occurrences: { type: Type.INTEGER },
          documentTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
          notes: { type: Type.STRING },
        },
        required: ['topic', 'occurrences', 'documentTitles', 'notes'],
      },
    },
    overlappingConcepts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          occurrences: { type: Type.INTEGER },
          documentTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
          notes: { type: Type.STRING },
        },
        required: ['topic', 'occurrences', 'documentTitles', 'notes'],
      },
    },
  },
  required: ['overallSummary', 'repeatedTopics', 'overlappingConcepts'],
};

const activeAnalysisIds = new Set<string>();

export function enqueueAnalysisJob(
  analysisId: string,
  documentIds: string[],
  userId: string,
  accessToken?: string
): void {
  if (activeAnalysisIds.has(analysisId)) return;
  activeAnalysisIds.add(analysisId);

  void (async () => {
    const db = getDbClient(accessToken);
    try {
      await db
        .from('document_analysis')
        .update({
          status: 'processing',
          progress: 5,
          current_phase: 'Verifying document extraction status...',
        })
        .eq('id', analysisId);

      // Ensure all selected documents have completed extraction
      for (const docId of documentIds) {
        const { data: docCheck } = await db
          .from('documents')
          .select('id,extraction_status')
          .eq('id', docId)
          .single();
        if (docCheck && docCheck.extraction_status !== 'extracted') {
          await enqueueDocumentExtraction(docId, accessToken);
        }
      }

      const { data: docsRaw, error: docsErr } = await db
        .from('documents')
        .select('*')
        .in('id', documentIds);

      if (docsErr || !docsRaw || docsRaw.length === 0) {
        throw new Error('Selected PDF documents could not be retrieved.');
      }

      const docs = docsRaw as StudyDocumentRow[];
      const docChunks: Array<{
        docId: string;
        docTitle: string;
        chunkIndex: number;
        startPage: number;
        endPage: number;
        pageNumbers: number[];
        text: string;
      }> = [];

      let totalPages = 0;
      const failedPagesTracker = new Set<number>();

      for (const doc of docs) {
        totalPages += doc.page_count || doc.pages_json?.length || 0;
        if (doc.extraction_status !== 'extracted' || !doc.pages_json?.length) {
          throw new Error(`Document "${doc.title}" has no extracted pages available.`);
        }
        for (const fp of doc.failed_pages || []) {
          failedPagesTracker.add(fp);
        }

        await db.from('documents').update({ analysis_status: 'analyzing' }).eq('id', doc.id);

        const chunks = buildPageChunks(doc.pages_json, 12000);
        for (const c of chunks) {
          docChunks.push({
            docId: doc.id,
            docTitle: doc.title,
            ...c,
          });
        }
      }

      await db
        .from('document_analysis')
        .update({
          chunks_total: docChunks.length,
          total_pages: totalPages,
          progress: 12,
          current_phase: `Processing ${docChunks.length} page chunk(s) via Gemini AI...`,
        })
        .eq('id', analysisId);

      const allDefinitions: Array<z.infer<typeof chunkAnalysisZod>['definitions'][number] & { documentId: string; documentTitle: string }> = [];
      const allFormulas: Array<z.infer<typeof chunkAnalysisZod>['formulas'][number] & { documentId: string; documentTitle: string }> = [];
      const allKeyConcepts: Array<z.infer<typeof chunkAnalysisZod>['keyConcepts'][number] & { documentId: string; documentTitle: string }> = [];
      const allImportantFacts: Array<z.infer<typeof chunkAnalysisZod>['importantFacts'][number] & { documentId: string; documentTitle: string }> = [];
      const allExamTopics: Array<z.infer<typeof chunkAnalysisZod>['examOrientedTopics'][number] & { documentId: string; documentTitle: string }> = [];
      const rawChapters: Array<z.infer<typeof chunkAnalysisZod>['chapters'][number] & { documentId: string; documentTitle: string }> = [];
      const rawTopics: Array<z.infer<typeof chunkAnalysisZod>['topics'][number] & { documentId: string; documentTitle: string }> = [];
      const chunkSummaries: Array<{ docTitle: string; range: string; summary: string }> = [];
      const coveredPageKeys = new Set<string>();
      let failedChunks = 0;

      for (let i = 0; i < docChunks.length; i++) {
        const chunk = docChunks[i];
        await db
          .from('document_analysis')
          .update({
            current_phase: `Analyzing "${chunk.docTitle}" (pp. ${chunk.startPage}–${chunk.endPage}, chunk ${i + 1}/${docChunks.length})`,
          })
          .eq('id', analysisId);

        try {
          const parsed = await generateStructuredJson({
            prompt: buildChunkAnalysisPrompt(chunk.docTitle, chunk.startPage, chunk.endPage, chunk.text),
            systemInstruction: SYSTEM_PROMPTS.CURRICULUM_ANALYST,
            responseSchema: chunkAnalysisSchema,
            validator: chunkAnalysisZod,
            temperature: 0.15,
          });

          chunkSummaries.push({
            docTitle: chunk.docTitle,
            range: `pp. ${chunk.startPage}-${chunk.endPage}`,
            summary: parsed.chunkSummary,
          });

          chunk.pageNumbers.forEach((p) => coveredPageKeys.add(`${chunk.docId}:${p}`));
          parsed.chapters.forEach((c) => rawChapters.push({ ...c, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.topics.forEach((t) => rawTopics.push({ ...t, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.definitions.forEach((d) => allDefinitions.push({ ...d, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.formulas.forEach((f) => allFormulas.push({ ...f, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.keyConcepts.forEach((k) => allKeyConcepts.push({ ...k, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.importantFacts.forEach((f) => allImportantFacts.push({ ...f, documentId: chunk.docId, documentTitle: chunk.docTitle }));
          parsed.examOrientedTopics.forEach((e) => allExamTopics.push({ ...e, documentId: chunk.docId, documentTitle: chunk.docTitle }));
        } catch (chunkErr) {
          failedChunks++;
          chunk.pageNumbers.forEach((p) => failedPagesTracker.add(p));
          logger.warn(
            { analysisId, chunkIndex: i, err: (chunkErr as Error)?.message },
            'Chunk analysis failed; recording partial page coverage'
          );
        }

        const pct = 15 + Math.round(((i + 1) / docChunks.length) * 68);
        await db
          .from('document_analysis')
          .update({
            chunks_completed: i + 1,
            pages_processed: coveredPageKeys.size,
            progress: pct,
          })
          .eq('id', analysisId);
      }

      if (chunkSummaries.length === 0) {
        throw new Error('All document chunks failed AI analysis.');
      }

      await db
        .from('document_analysis')
        .update({
          progress: 86,
          current_phase: 'Saving chapters & topic hierarchy in PostgreSQL...',
        })
        .eq('id', analysisId);

      // Merge & store chapters
      const mergedChapters = new Map<string, (typeof rawChapters)[number]>();
      for (const ch of rawChapters) {
        const key = `${ch.documentId}::${ch.title.trim().toLowerCase()}`;
        const existing = mergedChapters.get(key);
        if (!existing) {
          mergedChapters.set(key, { ...ch });
        } else {
          existing.startPage = Math.min(existing.startPage, ch.startPage);
          existing.endPage = Math.max(existing.endPage, ch.endPage);
          existing.summary = `${existing.summary} ${ch.summary}`.trim().slice(0, 1200);
          existing.keyPoints = Array.from(new Set([...existing.keyPoints, ...ch.keyPoints])).slice(0, 12);
        }
      }

      await db.from('chapters').delete().eq('analysis_id', analysisId);
      await db.from('topics').delete().eq('analysis_id', analysisId);

      const orderedChapters = Array.from(mergedChapters.values()).sort(
        (a, b) => a.startPage - b.startPage
      );

      let savedChapters: Array<{ id: string; document_id: string; title: string }> = [];
      if (orderedChapters.length > 0) {
        const { data: chRows, error: chErr } = await db
          .from('chapters')
          .insert(
            orderedChapters.map((ch, idx) => ({
              user_id: userId,
              document_id: ch.documentId,
              analysis_id: analysisId,
              chapter_number: ch.chapterNumber || idx + 1,
              title: ch.title,
              summary: ch.summary,
              start_page: ch.startPage,
              end_page: Math.max(ch.startPage, ch.endPage),
              key_points: ch.keyPoints,
              source_document_title: ch.documentTitle,
            }))
          )
          .select('id,document_id,title');

        if (chErr) throw new Error(chErr.message);
        savedChapters = (chRows || []) as typeof savedChapters;
      }

      const chapterLookup = new Map<string, string>();
      savedChapters.forEach((c) => {
        chapterLookup.set(`${c.document_id}::${c.title.trim().toLowerCase()}`, c.id);
      });

      // Aggregate topics & detect repetitions
      const topicAgg = new Map<
        string,
        (typeof rawTopics)[number] & { repCount: number; pageSet: Set<number>; subSet: Set<string> }
      >();
      const globalOcc = new Map<string, { count: number; docs: Set<string> }>();

      for (const tp of rawTopics) {
        const norm = tp.name.trim().toLowerCase();
        const g = globalOcc.get(norm) || { count: 0, docs: new Set<string>() };
        g.count++;
        g.docs.add(tp.documentTitle);
        globalOcc.set(norm, g);

        const docKey = `${tp.documentId}::${norm}`;
        const existing = topicAgg.get(docKey);
        if (!existing) {
          topicAgg.set(docKey, {
            ...tp,
            repCount: 1,
            pageSet: new Set(tp.pageReferences),
            subSet: new Set(tp.subtopics),
          });
        } else {
          existing.repCount++;
          existing.importanceScore = Math.max(existing.importanceScore, tp.importanceScore);
          tp.pageReferences.forEach((p) => existing.pageSet.add(p));
          tp.subtopics.forEach((s) => existing.subSet.add(s));
          existing.relatedTopicNames = Array.from(
            new Set([...existing.relatedTopicNames, ...tp.relatedTopicNames])
          );
        }
      }

      const topicInserts = Array.from(topicAgg.values()).map((tp) => {
        const globalInfo = globalOcc.get(tp.name.trim().toLowerCase());
        const totalOcc = globalInfo?.count || tp.repCount;
        const chId = chapterLookup.get(`${tp.documentId}::${tp.chapterTitle.trim().toLowerCase()}`) || null;
        return {
          user_id: userId,
          document_id: tp.documentId,
          analysis_id: analysisId,
          chapter_id: chId,
          chapter_title: tp.chapterTitle,
          name: tp.name,
          subtopics: Array.from(tp.subSet).slice(0, 10),
          summary: tp.summary,
          importance: tp.importance,
          importance_score: Math.min(100, Math.round(tp.importanceScore + (totalOcc > 1 ? 8 : 0))),
          is_repeated: totalOcc > 1,
          repetition_count: totalOcc,
          page_references: Array.from(tp.pageSet).sort((a, b) => a - b),
          related_topic_names: tp.relatedTopicNames.slice(0, 8),
          source_document_title: tp.documentTitle,
        };
      });

      if (topicInserts.length > 0) {
        const { error: tpErr } = await db.from('topics').insert(topicInserts);
        if (tpErr) throw new Error(tpErr.message);
      }

      // Synthesis pass
      await db
        .from('document_analysis')
        .update({
          progress: 93,
          current_phase: 'Generating executive summary & cross-document insights...',
        })
        .eq('id', analysisId);

      const synthesis = await generateStructuredJson({
        prompt: buildSynthesisPrompt(
          docs.length,
          chunkSummaries,
          Array.from(globalOcc.entries()).map(([name, info]) => ({
            name,
            count: info.count,
            docs: Array.from(info.docs),
          }))
        ),
        systemInstruction: SYSTEM_PROMPTS.SYNTHESIS_ANALYST,
        responseSchema: synthesisSchema,
        validator: synthesisZod,
        temperature: 0.2,
      });

      const failedPagesArr = Array.from(failedPagesTracker).sort((a, b) => a - b);
      const coveragePct =
        totalPages > 0 ? Math.round((coveredPageKeys.size / totalPages) * 10000) / 100 : 0;
      const finalStatus =
        failedChunks > 0 || failedPagesArr.length > 0 ? 'partial' : 'completed';

      await db
        .from('document_analysis')
        .update({
          status: finalStatus,
          progress: 100,
          current_phase:
            finalStatus === 'completed'
              ? 'Complete analysis verified across all pages.'
              : `Partial analysis completed (${coveredPageKeys.size}/${totalPages} pages covered; ${failedPagesArr.length} page(s) failed).`,
          pages_processed: coveredPageKeys.size,
          failed_pages: failedPagesArr,
          page_coverage: coveragePct,
          summary: synthesis.overallSummary,
          definitions: Array.from(new Map(allDefinitions.map((d) => [d.term.toLowerCase(), d])).values()),
          formulas: Array.from(new Map(allFormulas.map((f) => [f.name.toLowerCase(), f])).values()),
          key_concepts: Array.from(new Map(allKeyConcepts.map((c) => [c.concept.toLowerCase(), c])).values()),
          important_facts: allImportantFacts.slice(0, 40),
          exam_oriented_topics: Array.from(new Map(allExamTopics.map((e) => [e.topic.toLowerCase(), e])).values()),
          repeated_topics: synthesis.repeatedTopics,
          overlapping_concepts: synthesis.overlappingConcepts,
        })
        .eq('id', analysisId);

      await db.from('documents').update({ analysis_status: 'completed' }).in('id', documentIds);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document analysis failed';
      logger.error({ analysisId, err: msg }, 'Gemini document analysis failed');
      await db
        .from('document_analysis')
        .update({
          status: 'failed',
          current_phase: 'Analysis failed',
          error_message: msg,
        })
        .eq('id', analysisId);
      await db.from('documents').update({ analysis_status: 'failed' }).in('id', documentIds);
    } finally {
      activeAnalysisIds.delete(analysisId);
    }
  })();
}
