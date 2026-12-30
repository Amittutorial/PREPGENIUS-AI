import type { Request, Response } from 'express';
import type { z } from 'zod';
import { env } from '../config/env.js';
import { getDbClient, getSupabaseAuthClient, getSupabaseUserClient } from '../config/supabase.js';
import type { ProfileRecord } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { extractBearerToken } from '../middleware/auth.middleware.js';
import type {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSessionSchema,
  registerSchema,
  resendConfirmationSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/auth.validators.js';

async function ensureProfileForUser(
  accessToken: string,
  userId: string,
  email: string,
  metadata: Record<string, unknown>
): Promise<ProfileRecord> {
  const db = getDbClient(accessToken);
  const { data: existing } = await db
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (existing) {
    return existing as ProfileRecord;
  }

  const fallbackName =
    (typeof metadata.name === 'string' && metadata.name.trim()) ||
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    email.split('@')[0] ||
    'Student';

  const { data: created, error } = await db
    .from('profiles')
    .upsert(
      {
        id: userId,
        email,
        name: fallbackName,
        avatar_url: typeof metadata.avatar_url === 'string' ? metadata.avatar_url : '',
        target_exam:
          typeof metadata.target_exam === 'string' && metadata.target_exam.trim()
            ? metadata.target_exam.trim()
            : 'General Academic Mastery',
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error || !created) {
    throw new AppError(error?.message || 'Unable to load or create user profile.', 500, 'PROFILE_ERROR');
  }

  return created as ProfileRecord;
}

let cachedGoogleProviderState: { enabled: boolean; checkedAt: number } | null = null;

async function isSupabaseGoogleEnabled(): Promise<boolean> {
  if (cachedGoogleProviderState && Date.now() - cachedGoogleProviderState.checkedAt < 60_000) {
    return cachedGoogleProviderState.enabled;
  }
  const key = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !key) return false;
  try {
    const resp = await fetch(`${env.SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    if (!resp.ok) return false;
    const settings = (await resp.json()) as { external?: { google?: boolean } };
    const enabled = Boolean(settings.external?.google);
    cachedGoogleProviderState = { enabled, checkedAt: Date.now() };
    return enabled;
  } catch {
    return false;
  }
}

export const getProviders = asyncHandler(async (_req: Request, res: Response) => {
  const googleEnabled = await isSupabaseGoogleEnabled();
  sendSuccess(
    res,
    {
      providers: {
        google: googleEnabled,
        email: true,
      },
      supabaseAuth: env.isSupabaseConfigured,
      googleOAuth: googleEnabled,
      geminiConfigured: env.isGeminiConfigured,
    },
    'Auth providers loaded'
  );
});

function mapSupabaseAuthErrorStatus(error: { message: string; status?: number }, fallback = 400): number {
  const msg = error.message.toLowerCase();
  if (msg.includes('already')) return 409;
  if (error.status === 429 || msg.includes('rate limit') || msg.includes('security purposes')) {
    return 429;
  }
  if (msg.includes('error sending confirmation email') || msg.includes('error sending recovery email')) {
    return 503;
  }
  if (typeof error.status === 'number' && error.status >= 400 && error.status < 600) {
    return error.status;
  }
  return fallback;
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password, targetExam } = req.body as z.infer<typeof registerSchema>;
  const supabase = getSupabaseAuthClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${env.FRONTEND_URL}/auth/callback`,
      data: {
        name,
        target_exam: targetExam || 'General Academic Mastery',
      },
    },
  });

  if (error) {
    const status = mapSupabaseAuthErrorStatus(error);
    const message =
      status === 503
        ? 'Signup confirmation email could not be sent by Supabase (built-in SMTP limit or mailer error). Configure Custom SMTP or disable Confirm Email in Supabase Authentication settings.'
        : error.message;
    throw new AppError(message, status, 'AUTH_REGISTER_FAILED');
  }

  if (!data.user) {
    throw new AppError('Registration did not return a user record.', 500, 'AUTH_REGISTER_FAILED');
  }

  let profile: ProfileRecord | null = null;
  if (data.session?.access_token) {
    profile = await ensureProfileForUser(
      data.session.access_token,
      data.user.id,
      data.user.email || email,
      data.user.user_metadata || {}
    );
  }

  sendSuccess(
    res,
    {
      user: data.user,
      profile,
      session: data.session
        ? {
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
            expiresAt: data.session.expires_at,
          }
        : null,
      requiresEmailConfirmation: !data.session,
    },
    data.session
      ? 'Account created and signed in.'
      : 'Account created. Please check your email to confirm your account before signing in.',
    201
  );
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const supabase = getSupabaseAuthClient();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user || !data.session) {
    throw new AppError(
      error?.message || 'Invalid email or password.',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  const profile = await ensureProfileForUser(
    data.session.access_token,
    data.user.id,
    data.user.email || email,
    data.user.user_metadata || {}
  );

  sendSuccess(
    res,
    {
      user: data.user,
      profile,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    },
    'Signed in successfully'
  );
});

export const refreshSession = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body as z.infer<typeof refreshSessionSchema>;
  const supabase = getSupabaseAuthClient();

  const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session || !data.user) {
    throw new AppError(
      error?.message || 'Could not refresh session. Please sign in again.',
      401,
      'REFRESH_FAILED'
    );
  }

  const profile = await ensureProfileForUser(
    data.session.access_token,
    data.user.id,
    data.user.email || '',
    data.user.user_metadata || {}
  );

  sendSuccess(
    res,
    {
      user: data.user,
      profile,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    },
    'Session refreshed'
  );
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (token) {
    const userClient = getSupabaseUserClient(token);
    await userClient.auth.signOut().catch(() => undefined);
  }
  sendSuccess(res, {}, 'Signed out successfully');
});

