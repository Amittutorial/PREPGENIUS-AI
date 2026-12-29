import crypto from 'crypto';
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User, type IUser } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../middleware/auth.js';
import { sendPasswordResetEmail } from '../services/mailService.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  targetExam: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  targetExam: z.string().trim().min(1).max(120).optional(),
  bio: z.string().trim().max(400).optional(),
  themePreference: z.enum(['dark', 'light']).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

function sanitizeUser(user: IUser) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl || '',
    targetExam: user.targetExam,
    bio: user.bio,
    themePreference: user.themePreference,
    googleId: user.googleId ? true : false,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export const getProviders = asyncHandler(async (_req: Request, res: Response) => {
  res.json({
    success: true,
    providers: {
      google: env.isGoogleOAuthConfigured,
      smtp: env.isSmtpConfigured,
      gemini: env.isGeminiConfigured,
    },
  });
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password, targetExam } = req.body as z.infer<typeof registerSchema>;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name,
    email,
    passwordHash,
    targetExam: targetExam || 'General Academic Mastery',
    lastLoginAt: new Date(),
  });

  const token = signAuthToken(user._id.toString());
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    user: sanitizeUser(user),
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user._id.toString());
  setAuthCookie(res, token);

  res.json({
    success: true,
    user: sanitizeUser(user),
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  res.json({
    success: true,
    user: sanitizeUser(req.user!),
  });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const updates = req.body as z.infer<typeof updateProfileSchema>;
  const user = req.user!;

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.targetExam !== undefined) user.targetExam = updates.targetExam;
  if (updates.bio !== undefined) user.bio = updates.bio;
  if (updates.themePreference !== undefined) user.themePreference = updates.themePreference;

  await user.save();
  res.json({ success: true, user: sanitizeUser(user) });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
  const user = await User.findById(req.user!._id).select('+passwordHash');
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  if (user.passwordHash) {
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
    }
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();
  res.json({ success: true, message: 'Password updated successfully.' });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body as z.infer<typeof forgotPasswordSchema>;
  const user = await User.findOne({ email });

  if (!user) {
    // Generic response prevents account enumeration
    res.json({
      success: true,
      message: 'If an account matches that email, password reset instructions have been prepared.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  user.resetPasswordTokenHash = tokenHash;
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
  const mailResult = await sendPasswordResetEmail(user.email, user.name, resetUrl);

  res.json({
    success: true,
    message: mailResult.delivered
      ? 'Password reset instructions have been sent to your email.'
      : 'Password reset token created. SMTP is not configured, so the reset link was logged on the server.',
    ...(env.NODE_ENV === 'development' && !mailResult.delivered ? { devResetUrl: resetUrl } : {}),
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = req.body as z.infer<typeof resetPasswordSchema>;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpires +passwordHash');

  if (!user) {
    throw new AppError('Reset link is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  const jwtToken = signAuthToken(user._id.toString());
  setAuthCookie(res, jwtToken);

  res.json({
    success: true,
    message: 'Your password has been reset and you are now signed in.',
    user: sanitizeUser(user),
  });
});

export const googleAuthStart = asyncHandler(async (_req: Request, res: Response) => {
  if (!env.isGoogleOAuthConfigured) {
    throw new AppError(
      'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.',
      400,
      'OAUTH_NOT_CONFIGURED'
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  res.cookie('pg_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_CALLBACK_URL,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

export const googleAuthCallback = asyncHandler(async (req: Request, res: Response) => {
  if (!env.isGoogleOAuthConfigured) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_not_configured`);
    return;
  }

  const { code, state } = req.query as { code?: string; state?: string };
  const expectedState = req.cookies?.pg_oauth_state;
  res.clearCookie('pg_oauth_state');

  if (!code || !state || !expectedState || state !== expectedState) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_state_invalid`);
    return;
  }

  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_CALLBACK_URL,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenResp.ok) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_token_exchange_failed`);
    return;
  }

  const tokenData = (await tokenResp.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_missing_access_token`);
    return;
  }

  const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!profileResp.ok) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_profile_failed`);
    return;
  }

  const profile = (await profileResp.json()) as {
    sub: string;
    email: string;
    name?: string;
    picture?: string;
  };

  if (!profile.email) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_no_email`);
    return;
  }

  let user = await User.findOne({ $or: [{ googleId: profile.sub }, { email: profile.email.toLowerCase() }] });
  if (!user) {
    user = await User.create({
      name: profile.name || profile.email.split('@')[0],
      email: profile.email.toLowerCase(),
      googleId: profile.sub,
      avatarUrl: profile.picture || '',
      lastLoginAt: new Date(),
    });
  } else {
    if (!user.googleId) user.googleId = profile.sub;
    if (profile.picture && !user.avatarUrl) user.avatarUrl = profile.picture;
    user.lastLoginAt = new Date();
    await user.save();
  }

  const token = signAuthToken(user._id.toString());
  setAuthCookie(res, token);
  res.redirect(`${env.CLIENT_URL}/auth/callback?status=success`);
});
