import { z } from 'zod';

export const startPracticeSchema = z.object({
  mcqSetId: z.string().uuid().optional(),
  questionIds: z.array(z.string().uuid()).optional(),
  title: z.string().trim().max(160).optional(),
  durationMinutes: z.coerce.number().int().min(1).max(240).optional(),
});

export const saveAnswersSchema = z.object({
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
