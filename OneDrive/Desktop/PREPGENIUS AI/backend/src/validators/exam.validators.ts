import { z } from 'zod';

export const createExamSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(1).max(100),
  documentIds: z.array(z.string().uuid()).optional().default([]),
  chapterIds: z.array(z.string().uuid()).optional().default([]),
  mcqSetId: z.string().uuid().optional(),
  questionCount: z.coerce.number().int().min(1).max(100),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Mixed', 'easy', 'medium', 'hard', 'mixed']).default('Mixed'),
  durationMinutes: z.coerce.number().int().min(1).max(360).default(30),
  negativeMarking: z.coerce.number().min(0).max(2).default(0),
  passingPercentage: z.coerce.number().min(1).max(100).default(50),
  instructions: z.string().trim().max(1000).optional(),
});

export const submitExamSchema = z.object({
  attemptId: z.string().uuid().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        selectedIndex: z.number().int().min(0).max(3).nullable(),
        isMarkedForReview: z.boolean().default(false),
      })
    )
    .default([]),
  timeTakenSeconds: z.coerce.number().int().min(0).optional(),
});
