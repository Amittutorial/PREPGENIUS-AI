import { Router } from 'express';
import {
  deleteMcqSet,
  deleteQuestion,
  generateMcqs,
  generateMcqSchema,
  getMcqSetDetail,
  listMcqSets,
  regenerateQuestion,
  updateQuestion,
  updateQuestionSchema,
} from '../controllers/mcqController.js';
import { protect } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listMcqSets);
router.post('/generate', aiLimiter, validateBody(generateMcqSchema), generateMcqs);
router.get('/:id', getMcqSetDetail);
router.delete('/:id', deleteMcqSet);

router.patch('/questions/:questionId', validateBody(updateQuestionSchema), updateQuestion);
router.post('/questions/:questionId/regenerate', aiLimiter, regenerateQuestion);
router.delete('/questions/:questionId', deleteQuestion);

export default router;
