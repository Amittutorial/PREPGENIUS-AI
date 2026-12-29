import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.errors[0]?.message || 'Invalid request data',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File exceeds the maximum allowed size of ${env.MAX_UPLOAD_MB} MB.`;
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = `Too many files selected. Maximum ${env.MAX_FILES_PER_BATCH} PDFs per upload batch.`;
    }
    res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message,
    });
    return;
  }

  const anyErr = err as { code?: number; name?: string; message?: string; statusCode?: number };
  if (anyErr?.code === 11000) {
    res.status(409).json({
      success: false,
      code: 'DUPLICATE_RECORD',
      message: 'A record with this value already exists.',
    });
    return;
  }

  if (anyErr?.name === 'CastError') {
    res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: 'Invalid identifier format.',
    });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(anyErr?.statusCode || 500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message:
      env.NODE_ENV === 'production'
        ? 'An unexpected error occurred. Please try again.'
        : anyErr?.message || 'Internal server error',
  });
}
