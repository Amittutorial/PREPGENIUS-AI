import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getCurrentUser,
  getGoogleOAuthUrl,
  getProviders,
  login,
  logout,
  refreshSession,
  register,
  resendConfirmation,
  resetPassword,
  updateProfile,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSessionSchema,
  registerSchema,
  resendConfirmationSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/auth.validators.js';

const router = Router();

router.get('/providers', getProviders);
router.get('/google', getGoogleOAuthUrl);
router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/resend-confirmation', authLimiter, validateBody(resendConfirmationSchema), resendConfirmation);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/refresh', authLimiter, validateBody(refreshSessionSchema), refreshSession);
router.post('/logout', logout);
router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPassword);

router.get('/me', requireAuth, getCurrentUser);
router.patch('/profile', requireAuth, validateBody(updateProfileSchema), updateProfile);
router.patch('/password', requireAuth, validateBody(changePasswordSchema), changePassword);

export default router;
