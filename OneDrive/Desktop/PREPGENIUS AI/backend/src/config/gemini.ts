import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

let geminiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!env.isGeminiConfigured) {
    throw new AppError(
      'Google Gemini API key is not configured on the backend.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return geminiClient;
}

export const GEMINI_MODEL_CANDIDATES = Array.from(
  new Set([
    env.GEMINI_MODEL,
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
  ])
);
