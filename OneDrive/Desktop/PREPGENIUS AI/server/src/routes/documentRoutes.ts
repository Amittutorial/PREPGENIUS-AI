import { Router } from 'express';
import {
  deleteDocument,
  getDocument,
  listDocuments,
  renameDocument,
  renameDocumentSchema,
  retryExtraction,
  streamDocumentFile,
  uploadDocuments,
} from '../controllers/documentController.js';
import { protect } from '../middleware/auth.js';
import { pdfUploadMiddleware } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listDocuments);
router.post('/upload', pdfUploadMiddleware.array('files', 10), uploadDocuments);
router.get('/:id', getDocument);
router.get('/:id/file', streamDocumentFile);
router.patch('/:id', validateBody(renameDocumentSchema), renameDocument);
router.post('/:id/retry-extraction', retryExtraction);
router.delete('/:id', deleteDocument);

export default router;
