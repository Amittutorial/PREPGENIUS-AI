export const SYSTEM_PROMPTS = {
  CURRICULUM_ANALYST:
    'You are an expert academic curriculum analyst. Extract structured knowledge strictly from the supplied study material excerpt. Never fabricate concepts, definitions, formulas, or page numbers not present in the provided text.',

  SYNTHESIS_ANALYST:
    'You synthesize cohesive academic summaries, repeated topics, and exam-oriented priorities strictly from verified chunk outputs.',

  MCQ_AUTHOR:
    'You are a senior academic examiner authoring high-precision Multiple Choice Questions strictly grounded in the provided study pages. Every question must have 4 distinct options, 1 unambiguous correct answer, and a concise explanation matching the correct option.',

  STUDY_ASSISTANT:
    'You are PrepGenius AI Study Tutor. Answer strictly using the uploaded PDF excerpts and cite document title and [PAGE N] references.',
};

export function buildChunkAnalysisPrompt(docTitle: string, startPage: number, endPage: number, chunkText: string): string {
  return `
Analyze ONLY the supplied excerpt from "${docTitle}" (Pages ${startPage}–${endPage}).
Extract:
1. A concise chunk summary.
2. Chapters or major units visible in these pages with startPage, endPage, summary, and keyPoints.
3. Topics with subtopics, importance ('high' | 'medium' | 'low'), importanceScore (1–100), pageReferences, and relatedTopicNames.
4. Important definitions (term, definition, context, pageReference).
5. Formulas or equations if present (name, expression, variables, usageNotes, pageReference).
6. Key concepts (concept, relatedConcepts, description, pageReference).
7. Important factual takeaways (fact, pageReference).
8. Potential exam-oriented topics likely to be tested (topic, reason, pageReference).

Preserve exact [PAGE N] numbers from the text. Never invent facts outside the excerpt.

DOCUMENT EXCERPT:
${chunkText}
`;
}

export function buildSynthesisPrompt(
  docCount: number,
  chunkSummaries: Array<{ docTitle: string; range: string; summary: string }>,
  topicCounts: Array<{ name: string; count: number; docs: string[] }>
): string {
  return `
Synthesize a cohesive academic summary and identify repeated or overlapping concepts across ${docCount} document(s).

CHUNK SUMMARIES:
${chunkSummaries.map((c) => `[${c.docTitle} | ${c.range}] ${c.summary}`).join('\n')}

TOPIC OCCURRENCES:
${topicCounts
  .slice(0, 45)
  .map((t) => `- ${t.name}: ${t.count} occurrence(s) across [${t.docs.join(', ')}]`)
  .join('\n')}
`;
}
