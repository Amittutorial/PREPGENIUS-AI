import { Router } from 'express';
import {
  getPracticeAttempt,
  getPracticeResult,
  listPracticeAttempts,
  practiceIncorrectOnly,
  retakePracticeAttempt,
  savePracticeAnswers,
  startPractice,
  submitPracticeAttempt,
} from '../controllers/practice.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { saveAnswersSchema, startPracticeSchema } from '../validators/practice.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', listPracticeAttempts);
router.post('/start', validateBody(startPracticeSchema), startPractice);
router.get('/:id', getPracticeAttempt);
router.patch('/:id/answers', validateBody(saveAnswersSchema), savePracticeAnswers);
router.post('/:id/submit', validateBody(saveAnswersSchema), submitPracticeAttempt);
router.get('/:id/result', getPracticeResult);
router.post('/:id/retake', retakePracticeAttempt);
router.post('/:id/practice-incorrect', practiceIncorrectOnly);

export default router;
