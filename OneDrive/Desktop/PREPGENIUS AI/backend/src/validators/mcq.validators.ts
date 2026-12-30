import { z } from 'zod';

export const generateMcqSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  subject: z.string().trim().max(100).optional(),
  documentIds: z.array(z.string().uuid('Invalid document UUID')).min(1).max(10),
  chapterIds: z.array(z.string().uuid()).optional().default([]),
  topicNames: z.array(z.string().trim().min(1)).optional().default([]),
  customTopics: z.array(z.string().trim().min(1)).optional().default([]),
  coverageMode: z
    .enum(['complete', 'chapters', 'important_topics', 'selected_pdfs', 'custom_topics'])
    .default('complete'),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed', 'easy', 'medium', 'hard', 'mixed']).default('Mixed'),
  questionTypes: z
    .array(z.enum(['conceptual', 'definition', 'formula', 'application', 'numerical']))
    .min(1)
    .default(['conceptual', 'application']),
  requestedCount: z.coerce.number().int().min(1).max(100).default(10),
});

export const updateQuestionSchema = z.object({
  question: z.string().trim().min(8),
  options: z.array(z.string().trim().min(1)).length(4),
  correctAnswerIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(5),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'easy', 'medium', 'hard']),
  chapter: z.string().trim().min(1),
  topic: z.string().trim().min(1).optional(),
  sourcePage: z.number().int().min(1).nullable().optional(),
});

export const saveQuestionSchema = z.object({
  notes: z.string().trim().max(500).optional().default(''),
  tags: z.array(z.string().trim().max(40)).optional().default([]),
});
