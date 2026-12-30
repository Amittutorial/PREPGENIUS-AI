import { z } from 'zod';

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subject: z.string().trim().min(1).max(100).optional(),
});
