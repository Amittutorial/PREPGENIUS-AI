import type { Response } from 'express';

export interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorEnvelope {
  success: false;
  message: string;
  code: string;
  details?: unknown;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Operation completed successfully',
  statusCode = 200
): void {
  const payload: ApiSuccessEnvelope<T> = {
    success: true,
    message,
    data,
  };
  res.status(statusCode).json(payload);
}
