import { Router } from 'express';
import {
  getAttempt,
  listAttempts,
  practiceIncorrectQuestions,
  saveAttemptProgress,
  saveAttemptProgressSchema,
  startPracticeAttempt,
  startPracticeSchema,
  submitAttempt,
} from '../controllers/practiceController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listAttempts);
router.post('/start', validateBody(startPracticeSchema), startPracticeAttempt);
router.get('/:id', getAttempt);
router.patch('/:id/progress', validateBody(saveAttemptProgressSchema), saveAttemptProgress);
router.post('/:id/submit', validateBody(saveAttemptProgressSchema), submitAttempt);
router.post('/:id/practice-incorrect', practiceIncorrectQuestions);

export default router;
