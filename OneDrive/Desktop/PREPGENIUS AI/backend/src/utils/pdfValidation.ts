import fs from 'node:fs/promises';
import path from 'node:path';
import * as mupdf from 'mupdf';
import { AppError } from '../utils/AppError.js';

export async function verifyPdfMagicBytes(filePath: string): Promise<boolean> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    const { bytesRead } = await handle.read(buffer, 0, 1024, 0);
    if (bytesRead < 5) return false;
    return buffer.subarray(0, bytesRead).toString('latin1').includes('%PDF-');
  } finally {
    await handle.close();
  }
}

export function sanitizeDisplayName(rawName: string): string {
  const base = path.basename(rawName, path.extname(rawName));
  return (
    base.replace(/[^\w\s\-().]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) ||
    'Untitled Document'
  );
}

export function sanitizeFileSlug(rawName: string): string {
  return (
    rawName
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'document'
  );
}

export async function safeUnlink(filePath: string | undefined | null): Promise<void> {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      console.warn(`Unable to delete temporary file ${filePath}:`, code);
    }
  }
}

export function inspectPdfBuffer(buffer: Buffer, originalName: string): { pageCount: number } {
  if (!buffer || buffer.length < 8) {
    throw new AppError(`"${originalName}" is empty.`, 400, 'EMPTY_PDF');
  }

  let doc: mupdf.Document;
  try {
    doc = mupdf.Document.openDocument(buffer, 'application/pdf');
  } catch {
    throw new AppError(
      `"${originalName}" is corrupted or not a valid PDF document.`,
      400,
      'CORRUPTED_PDF'
    );
  }

  try {
    if (doc.needsPassword()) {
      throw new AppError(
        `"${originalName}" is password-protected or encrypted. Unlock the PDF before uploading.`,
        400,
        'ENCRYPTED_PDF'
      );
    }

    const pageCount = doc.countPages();
    if (pageCount <= 0) {
      throw new AppError(`"${originalName}" contains zero pages.`, 400, 'EMPTY_PDF');
    }

    return { pageCount };
  } finally {
    doc.destroy();
  }
}
