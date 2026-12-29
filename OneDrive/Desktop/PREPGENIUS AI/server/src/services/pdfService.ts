import fs from 'fs/promises';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

if (typeof (globalThis as Record<string, unknown>).DOMMatrix === 'undefined') {
  class DOMMatrixPolyfill {
    a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    m11 = 1; m12 = 0; m21 = 0; m22 = 1; m41 = 0; m42 = 0;
    is2D = true; isIdentity = true;
    translate() { return this; }
    scale() { return this; }
    rotate() { return this; }
    multiply() { return this; }
    transformPoint(p: { x: number; y: number }) { return p; }
  }
  (globalThis as Record<string, unknown>).DOMMatrix = DOMMatrixPolyfill;
}

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';
import type { IDocumentPage } from '../models/Document.js';
import { env } from '../config/env.js';
import { ocrImageWithGeminiFallback } from './geminiService.js';

const require = createRequire(import.meta.url);
const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

export interface PdfExtractionResult {
  pageCount: number;
  pages: IDocumentPage[];
  extractionMode: 'text' | 'ocr' | 'mixed' | 'none';
  ocrPagesCount: number;
  pageCoverage: number;
}

export interface TextChunk {
  chunkIndex: number;
  startPage: number;
  endPage: number;
  pageNumbers: number[];
  text: string;
}

const MIN_TEXT_CHARS_FOR_NON_SCANNED = 45;

export async function extractPdfPagesWithOcr(
  filePath: string,
  onProgress?: (progress: number, message: string, phase: 'extracting' | 'ocr_running') => Promise<void>
): Promise<PdfExtractionResult> {
  const fileBuffer = await fs.readFile(filePath);
  const uint8 = new Uint8Array(fileBuffer);

  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pages: IDocumentPage[] = [];
  const pagesNeedingOcr: number[] = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const rawText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    pages.push({
      pageNumber: p,
      text: rawText,
      charCount: rawText.length,
      usedOcr: false,
    });

    if (rawText.length < MIN_TEXT_CHARS_FOR_NON_SCANNED) {
      pagesNeedingOcr.push(p);
    }

    if (onProgress && (p % 5 === 0 || p === pageCount)) {
      const pct = Math.round((p / pageCount) * (pagesNeedingOcr.length > 0 ? 45 : 90));
      await onProgress(pct, `Extracted text from page ${p} of ${pageCount}`, 'extracting');
    }
  }

  let ocrPagesCount = 0;

  if (pagesNeedingOcr.length > 0) {
    if (onProgress) {
      await onProgress(
        48,
        `Detected ${pagesNeedingOcr.length} scanned page(s). Running OCR...`,
        'ocr_running'
      );
    }

    let tesseractWorker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      tesseractWorker = await createWorker('eng');
    } catch (err) {
      console.warn('Tesseract worker initialization failed; will try Gemini Vision OCR fallback:', err);
    }

    try {
      for (let i = 0; i < pagesNeedingOcr.length; i++) {
        const pageNum = pagesNeedingOcr[i];
        try {
          let pngBuffer: Buffer | null = null;
          try {
            const { createCanvas } = await import('@napi-rs/canvas');
            const page = await pdfDoc.getPage(pageNum);
            const viewport = page.getViewport({ scale: 1.8 });
            const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
            const ctx = canvas.getContext('2d');
            await page.render({
              canvasContext: ctx as unknown as CanvasRenderingContext2D,
              canvas: canvas as unknown as HTMLCanvasElement,
              viewport,
            }).promise;
            pngBuffer = canvas.toBuffer('image/png');
          } catch (canvasErr) {
            console.warn('Canvas rendering skipped for page', pageNum, canvasErr);
          }

          let ocrText = '';
          if (tesseractWorker && pngBuffer) {
            try {
              const result = await tesseractWorker.recognize(pngBuffer);
              ocrText = (result.data?.text || '').replace(/\s+/g, ' ').trim();
            } catch {
              ocrText = '';
            }
          }

          if (ocrText.length < 20 && env.isGeminiConfigured && pngBuffer) {
            ocrText = await ocrImageWithGeminiFallback(pngBuffer, pageNum);
          }

          if (ocrText.length > pages[pageNum - 1].text.length) {
            pages[pageNum - 1] = {
              pageNumber: pageNum,
              text: ocrText,
              charCount: ocrText.length,
              usedOcr: true,
            };
            ocrPagesCount++;
          }
        } catch (pageErr) {
          console.warn(`OCR failed on page ${pageNum}:`, pageErr);
        }

        if (onProgress) {
          const pct = 50 + Math.round(((i + 1) / pagesNeedingOcr.length) * 45);
          await onProgress(
            pct,
            `OCR completed for scanned page ${i + 1} of ${pagesNeedingOcr.length}`,
            'ocr_running'
          );
        }
      }
    } finally {
      if (tesseractWorker) {
        await tesseractWorker.terminate().catch(() => undefined);
      }
    }
  }

  await pdfDoc.destroy();

  const pagesWithContent = pages.filter((p) => p.charCount >= 15).length;
  const pageCoverage = pageCount > 0 ? Math.round((pagesWithContent / pageCount) * 100) : 0;

  let extractionMode: PdfExtractionResult['extractionMode'] = 'none';
  if (pagesWithContent === 0) {
    extractionMode = 'none';
  } else if (ocrPagesCount === 0) {
    extractionMode = 'text';
  } else if (ocrPagesCount === pageCount) {
    extractionMode = 'ocr';
  } else {
    extractionMode = 'mixed';
  }

  return {
    pageCount,
    pages,
    extractionMode,
    ocrPagesCount,
    pageCoverage,
  };
}

export function buildPageChunks(pages: IDocumentPage[], maxCharsPerChunk = 12000): TextChunk[] {
  const chunks: TextChunk[] = [];
  let currentTexts: string[] = [];
  let currentPages: number[] = [];
  let currentLen = 0;

  const flush = () => {
    if (currentTexts.length === 0) return;
    chunks.push({
      chunkIndex: chunks.length,
      startPage: currentPages[0],
      endPage: currentPages[currentPages.length - 1],
      pageNumbers: [...currentPages],
      text: currentTexts.join('\n\n'),
    });
    currentTexts = [];
    currentPages = [];
    currentLen = 0;
  };

  for (const page of pages) {
    const clean = page.text.trim();
    if (!clean) continue;
    const formatted = `[PAGE ${page.pageNumber}${page.usedOcr ? ' | OCR' : ''}]\n${clean}`;

    if (formatted.length > maxCharsPerChunk) {
      flush();
      // Split single very dense page cleanly
      for (let start = 0; start < clean.length; start += maxCharsPerChunk - 100) {
        const slice = clean.slice(start, start + maxCharsPerChunk - 100);
        chunks.push({
          chunkIndex: chunks.length,
          startPage: page.pageNumber,
          endPage: page.pageNumber,
          pageNumbers: [page.pageNumber],
          text: `[PAGE ${page.pageNumber}]\n${slice}`,
        });
      }
      continue;
    }

    if (currentLen + formatted.length > maxCharsPerChunk && currentTexts.length > 0) {
      flush();
    }

    currentTexts.push(formatted);
    currentPages.push(page.pageNumber);
    currentLen += formatted.length;
  }

  flush();
  return chunks;
}
