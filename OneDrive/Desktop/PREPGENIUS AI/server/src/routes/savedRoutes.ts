import { Router } from 'express';
import {
  listSavedQuestions,
  removeSavedQuestion,
  toggleSavedQuestion,
  toggleSavedSchema,
  updateSavedQuestion,
  updateSavedSchema,
} from '../controllers/savedController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listSavedQuestions);
router.post('/toggle', validateBody(toggleSavedSchema), toggleSavedQuestion);
router.patch('/:id', validateBody(updateSavedSchema), updateSavedQuestion);
router.delete('/:id', removeSavedQuestion);

export default router;
