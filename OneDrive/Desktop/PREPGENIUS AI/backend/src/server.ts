import fs from 'node:fs';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

fs.mkdirSync(env.tmpDir, { recursive: true });

const app = createApp();
app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      supabaseConfigured: env.isSupabaseConfigured,
      geminiConfigured: env.isGeminiConfigured,
    },
    `PrepGenius AI backend listening on http://localhost:${env.PORT}`
  );
});
