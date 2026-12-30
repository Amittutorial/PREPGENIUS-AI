import type { Schema } from '@google/genai';
import type { ZodType, ZodTypeDef } from 'zod';
import { GEMINI_MODEL_CANDIDATES, getGeminiClient } from '../../config/gemini.js';
import { AppError } from '../../utils/AppError.js';
import { logger } from '../../utils/logger.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('fetch failed')
  );
}

function isModelUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('404') || msg.includes('not_found') || msg.includes('no longer available');
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

export async function generateStructuredJson<T>(options: {
  prompt: string;
  systemInstruction?: string;
  responseSchema: Schema;
  validator: ZodType<T, ZodTypeDef, unknown>;
  temperature?: number;
  timeoutMs?: number;
}): Promise<T> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (const model of GEMINI_MODEL_CANDIDATES) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents: options.prompt,
            config: {
              systemInstruction: options.systemInstruction,
              temperature: options.temperature ?? 0.2,
              responseMimeType: 'application/json',
              responseSchema: options.responseSchema,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Gemini request timed out')), options.timeoutMs ?? 60_000)
          ),
        ]);

        const text = response.text;
        if (!text) {
          throw new Error('Gemini returned an empty response payload');
        }

        const parsedJson = JSON.parse(extractJsonText(text));
        return options.validator.parse(parsedJson);
      } catch (err) {
        lastError = err;
        if (isModelUnavailableError(err)) {
          logger.warn({ model }, 'Gemini model unavailable, trying next candidate');
          break;
        }
        if (attempt < 2 && (isRetryableError(err) || err instanceof SyntaxError)) {
          await sleep(1200 * Math.pow(2, attempt));
          continue;
        }
        if (attempt < 2) {
          await sleep(750);
          continue;
        }
      }
    }
  }

  const msg = lastError instanceof Error ? lastError.message : 'Gemini structured generation failed';
  throw new AppError(`AI processing failed: ${msg}`, 502, 'AI_PROCESSING_FAILED');
}

export async function generateTextContent(options: {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
}): Promise<string> {
  const ai = getGeminiClient();
  let lastError: unknown;

  for (const model of GEMINI_MODEL_CANDIDATES) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.prompt,
          config: {
            systemInstruction: options.systemInstruction,
            temperature: options.temperature ?? 0.35,
          },
        });
        if (!response.text) throw new Error('Empty response from Gemini');
        return response.text.trim();
      } catch (err) {
        lastError = err;
        if (isModelUnavailableError(err)) break;
        if (attempt < 2 && isRetryableError(err)) {
          await sleep(1200 * Math.pow(2, attempt));
          continue;
        }
        break;
      }
    }
  }

  const msg = lastError instanceof Error ? lastError.message : 'Gemini text generation failed';
  throw new AppError(`AI processing failed: ${msg}`, 502, 'AI_PROCESSING_FAILED');
}

export async function ocrImageWithGeminiFallback(
  pngBuffer: Buffer,
  pageNumber: number
): Promise<string> {
  const ai = getGeminiClient();
  const base64 = pngBuffer.toString('base64');

  for (const model of GEMINI_MODEL_CANDIDATES) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/png', data: base64 } },
              {
                text: `Transcribe all legible academic text, headings, definitions, and mathematical formulas from page ${pageNumber} verbatim. Do not summarize or invent content.`,
              },
            ],
          },
        ],
        config: { temperature: 0.1 },
      });
      if (response.text) return response.text.trim();
    } catch (err) {
      if (isModelUnavailableError(err)) continue;
      break;
    }
  }
  return '';
}
