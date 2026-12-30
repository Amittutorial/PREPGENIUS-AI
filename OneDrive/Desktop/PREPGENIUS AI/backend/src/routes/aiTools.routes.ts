import { Router } from 'express';
import {
  askStudyAssistant,
  assistantChatSchema,
  docsToolSchema,
  duplicateScanSchema,
  generateChapterSummaries,
  generateFlashcards,
  generateImportantQuestions,
  generateStudyNotes,
  getWeakTopicsDiagnostic,
  pyqToolSchema,
  runPyqAnalysis,
  runSmartRevision,
  scanDuplicateMcqs,
} from '../controllers/aiTools.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { aiLimiter } from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/study-notes', aiLimiter, validateBody(docsToolSchema), generateStudyNotes);
router.post('/chapter-summaries', aiLimiter, validateBody(docsToolSchema), generateChapterSummaries);
router.post('/flashcards', aiLimiter, validateBody(docsToolSchema), generateFlashcards);
router.post('/important-questions', aiLimiter, validateBody(docsToolSchema), generateImportantQuestions);
router.post('/pyq-analysis', aiLimiter, validateBody(pyqToolSchema), runPyqAnalysis);
router.post('/smart-revision', aiLimiter, validateBody(docsToolSchema), runSmartRevision);
router.post('/study-assistant', aiLimiter, validateBody(assistantChatSchema), askStudyAssistant);
router.post('/weak-topics', aiLimiter, getWeakTopicsDiagnostic);
router.post('/duplicate-detection', validateBody(duplicateScanSchema), scanDuplicateMcqs);

export default router;
