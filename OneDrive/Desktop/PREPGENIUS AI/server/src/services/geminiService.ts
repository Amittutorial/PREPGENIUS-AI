import { GoogleGenAI, type Schema } from '@google/genai';
import type { ZodType, ZodTypeDef } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

let clientInstance: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!env.isGeminiConfigured) {
    throw new AppError(
      'Google Gemini API key is not configured on the server.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  if (!clientInstance) {
    clientInstance = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return clientInstance;
}

const FALLBACK_MODELS = [
  env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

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
    msg.includes('econnreset')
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
}): Promise<T> {
  const ai = getClient();
  let lastError: unknown;

  for (const model of FALLBACK_MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.prompt,
          config: {
            systemInstruction: options.systemInstruction,
            temperature: options.temperature ?? 0.25,
            responseMimeType: 'application/json',
            responseSchema: options.responseSchema,
          },
        });

        const text = response.text;
        if (!text) {
          throw new Error('Gemini returned an empty response payload');
        }

        const parsedJson = JSON.parse(extractJsonText(text));
        return options.validator.parse(parsedJson);
      } catch (err) {
        lastError = err;
        if (isModelUnavailableError(err)) {
          break; // Try next fallback model
        }
        if (attempt < 2 && (isRetryableError(err) || err instanceof SyntaxError)) {
          await sleep(1200 * Math.pow(2, attempt));
          continue;
        }
        if (attempt < 2) {
          // Retry once on schema drift
          await sleep(800);
          continue;
        }
      }
    }
  }

  const msg = lastError instanceof Error ? lastError.message : 'Gemini request failed';
  throw new AppError(`AI processing error: ${msg}`, 502, 'AI_PROCESSING_FAILED');
}

export async function generateTextContent(options: {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
}): Promise<string> {
  const ai = getClient();
  let lastError: unknown;

  for (const model of FALLBACK_MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.prompt,
          config: {
            systemInstruction: options.systemInstruction,
            temperature: options.temperature ?? 0.4,
          },
        });
        if (!response.text) {
          throw new Error('Empty response from Gemini');
        }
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
  throw new AppError(`AI processing error: ${msg}`, 502, 'AI_PROCESSING_FAILED');
}

export async function ocrImageWithGeminiFallback(pngBuffer: Buffer, pageNumber: number): Promise<string> {
  const ai = getClient();
  const base64 = pngBuffer.toString('base64');

  for (const model of FALLBACK_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'image/png',
                  data: base64,
                },
              },
              {
                text: `Transcribe all legible academic text, headings, definitions, and mathematical formulas from page ${pageNumber} verbatim. Do not invent or summarize.`,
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
