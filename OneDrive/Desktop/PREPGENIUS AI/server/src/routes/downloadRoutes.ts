import { Router } from 'express';
import {
  createExport,
  createExportSchema,
  deleteDownload,
  listDownloads,
  streamDownloadFile,
} from '../controllers/downloadController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(protect);

router.get('/', listDownloads);
router.post('/', validateBody(createExportSchema), createExport);
router.get('/:id/file', streamDownloadFile);
router.delete('/:id', deleteDownload);

export default router;
