import { Router } from 'express';
import {
  deleteMcqSet,
  deleteQuestion,
  generateMcqSet,
  getMcqSetDetail,
  listMcqSets,
  listSavedQuestions,
  regenerateQuestion,
  removeSavedQuestion,
  toggleSaveQuestion,
  updateQuestion,
  updateSavedQuestion,
} from '../controllers/mcq.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { aiLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  generateMcqSchema,
  saveQuestionSchema,
  updateQuestionSchema,
} from '../validators/mcq.validators.js';

const router = Router();

router.use(requireAuth);

router.post('/generate', aiLimiter, validateBody(generateMcqSchema), generateMcqSet);
router.get('/sets', listMcqSets);
router.get('/sets/:id', getMcqSetDetail);
router.delete('/sets/:id', deleteMcqSet);

router.patch('/questions/:id', validateBody(updateQuestionSchema), updateQuestion);
router.post('/questions/:id/regenerate', aiLimiter, regenerateQuestion);
router.post('/questions/:id/save', validateBody(saveQuestionSchema), toggleSaveQuestion);
router.delete('/questions/:id', deleteQuestion);

router.get('/saved', listSavedQuestions);
router.patch('/saved/:id', validateBody(saveQuestionSchema), updateSavedQuestion);
router.delete('/saved/:id', removeSavedQuestion);

export default router;
