import { Router } from 'express';
import {
  getAnalyticsOverview,
  getPerformanceMetrics,
  getWeakTopics,
  globalSearch,
} from '../controllers/analytics.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/overview', getAnalyticsOverview);
router.get('/performance', getPerformanceMetrics);
router.get('/weak-topics', getWeakTopics);
router.get('/search', globalSearch);

export default router;