export const getCurrentUser = asyncHandler(async (req: Request, res: Response) => {
  const profile = await ensureProfileForUser(
    req.accessToken!,
    req.user!.id,
    req.user!.email,
    req.user!.authUser.user_metadata || {}
  );

  sendSuccess(res, { user: req.user!.authUser, profile }, 'Current user retrieved');
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body as z.infer<typeof updateProfileSchema>;
  const db = getDbClient(req.accessToken);

  const patch: Record<string, unknown> = {};
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.targetExam !== undefined) patch.target_exam = updates.targetExam;
  if (updates.bio !== undefined) patch.bio = updates.bio;
  if (updates.themePreference !== undefined) patch.theme_preference = updates.themePreference;
  if (updates.avatarUrl !== undefined) patch.avatar_url = updates.avatarUrl;

  if (Object.keys(patch).length === 0) {
    throw new AppError('Provide at least one profile field to update.', 400, 'EMPTY_UPDATE');
  }

  const { data: profile, error } = await db
    .from('profiles')
    .update(patch)
    .eq('id', req.user!.id)
    .select('*')
    .single();

  if (error || !profile) {
    throw new AppError(error?.message || 'Failed to update profile.', 500, 'PROFILE_UPDATE_FAILED');
  }

  sendSuccess(res, { profile }, 'Profile updated successfully');
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email, redirectTo } = req.body as z.infer<typeof forgotPasswordSchema>;
  const supabase = getSupabaseAuthClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: redirectTo || `${env.FRONTEND_URL}/reset-password`,
  });

  if (error) {
    const status = mapSupabaseAuthErrorStatus(error);
    const message =
      status === 503
        ? 'Email delivery is unavailable on Supabase built-in SMTP. Configure Custom SMTP in Supabase Authentication settings.'
        : error.message;
    throw new AppError(message, status, 'RESET_REQUEST_FAILED');
  }

  sendSuccess(
    res,
    {},
    'If an account exists for that email, Supabase has sent password reset instructions.'
  );
});

export const resendConfirmation = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body as z.infer<typeof resendConfirmationSchema>;
  const supabase = getSupabaseAuthClient();

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: `${env.FRONTEND_URL}/auth/callback`,
    },
  });

  if (error) {
    const status = mapSupabaseAuthErrorStatus(error);
    const message =
      status === 503
        ? 'Confirmation email could not be sent by Supabase built-in SMTP. Configure Custom SMTP or disable Confirm Email in Supabase Authentication settings.'
        : error.message;
    throw new AppError(message, status, 'RESEND_CONFIRMATION_FAILED');
  }

  sendSuccess(
    res,
    {},
    'Confirmation email resent. Please check your inbox and spam folder.'
  );
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { accessToken: bodyToken, password } = req.body as z.infer<typeof resetPasswordSchema>;
  const token = extractBearerToken(req) || bodyToken;

  if (!token) {
    throw new AppError(
      'Recovery access token is required to reset password.',
      401,
      'RECOVERY_TOKEN_REQUIRED'
    );
  }

  const authCheck = getSupabaseAuthClient();
  const { data: userData, error: userErr } = await authCheck.auth.getUser(token);
  if (userErr || !userData.user) {
    throw new AppError('Recovery token is invalid or expired.', 401, 'RECOVERY_TOKEN_INVALID');
  }

  // Update via user's verified recovery session using Supabase REST Auth endpoint
  const updateResp = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ password }),
  });

  if (!updateResp.ok) {
    const body = (await updateResp.json().catch(() => ({}))) as { msg?: string; message?: string };
    throw new AppError(
      body.msg || body.message || 'Failed to update password.',
      400,
      'PASSWORD_RESET_FAILED'
    );
  }

  sendSuccess(res, {}, 'Password updated successfully. You may now sign in.');
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
  const supabase = getSupabaseAuthClient();

  // Verify current password before updating
  const { error: verifyErr } = await supabase.auth.signInWithPassword({
    email: req.user!.email,
    password: currentPassword,
  });
  if (verifyErr) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  const updateResp = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${req.accessToken!}`,
    },
    body: JSON.stringify({ password: newPassword }),
  });

  if (!updateResp.ok) {
    const body = (await updateResp.json().catch(() => ({}))) as { msg?: string; message?: string };
    throw new AppError(body.msg || body.message || 'Password change failed.', 400, 'PASSWORD_CHANGE_FAILED');
  }

  sendSuccess(res, {}, 'Password changed successfully');
});

export const getGoogleOAuthUrl = asyncHandler(async (req: Request, res: Response) => {
  const supabase = getSupabaseAuthClient();
  const redirectTo =
    typeof req.query.redirectTo === 'string' && req.query.redirectTo.startsWith(env.FRONTEND_URL)
      ? req.query.redirectTo
      : `${env.FRONTEND_URL}/auth/callback`;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    throw new AppError(
      error?.message || 'Unable to generate Google OAuth URL.',
      400,
      'GOOGLE_OAUTH_ERROR'
    );
  }

  if (req.query.mode === 'redirect') {
    res.redirect(data.url);
    return;
  }

  sendSuccess(res, { url: data.url }, 'Google OAuth URL generated');
});
