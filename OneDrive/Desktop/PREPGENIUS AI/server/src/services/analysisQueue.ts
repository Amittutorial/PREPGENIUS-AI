import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { Types } from 'mongoose';
import { StudyDocument } from '../models/Document.js';
import { DocumentAnalysis } from '../models/DocumentAnalysis.js';
import { Chapter } from '../models/Chapter.js';
import { Topic } from '../models/Topic.js';
import { Notification } from '../models/Notification.js';
import { buildPageChunks, extractPdfPagesWithOcr } from './pdfService.js';
import { generateStructuredJson } from './geminiService.js';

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
  },
  required: ['chunkSummary', 'chapters', 'topics', 'definitions', 'formulas', 'keyConcepts'],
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

const activeExtractions = new Map<string, Promise<void>>();
const activeAnalyses = new Set<string>();

export function enqueueDocumentExtraction(documentId: string): Promise<void> {
  const existing = activeExtractions.get(documentId);
  if (existing) return existing;

  const job = (async () => {
    try {
      const doc = await StudyDocument.findById(documentId);
      if (!doc) return;

      await StudyDocument.findByIdAndUpdate(documentId, {
        extractionStatus: 'extracting',
        processingProgress: 5,
        processingMessage: 'Inspecting PDF structure...',
        errorMessage: '',
      });

      const result = await extractPdfPagesWithOcr(doc.filePath, async (progress, message, phase) => {
        await StudyDocument.findByIdAndUpdate(documentId, {
          extractionStatus: phase,
          processingProgress: progress,
          processingMessage: message,
        });
      });

      if (result.pageCount === 0 || result.extractionMode === 'none') {
        await StudyDocument.findByIdAndUpdate(documentId, {
          pageCount: result.pageCount,
          extractionStatus: 'failed',
          processingProgress: 0,
          processingMessage: 'No readable text or OCR content could be extracted.',
          errorMessage: 'The uploaded PDF appears empty or unreadable.',
        });
        return;
      }

      await StudyDocument.findByIdAndUpdate(documentId, {
        pageCount: result.pageCount,
        pages: result.pages,
        extractionMode: result.extractionMode,
        ocrPagesCount: result.ocrPagesCount,
        pageCoverage: result.pageCoverage,
        extractionStatus: 'extracted',
        processingProgress: 100,
        processingMessage: `Extracted ${result.pageCount} pages (${result.pageCoverage}% coverage${
          result.ocrPagesCount > 0 ? `, ${result.ocrPagesCount} via OCR` : ''
        }).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF extraction failed';
      await StudyDocument.findByIdAndUpdate(documentId, {
        extractionStatus: 'failed',
        processingProgress: 0,
        processingMessage: 'Extraction failed',
        errorMessage: msg,
      });
    } finally {
      activeExtractions.delete(documentId);
    }
  })();

  activeExtractions.set(documentId, job);
  return job;
}

export function enqueueAnalysisJob(analysisId: string): void {
  if (activeAnalyses.has(analysisId)) return;
  activeAnalyses.add(analysisId);

  void (async () => {
    try {
      const analysis = await DocumentAnalysis.findById(analysisId);
      if (!analysis) return;

      await DocumentAnalysis.findByIdAndUpdate(analysisId, {
        status: 'processing',
        progress: 5,
        currentPhase: 'Preparing documents for chunked analysis...',
      });

      // Ensure all documents are extracted first
      for (const docId of analysis.documentIds) {
        const doc = await StudyDocument.findById(docId);
        if (!doc) continue;
        if (doc.extractionStatus !== 'extracted') {
          await enqueueDocumentExtraction(docId.toString());
        }
      }

      const docs = await StudyDocument.find({ _id: { $in: analysis.documentIds } }).select('+pages');
      if (docs.length === 0) {
        throw new Error('Selected PDF documents could not be found.');
      }

      const docChunks: Array<{
        docId: Types.ObjectId;
        docTitle: string;
        chunkIndex: number;
        startPage: number;
        endPage: number;
        pageNumbers: number[];
        text: string;
      }> = [];

      let totalPages = 0;
      for (const doc of docs) {
        totalPages += doc.pageCount || doc.pages.length;
        if (doc.extractionStatus !== 'extracted' || doc.pages.length === 0) {
          throw new Error(`Document "${doc.title}" has no extracted text to analyze.`);
        }
        await StudyDocument.findByIdAndUpdate(doc._id, {
          analysisStatus: 'analyzing',
        });
        const chunks = buildPageChunks(doc.pages, 12000);
        for (const ch of chunks) {
          docChunks.push({
            docId: doc._id as Types.ObjectId,
            docTitle: doc.title,
            ...ch,
          });
        }
      }

      await DocumentAnalysis.findByIdAndUpdate(analysisId, {
        chunksTotal: docChunks.length,
        totalPages,
        progress: 12,
        currentPhase: `Analyzing ${docChunks.length} page chunk(s) with Gemini AI...`,
      });

      const allDefinitions: Array<z.infer<typeof chunkAnalysisZod>['definitions'][number] & { documentId: Types.ObjectId; documentTitle: string }> = [];
      const allFormulas: Array<z.infer<typeof chunkAnalysisZod>['formulas'][number] & { documentId: Types.ObjectId; documentTitle: string }> = [];
      const allKeyConcepts: Array<z.infer<typeof chunkAnalysisZod>['keyConcepts'][number] & { documentId: Types.ObjectId; documentTitle: string }> = [];
      const rawChapters: Array<z.infer<typeof chunkAnalysisZod>['chapters'][number] & { documentId: Types.ObjectId; documentTitle: string }> = [];
      const rawTopics: Array<z.infer<typeof chunkAnalysisZod>['topics'][number] & { documentId: Types.ObjectId; documentTitle: string }> = [];
      const chunkSummaries: Array<{ docTitle: string; range: string; summary: string }> = [];
      const coveredPagesSet = new Set<string>();

      for (let i = 0; i < docChunks.length; i++) {
        const chunk = docChunks[i];
        await DocumentAnalysis.findByIdAndUpdate(analysisId, {
          currentPhase: `Analyzing "${chunk.docTitle}" (Pages ${chunk.startPage}–${chunk.endPage}, chunk ${i + 1}/${docChunks.length})...`,
        });

        const prompt = `
You are an expert academic curriculum analyst. Analyze ONLY the supplied text excerpt from "${chunk.docTitle}" (Pages ${chunk.startPage}–${chunk.endPage}).
Extract every chapter/section visible, key topics with importance score (1-100), exact definitions, formulas/equations (if any appear), and key concepts with related concepts.
Preserve accurate [PAGE N] references from the excerpt. Do NOT invent content that does not appear in the excerpt.

DOCUMENT EXCERPT:
${chunk.text}
`;

        const parsed = await generateStructuredJson({
          prompt,
          systemInstruction:
            'You extract structured academic knowledge from study PDF excerpts strictly grounded in the provided pages.',
          responseSchema: chunkAnalysisSchema,
          validator: chunkAnalysisZod,
          temperature: 0.15,
        });

        chunkSummaries.push({
          docTitle: chunk.docTitle,
          range: `pp. ${chunk.startPage}-${chunk.endPage}`,
          summary: parsed.chunkSummary,
        });

        for (const pNum of chunk.pageNumbers) {
          coveredPagesSet.add(`${chunk.docId.toString()}:${pNum}`);
        }

        for (const ch of parsed.chapters) {
          rawChapters.push({ ...ch, documentId: chunk.docId, documentTitle: chunk.docTitle });
        }
        for (const tp of parsed.topics) {
          rawTopics.push({ ...tp, documentId: chunk.docId, documentTitle: chunk.docTitle });
        }
        for (const def of parsed.definitions) {
          allDefinitions.push({ ...def, documentId: chunk.docId, documentTitle: chunk.docTitle });
        }
        for (const form of parsed.formulas) {
          allFormulas.push({ ...form, documentId: chunk.docId, documentTitle: chunk.docTitle });
        }
        for (const kc of parsed.keyConcepts) {
          allKeyConcepts.push({ ...kc, documentId: chunk.docId, documentTitle: chunk.docTitle });
        }

        const chunkPct = 15 + Math.round(((i + 1) / docChunks.length) * 65);
        await DocumentAnalysis.findByIdAndUpdate(analysisId, {
          chunksCompleted: i + 1,
          pagesProcessed: coveredPagesSet.size,
          progress: chunkPct,
        });
      }

      // Deduplicate & merge chapters per document
      await DocumentAnalysis.findByIdAndUpdate(analysisId, {
        progress: 85,
        currentPhase: 'Organizing chapter hierarchy & merging cross-document topics...',
      });

      const mergedChaptersMap = new Map<string, (typeof rawChapters)[number]>();
      for (const ch of rawChapters) {
        const key = `${ch.documentId.toString()}::${ch.title.trim().toLowerCase()}`;
        const existing = mergedChaptersMap.get(key);
        if (!existing) {
          mergedChaptersMap.set(key, { ...ch });
        } else {
          existing.startPage = Math.min(existing.startPage, ch.startPage);
          existing.endPage = Math.max(existing.endPage, ch.endPage);
          existing.summary = `${existing.summary} ${ch.summary}`.trim().slice(0, 1000);
          existing.keyPoints = Array.from(new Set([...existing.keyPoints, ...ch.keyPoints])).slice(0, 10);
        }
      }

      // Remove prior chapters/topics for same analysisId (safe idempotency)
      await Chapter.deleteMany({ analysisId: analysis._id });
      await Topic.deleteMany({ analysisId: analysis._id });

      const chapterList = Array.from(mergedChaptersMap.values()).sort(
        (a, b) => a.startPage - b.startPage
      );
      const savedChapters = await Chapter.insertMany(
        chapterList.map((ch, idx) => ({
          userId: analysis.userId,
          documentId: ch.documentId,
          analysisId: analysis._id,
          chapterNumber: ch.chapterNumber || idx + 1,
          title: ch.title,
          summary: ch.summary,
          startPage: ch.startPage,
          endPage: ch.endPage,
          keyPoints: ch.keyPoints,
          sourceDocumentTitle: ch.documentTitle,
        }))
      );

      // Map chapter title -> saved Chapter _id
      const chapterIdLookup = new Map<string, Types.ObjectId>();
      for (const ch of savedChapters) {
        chapterIdLookup.set(
          `${ch.documentId.toString()}::${ch.title.trim().toLowerCase()}`,
          ch._id as Types.ObjectId
        );
      }

      // Aggregate topics & track repetition counts
      const topicAggMap = new Map<
        string,
        (typeof rawTopics)[number] & { repetitionCount: number; docSet: Set<string>; pageSet: Set<number> }
      >();
      const globalTopicOccurrences = new Map<string, { count: number; docs: Set<string> }>();

      for (const tp of rawTopics) {
        const normName = tp.name.trim().toLowerCase();
        const globalEntry = globalTopicOccurrences.get(normName) || { count: 0, docs: new Set<string>() };
        globalEntry.count += 1;
        globalEntry.docs.add(tp.documentTitle);
        globalTopicOccurrences.set(normName, globalEntry);

        const docKey = `${tp.documentId.toString()}::${normName}`;
        const existing = topicAggMap.get(docKey);
        if (!existing) {
          topicAggMap.set(docKey, {
            ...tp,
            repetitionCount: 1,
            docSet: new Set([tp.documentTitle]),
            pageSet: new Set(tp.pageReferences),
          });
        } else {
          existing.repetitionCount += 1;
          existing.importanceScore = Math.max(existing.importanceScore, tp.importanceScore);
          tp.pageReferences.forEach((p) => existing.pageSet.add(p));
          existing.relatedTopicNames = Array.from(
            new Set([...existing.relatedTopicNames, ...tp.relatedTopicNames])
          );
        }
      }

      const topicDocsToInsert = Array.from(topicAggMap.values()).map((tp) => {
        const globalStats = globalTopicOccurrences.get(tp.name.trim().toLowerCase());
        const totalOcc = globalStats?.count || tp.repetitionCount;
        const chKey = `${tp.documentId.toString()}::${tp.chapterTitle.trim().toLowerCase()}`;
        return {
          userId: analysis.userId,
          documentId: tp.documentId,
          analysisId: analysis._id,
          chapterId: chapterIdLookup.get(chKey),
          chapterTitle: tp.chapterTitle,
          name: tp.name,
          summary: tp.summary,
          importance: tp.importance,
          importanceScore: Math.min(100, Math.round(tp.importanceScore + (totalOcc > 1 ? 8 : 0))),
          isRepeated: totalOcc > 1,
          repetitionCount: totalOcc,
          pageReferences: Array.from(tp.pageSet).sort((a, b) => a - b),
          relatedTopicNames: tp.relatedTopicNames.slice(0, 8),
          sourceDocumentTitle: tp.documentTitle,
        };
      });

      if (topicDocsToInsert.length > 0) {
        await Topic.insertMany(topicDocsToInsert);
      }

      // Synthesis pass with Gemini for overall summary, repeated topics & cross-PDF overlaps
      await DocumentAnalysis.findByIdAndUpdate(analysisId, {
        progress: 92,
        currentPhase: 'Generating unified summary & cross-document topic index...',
      });

      const synthesisPrompt = `
Synthesize a cohesive academic overview from these chunk summaries and topic occurrences across ${docs.length} document(s).
Highlight repeated topics and concepts that overlap across multiple sections or PDFs.

CHUNK SUMMARIES:
${chunkSummaries.map((c) => `[${c.docTitle} | ${c.range}] ${c.summary}`).join('\n')}

TOPIC OCCURRENCE COUNTS:
${Array.from(globalTopicOccurrences.entries())
  .slice(0, 40)
  .map(([name, info]) => `- ${name}: ${info.count} occurrence(s) across [${Array.from(info.docs).join(', ')}]`)
  .join('\n')}
`;

      const synthesis = await generateStructuredJson({
        prompt: synthesisPrompt,
        systemInstruction: 'Synthesize accurate study summaries and highlight repeated/overlapping topics.',
        responseSchema: synthesisSchema,
        validator: synthesisZod,
        temperature: 0.2,
      });

      // Deduplicate definitions, formulas, keyConcepts
      const dedupedDefs = Array.from(
        new Map(allDefinitions.map((d) => [d.term.trim().toLowerCase(), d])).values()
      );
      const dedupedFormulas = Array.from(
        new Map(allFormulas.map((f) => [f.name.trim().toLowerCase(), f])).values()
      );
      const dedupedConcepts = Array.from(
        new Map(allKeyConcepts.map((c) => [c.concept.trim().toLowerCase(), c])).values()
      );

      await DocumentAnalysis.findByIdAndUpdate(analysisId, {
        status: 'completed',
        progress: 100,
        currentPhase: 'Analysis completed and verified.',
        summary: synthesis.overallSummary,
        definitions: dedupedDefs,
        formulas: dedupedFormulas,
        keyConcepts: dedupedConcepts,
        repeatedTopics: synthesis.repeatedTopics,
        overlappingConcepts: synthesis.overlappingConcepts,
      });

      await StudyDocument.updateMany(
        { _id: { $in: analysis.documentIds } },
        { analysisStatus: 'completed' }
      );

      await Notification.create({
        userId: analysis.userId,
        type: 'success',
        title: 'AI Document Analysis Complete',
        message: `"${analysis.title}" analyzed across ${totalPages} page(s): ${savedChapters.length} chapters & ${topicDocsToInsert.length} topics extracted.`,
        link: `/dashboard/analysis?id=${analysisId}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document analysis failed';
      const failedAnalysis = await DocumentAnalysis.findByIdAndUpdate(
        analysisId,
        {
          status: 'failed',
          currentPhase: 'Analysis encountered an error',
          errorMessage: msg,
        },
        { new: true }
      );

      if (failedAnalysis) {
        await StudyDocument.updateMany(
          { _id: { $in: failedAnalysis.documentIds } },
          { analysisStatus: 'failed' }
        );
        await Notification.create({
          userId: failedAnalysis.userId,
          type: 'error',
          title: 'AI Analysis Failed',
          message: msg,
          link: `/dashboard/analysis?id=${analysisId}`,
        });
      }
    } finally {
      activeAnalyses.delete(analysisId);
    }
  })();
}
