import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import analysisRoutes from './routes/analysisRoutes.js';
import mcqRoutes from './routes/mcqRoutes.js';
import practiceRoutes from './routes/practiceRoutes.js';
import examRoutes from './routes/examRoutes.js';
import savedRoutes from './routes/savedRoutes.js';
import downloadRoutes from './routes/downloadRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import aiToolsRoutes from './routes/aiToolsRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = Array.from(
    new Set([env.CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'])
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'PrepGenius AI API',
      status: 'healthy',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      geminiConfigured: env.isGeminiConfigured,
    });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/analyses', analysisRoutes);
  app.use('/api/mcqs', mcqRoutes);
  app.use('/api/practice', practiceRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api/saved-questions', savedRoutes);
  app.use('/api/downloads', downloadRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/ai-tools', aiToolsRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function bootstrap() {
  await connectDatabase();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`PrepGenius AI server listening on http://localhost:${env.PORT}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  bootstrap().catch((err) => {
    console.error('Failed to start PrepGenius AI server:', err);
    process.exit(1);
  });
}
