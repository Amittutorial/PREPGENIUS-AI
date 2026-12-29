import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { sanitizeFileSlug } from '../utils/pdfMagic.js';

fs.mkdirSync(env.uploadDir, { recursive: true });
fs.mkdirSync(env.exportDir, { recursive: true });
fs.mkdirSync(env.tmpDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const userFolder = path.join(env.uploadDir, req.user?._id?.toString() || 'shared');
    fs.mkdirSync(userFolder, { recursive: true });
    cb(null, userFolder);
  },
  filename: (_req, file, cb) => {
    const slug = sanitizeFileSlug(file.originalname);
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${slug}.pdf`;
    cb(null, unique);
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
    const validMime =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/x-pdf' ||
      file.mimetype === 'application/octet-stream';

    if (ext !== '.pdf' || !validMime) {
      cb(new AppError(`"${file.originalname}" is not a valid PDF file.`, 400, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});
