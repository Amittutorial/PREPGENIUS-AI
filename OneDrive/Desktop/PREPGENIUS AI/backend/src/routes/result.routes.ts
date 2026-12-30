import { Router } from 'express';
import { getResultById, listResults } from '../controllers/result.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);
router.get('/', listResults);
router.get('/:id', getResultById);

export default router;
