# PrepGenius AI

> **Upload. Understand. Practice. Achieve.**  
> AI-powered educational platform that transforms uploaded PDFs into structured chapter/topic analyses, validated MCQs, interactive practice tests, full-screen mock examinations, and custom PDF/DOCX exports using Google Gemini AI.

## Architecture

- **Frontend (`client/`)**: React 19, Vite, TypeScript, Tailwind CSS v4, custom glassmorphism CSS variables (`tokens.css` & `glass.css`), Framer Motion, React Router, TanStack Query, PDF.js preview, Lucide icons.
- **Backend (`server/`)**: Node.js, Express 5, TypeScript, MongoDB + Mongoose, JWT HTTP-only cookie auth (+ optional Google OAuth), Multer + PDF magic-byte validation, `pdfjs-dist` + `tesseract.js` OCR + Gemini Vision OCR fallback, structured JSON Gemini integration (`@google/genai`), PDFKit & `docx` export engines.

## Quick Start

1. **Install dependencies** (already installed if cloned locally; otherwise run):
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. **Configure environment variables**:
   - Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`.
   - Copy `client/.env.example` to `client/.env` (`VITE_API_URL=/api` for local dev proxy).

3. **Run development servers** (ensure local MongoDB is running on port `27017`):
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api/health`

4. **Typecheck, Test & Production Build**:
   ```bash
   npm run lint
   npm --prefix server test
   npm run build
   ```

## Deployment

- **Frontend**: Deploy `client/` to Vercel (`vercel.json` SPA rewrites included). Set `VITE_API_URL` to your deployed backend `/api` URL.
- **Backend**: Deploy `server/` to Render, Railway, or Fly.io with managed MongoDB Atlas and persistent or object storage for PDFs/exports. Set `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`.
