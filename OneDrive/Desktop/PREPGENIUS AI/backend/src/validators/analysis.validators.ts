import { z } from 'zod';

export const startAnalysisSchema = z.object({
  documentIds: z.array(z.string().uuid('Invalid document UUID')).min(1).max(10),
  title: z.string().trim().max(160).optional(),
});
