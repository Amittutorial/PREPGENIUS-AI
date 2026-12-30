import { Router } from 'express';
import {
  createDocxDownload,
  createDownload,
  createPdfDownload,
  deleteDownload,
  getSignedDownloadUrl,
  listDownloads,
  streamDownloadFile,
} from '../controllers/download.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createDocxDownloadSchema,
  createDownloadSchema,
  createPdfDownloadSchema,
} from '../validators/download.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', listDownloads);
router.post('/', validateBody(createDownloadSchema), createDownload);
router.post('/pdf', validateBody(createPdfDownloadSchema), createPdfDownload);
router.post('/docx', validateBody(createDocxDownloadSchema), createDocxDownload);
router.get('/:id/url', getSignedDownloadUrl);
router.get('/:id/file', streamDownloadFile);
router.delete('/:id', deleteDownload);

export default router;
