import { Router } from 'express';
import {
  deleteDocument,
  getDocument,
  getDocumentPreviewUrl,
  listDocuments,
  retryDocumentExtraction,
  streamDocumentFile,
  updateDocument,
  uploadDocuments,
} from '../controllers/document.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { pdfUploadMiddleware } from '../middleware/upload.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateDocumentSchema } from '../validators/document.validators.js';

const router = Router();

router.use(requireAuth);

router.post('/upload', pdfUploadMiddleware.array('files', 10), uploadDocuments);
router.get('/', listDocuments);
router.get('/:id', getDocument);
router.get('/:id/preview', getDocumentPreviewUrl);
router.get('/:id/file', streamDocumentFile);
router.patch('/:id', validateBody(updateDocumentSchema), updateDocument);
router.post('/:id/retry-extraction', retryDocumentExtraction);
router.delete('/:id', deleteDocument);

export default router;
