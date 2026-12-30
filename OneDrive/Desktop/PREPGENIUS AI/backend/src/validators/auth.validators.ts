import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  targetExam: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const refreshSessionSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
  redirectTo: z.string().url().optional(),
});

export const resendConfirmationSchema = z.object({
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  accessToken: z.string().min(20).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  targetExam: z.string().trim().min(1).max(120).optional(),
  bio: z.string().trim().max(400).optional(),
  themePreference: z.enum(['dark', 'light']).optional(),
  avatarUrl: z.string().url().or(z.literal('')).optional(),
});
