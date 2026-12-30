import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import PDFDocument from 'pdfkit';
import * as mupdf from 'mupdf';
import { createApp } from '../src/app.js';
import { inspectPdfBuffer, verifyPdfMagicBytes } from '../src/utils/pdfValidation.js';
import { extractPdfPagesAndOcr } from '../src/services/pdf/textExtraction.service.js';

async function buildTextPdf(linesPerPage: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    linesPerPage.forEach((txt, idx) => {
      if (idx > 0) doc.addPage();
      doc.fontSize(20).text(txt);
    });
    doc.end();
  });
}

test('Phase 4: PDF validation, corrupted/empty rejection, text extraction & scanned OCR', async (t) => {
  process.env.NODE_ENV = 'test';
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  // 1. Unauthenticated upload rejected
  const unauthRes = await fetch(`${baseUrl}/documents/upload`, { method: 'POST' });
  assert.equal(unauthRes.status, 401);

  // 2. Magic bytes rejects spoofed non-PDF
  const tmpBad = path.join(os.tmpdir(), `spoof-${Date.now()}.pdf`);
  await fs.writeFile(tmpBad, '<html>not a pdf</html>');
  const isPdfBad = await verifyPdfMagicBytes(tmpBad);
  await fs.unlink(tmpBad).catch(() => undefined);
  assert.equal(isPdfBad, false);

  // 3. Corrupted & empty buffer inspection
  assert.throws(() => inspectPdfBuffer(Buffer.from(''), 'empty.pdf'), /empty/i);
  assert.throws(
    () => inspectPdfBuffer(Buffer.from('%PDF-1.7\ncorrupted-garbage-payload'), 'broken.pdf'),
    /corrupted/i
  );

  // 4. Multi-page text PDF extraction
  const textPdf = await buildTextPdf([
    'Chapter 1: Newton Laws of Motion. Force equals mass times acceleration (F = ma) across inertial frames.',
    'Chapter 2: Conservation of Momentum. In an isolated system, total linear momentum remains constant.',
  ]);
  const info = inspectPdfBuffer(textPdf, 'physics.pdf');
  assert.equal(info.pageCount, 2);

  const textRes = await extractPdfPagesAndOcr(textPdf);
  assert.equal(textRes.pageCount, 2);
  assert.equal(textRes.extractionMode, 'text');
  assert.equal(textRes.pageCoverage, 100);
  assert.ok(textRes.pages[0].text.includes('Newton Laws of Motion'));
  assert.ok(textRes.pages[1].text.includes('Conservation of Momentum'));

  // 5. Image-only scanned PDF -> OCR pipeline
  const sourceForRaster = await buildTextPdf([
    'THERMODYNAMICS ENTROPY AND CARNOT ENGINE',
  ]);
  const muDoc = mupdf.Document.openDocument(sourceForRaster, 'application/pdf');
  const pngBytes = Buffer.from(
    muDoc
      .loadPage(0)
      .toPixmap(mupdf.Matrix.scale(2.0, 2.0), mupdf.ColorSpace.DeviceRGB, false, true)
      .asPNG()
  );
  muDoc.destroy();

  const scannedPdf = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.image(pngBytes, 0, 0, { width: 595 });
    doc.end();
  });

  const ocrRes = await extractPdfPagesAndOcr(scannedPdf);
  assert.equal(ocrRes.pageCount, 1);
  assert.equal(ocrRes.ocrPagesCount, 1);
  assert.equal(ocrRes.extractionMode, 'ocr');
  assert.ok(ocrRes.pages[0].usedOcr);
  assert.ok(
    ocrRes.pages[0].text.toUpperCase().includes('THERMODYNAMICS') ||
      ocrRes.pages[0].text.toUpperCase().includes('CARNOT'),
    `Expected OCR text to contain THERMODYNAMICS/CARNOT, got: ${ocrRes.pages[0].text}`
  );
});
