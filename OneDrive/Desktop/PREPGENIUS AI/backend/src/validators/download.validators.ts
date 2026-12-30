import { z } from 'zod';

export const paperSettingsSchema = z.object({
  title: z.string().trim().min(1).max(180),
  subject: z.string().trim().max(100).default('General'),
  studentName: z.string().trim().max(120).optional().default(''),
  examDate: z.string().trim().max(60).optional().default(''),
  duration: z.string().trim().max(60).optional().default('60 mins'),
  maxMarks: z.string().trim().max(40).optional().default(''),
  instructions: z.string().trim().max(1000).optional().default(''),
  includePageNumbers: z.boolean().default(true),
  headerText: z.string().trim().max(120).optional().default('PrepGenius AI'),
  footerText: z.string().trim().max(120).optional().default('Upload. Understand. Practice. Achieve.'),
});

export const createDownloadSchema = z.object({
  sourceType: z.enum(['mcq_set', 'examination', 'attempt_results']),
  sourceId: z.string().uuid('Invalid source UUID'),
  format: z.enum(['questions_pdf', 'answer_key_pdf', 'explanations_pdf', 'docx', 'exam_paper_pdf']),
  settings: paperSettingsSchema,
});

export const createPdfDownloadSchema = z.object({
  sourceType: z.enum(['mcq_set', 'examination', 'attempt_results']),
  sourceId: z.string().uuid('Invalid source UUID'),
  format: z
    .enum(['questions_pdf', 'answer_key_pdf', 'explanations_pdf', 'exam_paper_pdf'])
    .default('explanations_pdf'),
  settings: paperSettingsSchema,
});

export const createDocxDownloadSchema = z.object({
  sourceType: z.enum(['mcq_set', 'examination', 'attempt_results']),
  sourceId: z.string().uuid('Invalid source UUID'),
  settings: paperSettingsSchema,
});
