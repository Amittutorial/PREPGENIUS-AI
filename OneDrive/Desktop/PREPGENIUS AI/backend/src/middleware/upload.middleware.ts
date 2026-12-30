import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { sanitizeFileSlug } from '../utils/pdfValidation.js';

fs.mkdirSync(env.tmpDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(env.tmpDir, { recursive: true });
    cb(null, env.tmpDir);
  },
  filename: (_req, file, cb) => {
    const slug = sanitizeFileSlug(file.originalname);
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${slug}.pdf`);
  },
});

export const pdfUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: env.MAX_FILES_PER_BATCH,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedMimes = new Set([
      'application/pdf',
      'application/x-pdf',
      'application/octet-stream',
    ]);

    if (ext !== '.pdf' || !allowedMimes.has(file.mimetype)) {
      cb(
        new AppError(
          `"${file.originalname}" is not a valid PDF file.`,
          400,
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});
