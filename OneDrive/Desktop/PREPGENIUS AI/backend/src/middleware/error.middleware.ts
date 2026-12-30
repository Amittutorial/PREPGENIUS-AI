import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      ...(env.NODE_ENV !== 'production' && err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: err.errors[0]?.message || 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File exceeds the maximum allowed size of ${env.MAX_UPLOAD_MB} MB.`;
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = `Too many files in one upload batch (maximum ${env.MAX_FILES_PER_BATCH}).`;
    }
    res.status(400).json({
      success: false,
      message,
      code: 'UPLOAD_VALIDATION_ERROR',
    });
    return;
  }

  const anyErr = err as { statusCode?: number; message?: string };
  logger.error(
    {
      method: req.method,
      path: req.originalUrl,
      err: anyErr?.message || String(err),
    },
    'Unhandled backend error'
  );

  res.status(anyErr?.statusCode || 500).json({
    success: false,
    message:
      env.NODE_ENV === 'production'
        ? 'An unexpected internal error occurred.'
        : anyErr?.message || 'Internal server error',
    code: 'INTERNAL_SERVER_ERROR',
  });
}
