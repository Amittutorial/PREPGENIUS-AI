import { Router } from 'express';
import {
  askStudyAssistant,
  assistantSchema,
  createChapterSummaries,
  createFlashcards,
  createImportantQuestions,
  createPyqAnalysis,
  createSmartRevision,
  createStudyNotes,
  deleteToolOutput,
  docsOnlySchema,
  duplicateScanSchema,
  getWeakTopicsDiagnostic,
  listToolOutputs,
  pyqSchema,
  scanDuplicateMcqs,
  studyNotesSchema,
} from '../controllers/aiToolsController.js';
import { protect } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/history', listToolOutputs);
router.delete('/history/:id', deleteToolOutput);

router.post('/study-notes', aiLimiter, validateBody(studyNotesSchema), createStudyNotes);
router.post('/chapter-summaries', aiLimiter, validateBody(docsOnlySchema), createChapterSummaries);
router.post('/flashcards', aiLimiter, validateBody(docsOnlySchema), createFlashcards);
router.post('/important-questions', aiLimiter, validateBody(docsOnlySchema), createImportantQuestions);
router.post('/pyq-analysis', aiLimiter, validateBody(pyqSchema), createPyqAnalysis);
router.post('/smart-revision', aiLimiter, validateBody(docsOnlySchema), createSmartRevision);
router.post('/study-assistant', aiLimiter, validateBody(assistantSchema), askStudyAssistant);
router.post('/weak-topics', aiLimiter, getWeakTopicsDiagnostic);
router.post('/duplicate-detection', validateBody(duplicateScanSchema), scanDuplicateMcqs);

export default router;
