import { Router } from 'express';
import {
  createExamination,
  deleteExamination,
  getExamination,
  getExaminationResult,
  listExaminations,
  startExamination,
  submitExamination,
} from '../controllers/exam.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { createExamSchema, submitExamSchema } from '../validators/exam.validators.js';

const router = Router();

router.use(requireAuth);

router.post('/', validateBody(createExamSchema), createExamination);
router.get('/', listExaminations);
router.get('/:id', getExamination);
router.post('/:id/start', startExamination);
router.post('/:id/submit', validateBody(submitExamSchema), submitExamination);
router.get('/:id/result', getExaminationResult);
router.delete('/:id', deleteExamination);

export default router;
