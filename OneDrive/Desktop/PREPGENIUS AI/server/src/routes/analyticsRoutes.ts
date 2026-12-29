import { Router } from 'express';
import { getAnalytics, globalSearch } from '../controllers/analyticsController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/overview', getAnalytics);
router.get('/search', globalSearch);

export default router;
