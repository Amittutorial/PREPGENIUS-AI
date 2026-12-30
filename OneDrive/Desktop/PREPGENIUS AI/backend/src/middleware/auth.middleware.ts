import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAuthClient } from '../config/supabase.js';
import type { AuthenticatedUser } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
    }
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError('Authentication required. Provide a valid Bearer token.', 401, 'UNAUTHORIZED');
    }

    const supabase = getSupabaseAuthClient();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      throw new AppError(
        'Invalid or expired Supabase access token. Please sign in again.',
        401,
        'TOKEN_INVALID'
      );
    }

    req.user = {
      id: data.user.id,
      email: data.user.email || '',
      authUser: data.user,
    };
    req.accessToken = token;

    next();
  } catch (err) {
    next(err);
  }
}
