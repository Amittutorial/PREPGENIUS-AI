import { Router } from 'express';
import {
  deleteAnalysis,
  getAnalysisByIdOrDocument,
  getAnalysisStatus,
  getChaptersAndTopics,
  listAnalyses,
  startMultiAnalysis,
  startSingleDocumentAnalysis,
} from '../controllers/analysis.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { aiLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { startAnalysisSchema } from '../validators/analysis.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', listAnalyses);
router.get('/structure', getChaptersAndTopics);
router.post('/', aiLimiter, validateBody(startAnalysisSchema), startMultiAnalysis);
router.post('/:documentId', aiLimiter, startSingleDocumentAnalysis);
router.get('/:documentId', getAnalysisByIdOrDocument);
router.get('/:documentId/status', getAnalysisStatus);
router.delete('/:id', deleteAnalysis);

export default router;
