import { Router } from 'express';
import {
  changePassword,
  changePasswordSchema,
  forgotPassword,
  forgotPasswordSchema,
  getProviders,
  googleAuthCallback,
  googleAuthStart,
  login,
  loginSchema,
  logout,
  me,
  register,
  registerSchema,
  resetPassword,
  resetPasswordSchema,
  updateProfile,
  updateProfileSchema,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.get('/providers', getProviders);
router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/logout', logout);
router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPassword);

router.get('/google', googleAuthStart);
router.get('/google/callback', googleAuthCallback);

router.get('/me', protect, me);
router.patch('/profile', protect, validateBody(updateProfileSchema), updateProfile);
router.patch('/password', protect, validateBody(changePasswordSchema), changePassword);

export default router;
