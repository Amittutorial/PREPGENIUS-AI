import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './config/openapi.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { logger } from './utils/logger.js';
import { sendSuccess } from './utils/response.js';
import authRoutes from './routes/auth.routes.js';
import documentRoutes from './routes/document.routes.js';
import analysisRoutes from './routes/analysis.routes.js';
import mcqRoutes from './routes/mcq.routes.js';
import practiceRoutes from './routes/practice.routes.js';
import examRoutes from './routes/exam.routes.js';
import resultRoutes from './routes/result.routes.js';
import downloadRoutes from './routes/download.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import aiToolsRoutes from './routes/aiTools.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = Array.from(
    new Set([env.FRONTEND_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'])
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info({
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.get('/api/v1/health', (_req, res) => {
    sendSuccess(
      res,
      {
        service: 'prepgenius-backend',
        status: 'healthy',
        supabaseConfigured: env.isSupabaseConfigured,
        supabaseAdminConfigured: env.isSupabaseAdminConfigured,
        geminiConfigured: env.isGeminiConfigured,
        timestamp: new Date().toISOString(),
      },
      'PrepGenius AI backend is operational'
    );
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/documents', documentRoutes);
  app.use('/api/v1/analysis', analysisRoutes);
  app.use('/api/v1/mcq', mcqRoutes);
  app.use('/api/v1/practice', practiceRoutes);
  app.use('/api/v1/exams', examRoutes);
  app.use('/api/v1/results', resultRoutes);
  app.use('/api/v1/downloads', downloadRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/ai-tools', aiToolsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
