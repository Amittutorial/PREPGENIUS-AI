import fs from 'fs/promises';
import path from 'path';

/**
 * Verifies the uploaded file begins with the PDF magic header (%PDF-).
 * Checks the first 1024 bytes because some generators prepend BOM/whitespace.
 */
export async function verifyPdfMagicBytes(filePath: string): Promise<boolean> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    const { bytesRead } = await handle.read(buffer, 0, 1024, 0);
    if (bytesRead < 5) return false;
    const head = buffer.subarray(0, bytesRead).toString('latin1');
    return head.includes('%PDF-');
  } finally {
    await handle.close();
  }
}

export function sanitizeDisplayName(rawName: string): string {
  const base = path.basename(rawName, path.extname(rawName));
  return base.replace(/[^\w\s\-().]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Untitled Document';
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
      console.warn(`Failed to unlink file ${filePath}:`, code);
    }
  }
}
