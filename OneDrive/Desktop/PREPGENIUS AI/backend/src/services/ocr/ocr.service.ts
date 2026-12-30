import { createWorker } from 'tesseract.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { ocrImageWithGeminiFallback } from '../gemini/gemini.service.js';

export interface OcrSession {
  recognizePage(pngBuffer: Buffer, pageNumber: number): Promise<string>;
  close(): Promise<void>;
}

export async function createOcrSession(): Promise<OcrSession> {
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await createWorker('eng');
  } catch (err) {
    logger.warn({ err: (err as Error)?.message }, 'Tesseract worker init failed; using fallback OCR');
  }

  return {
    async recognizePage(pngBuffer: Buffer, pageNumber: number): Promise<string> {
      let text = '';
      if (worker) {
        try {
          const result = await worker.recognize(pngBuffer);
          text = (result.data?.text || '').replace(/\s+/g, ' ').trim();
        } catch (err) {
          logger.warn({ pageNumber, err: (err as Error)?.message }, 'Tesseract page OCR failed');
        }
      }

      if (text.length < 20 && env.isGeminiConfigured) {
        try {
          const geminiOcr = await ocrImageWithGeminiFallback(pngBuffer, pageNumber);
          if (geminiOcr.length > text.length) {
            text = geminiOcr;
          }
        } catch (err) {
          logger.warn({ pageNumber, err: (err as Error)?.message }, 'Gemini Vision OCR fallback failed');
        }
      }

      return text;
    },

    async close(): Promise<void> {
      if (worker) {
        await worker.terminate().catch(() => undefined);
      }
    },
  };
}
