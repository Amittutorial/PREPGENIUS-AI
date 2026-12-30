import * as mupdf from 'mupdf';
import type { DocumentPageData } from '../../types/domain.js';
import { AppError } from '../../utils/AppError.js';
import { createOcrSession } from '../ocr/ocr.service.js';

export interface PdfExtractionResult {
  pageCount: number;
  pages: DocumentPageData[];
  failedPages: number[];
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

const MIN_CHARS_FOR_TEXT_PAGE = 45;

export async function extractPdfPagesAndOcr(
  pdfBuffer: Buffer,
  onProgress?: (
    progress: number,
    message: string,
    phase: 'extracting' | 'ocr_running'
  ) => Promise<void>
): Promise<PdfExtractionResult> {
  let doc: mupdf.Document;
  try {
    doc = mupdf.Document.openDocument(pdfBuffer, 'application/pdf');
  } catch {
    throw new AppError('PDF file could not be opened or is corrupted.', 400, 'CORRUPTED_PDF');
  }

  try {
    if (doc.needsPassword()) {
      throw new AppError('Encrypted PDFs require unlocking before processing.', 400, 'ENCRYPTED_PDF');
    }

    const pageCount = doc.countPages();
    if (pageCount <= 0) {
      throw new AppError('PDF document contains no pages.', 400, 'EMPTY_PDF');
    }

    const pages: DocumentPageData[] = [];
    const pagesNeedingOcr: number[] = [];
    const failedPagesSet = new Set<number>();

    for (let i = 0; i < pageCount; i++) {
      const pageNum = i + 1;
      try {
        const page = doc.loadPage(i);
        const rawText = page
          .toStructuredText('preserve-whitespace')
          .asText()
          .replace(/\s+/g, ' ')
          .trim();

        pages.push({
          pageNumber: pageNum,
          text: rawText,
          charCount: rawText.length,
          usedOcr: false,
        });

        if (rawText.length < MIN_CHARS_FOR_TEXT_PAGE) {
          pagesNeedingOcr.push(pageNum);
        }
      } catch {
        pages.push({
          pageNumber: pageNum,
          text: '',
          charCount: 0,
          usedOcr: false,
          ocrFailed: true,
        });
        pagesNeedingOcr.push(pageNum);
      }

      if (onProgress && (pageNum % 5 === 0 || pageNum === pageCount)) {
        const pct = Math.round((pageNum / pageCount) * (pagesNeedingOcr.length > 0 ? 45 : 92));
        await onProgress(pct, `Extracted selectable text from page ${pageNum} of ${pageCount}`, 'extracting');
      }
    }

    let ocrPagesCount = 0;

    if (pagesNeedingOcr.length > 0) {
      if (onProgress) {
        await onProgress(
          48,
          `Detected ${pagesNeedingOcr.length} scanned/low-text page(s). Running OCR...`,
          'ocr_running'
        );
      }

      const ocrSession = await createOcrSession();
      try {
        for (let idx = 0; idx < pagesNeedingOcr.length; idx++) {
          const pageNum = pagesNeedingOcr[idx];
          try {
            const page = doc.loadPage(pageNum - 1);
            const pixmap = page.toPixmap(
              mupdf.Matrix.scale(2.0, 2.0),
              mupdf.ColorSpace.DeviceRGB,
              false,
              true
            );
            const pngBuffer = Buffer.from(pixmap.asPNG());
            const ocrText = await ocrSession.recognizePage(pngBuffer, pageNum);

            if (ocrText.length > pages[pageNum - 1].text.length) {
              pages[pageNum - 1] = {
                pageNumber: pageNum,
                text: ocrText,
                charCount: ocrText.length,
                usedOcr: true,
              };
              ocrPagesCount++;
            } else if (pages[pageNum - 1].charCount < 10) {
              failedPagesSet.add(pageNum);
              pages[pageNum - 1].ocrFailed = true;
            }
          } catch {
            if (pages[pageNum - 1].charCount < 10) {
              failedPagesSet.add(pageNum);
              pages[pageNum - 1].ocrFailed = true;
            }
          }

          if (onProgress) {
            const pct = 50 + Math.round(((idx + 1) / pagesNeedingOcr.length) * 45);
            await onProgress(
              pct,
              `OCR processed ${idx + 1} of ${pagesNeedingOcr.length} scanned page(s)`,
              'ocr_running'
            );
          }
        }
      } finally {
        await ocrSession.close();
      }
    }

    const pagesWithContent = pages.filter((p) => p.charCount >= 15).length;
    const pageCoverage = Math.round((pagesWithContent / pageCount) * 10000) / 100;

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
      failedPages: Array.from(failedPagesSet).sort((a, b) => a - b),
      extractionMode,
      ocrPagesCount,
      pageCoverage,
    };
  } finally {
    doc.destroy();
  }
}

export function buildPageChunks(pages: DocumentPageData[], maxCharsPerChunk = 12000): TextChunk[] {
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
