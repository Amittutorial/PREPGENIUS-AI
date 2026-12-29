import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface PasswordResetEmailResult {
  delivered: boolean;
  mode: 'smtp' | 'dev_log';
}

export async function sendPasswordResetEmail(
  toEmail: string,
  userName: string,
  resetUrl: string
): Promise<PasswordResetEmailResult> {
  if (!env.isSmtpConfigured) {
    if (env.NODE_ENV !== 'production') {
      console.info(`[PrepGenius AI][DEV] Password reset URL for ${toEmail}: ${resetUrl}`);
    }
    return { delivered: false, mode: 'dev_log' };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: toEmail,
    subject: 'Reset your PrepGenius AI password',
    html: `
      <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background: #080B18; color: #F8FAFC; border-radius: 16px; border: 1px solid rgba(139,92,246,0.3);">
        <h2 style="margin: 0 0 12px; color: #F8FAFC;">PrepGenius AI</h2>
        <p style="color: #94A3B8; line-height: 1.6;">Hi ${userName},</p>
        <p style="color: #94A3B8; line-height: 1.6;">We received a request to reset your PrepGenius AI password. Use the button below within 30 minutes to choose a new password:</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #8B5CF6, #3B82F6); color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600;">Reset Password</a>
        </p>
        <p style="color: #64748B; font-size: 13px;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  return { delivered: true, mode: 'smtp' };
}
