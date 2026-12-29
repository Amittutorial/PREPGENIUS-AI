import { Router } from 'express';
import {
  deleteAnalysis,
  getAnalysisDetail,
  listAnalyses,
  listChaptersAndTopics,
  startAnalysis,
  startAnalysisSchema,
} from '../controllers/analysisController.js';
import { protect } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listAnalyses);
router.get('/structure', listChaptersAndTopics);
router.post('/', aiLimiter, validateBody(startAnalysisSchema), startAnalysis);
router.get('/:id', getAnalysisDetail);
router.delete('/:id', deleteAnalysis);

export default router;
