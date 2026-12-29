import { Router } from 'express';
import {
  createExamination,
  createExamSchema,
  deleteExamination,
  getExamination,
  listExaminations,
  startExaminationAttempt,
} from '../controllers/examController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listExaminations);
router.post('/', validateBody(createExamSchema), createExamination);
router.get('/:id', getExamination);
router.post('/:id/start', startExaminationAttempt);
router.delete('/:id', deleteExamination);

export default router;
