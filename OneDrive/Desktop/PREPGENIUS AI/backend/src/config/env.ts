import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().min(1).default('study-materials'),
  SUPABASE_EXPORTS_BUCKET: z.string().min(1).default('study-exports'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),

  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
  MAX_FILES_PER_BATCH: z.coerce.number().int().positive().max(20).default(10),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid backend environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isSupabaseConfigured: Boolean(
    parsed.data.SUPABASE_URL.trim() &&
      (parsed.data.SUPABASE_ANON_KEY.trim() || parsed.data.SUPABASE_SERVICE_ROLE_KEY.trim())
  ),
  isSupabaseAdminConfigured: Boolean(
    parsed.data.SUPABASE_URL.trim() && parsed.data.SUPABASE_SERVICE_ROLE_KEY.trim()
  ),
  isGeminiConfigured: Boolean(parsed.data.GEMINI_API_KEY.trim().length > 10),
  tmpDir: path.resolve(__dirname, '../../tmp'),
};
