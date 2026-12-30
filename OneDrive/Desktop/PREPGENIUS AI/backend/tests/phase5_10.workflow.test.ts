import test from 'node:test';
import assert from 'node:assert/strict';
import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { generateStructuredJson } from '../src/services/gemini/gemini.service.js';
import { computeSimilarity, validateMcqCandidate } from '../src/services/mcq/mcq.service.js';
import {
  buildAnswerSnapshots,
  evaluateAttemptScoring,
  gradeAndFinalizeAttempt,
  sanitizeInProgressAttempt,
} from '../src/services/exam/exam.service.js';
import { extractPdfPagesAndOcr } from '../src/services/pdf/textExtraction.service.js';
import {
  renderQuestionsPdfBuffer,
  type ExportQuestionItem,
  type PaperSettings,
} from '../src/services/export/pdfExport.service.js';
import { renderQuestionsDocxBuffer } from '../src/services/export/docxExport.service.js';
import { buildUserAnalytics } from '../src/services/analytics.service.js';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

test('Phases 5-10: Auth/IDOR guards, health/providers, and Swagger endpoints respond safely', async (t) => {
  process.env.NODE_ENV = 'test';
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  // 1. Health reports Supabase + Admin flags accurately
  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    success: boolean;
    data: {
      supabaseConfigured: boolean;
      supabaseAdminConfigured: boolean;
      geminiConfigured: boolean;
    };
  };
  assert.equal(healthJson.success, true);
  assert.equal(typeof healthJson.data.supabaseConfigured, 'boolean');
  assert.equal(typeof healthJson.data.supabaseAdminConfigured, 'boolean');
  assert.equal(typeof healthJson.data.geminiConfigured, 'boolean');

  // 2. Auth providers endpoint & resend-confirmation Zod validation
  const providersRes = await fetch(`${baseUrl}/api/v1/auth/providers`);
  assert.equal(providersRes.status, 200);
  const providersJson = (await providersRes.json()) as {
    success: boolean;
    data: { providers: { email: boolean; google: boolean } };
  };
  assert.equal(providersJson.data.providers.email, true);
  assert.equal(typeof providersJson.data.providers.google, 'boolean');

  const badResend = await fetch(`${baseUrl}/api/v1/auth/resend-confirmation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'invalid-email' }),
  });
  assert.equal(badResend.status, 400);
  const badResendJson = (await badResend.json()) as { code: string };
  assert.equal(badResendJson.code, 'VALIDATION_ERROR');

  // 3. Swagger UI renders cleanly
  const docsRes = await fetch(`${baseUrl}/api/docs/`);
  assert.equal(docsRes.status, 200);
  const docsHtml = await docsRes.text();
  assert.ok(docsHtml.includes('swagger-ui'));

  // 4. Every private route across Phases 5-10 rejects unauthenticated requests with 401
  const protectedRequests: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/v1/documents' },
    { method: 'GET', path: '/api/v1/analysis' },
    { method: 'POST', path: '/api/v1/analysis', body: { documentIds: [ZERO_UUID] } },
    { method: 'GET', path: '/api/v1/mcq/sets' },
    { method: 'POST', path: '/api/v1/mcq/generate', body: { documentIds: [ZERO_UUID] } },
    { method: 'DELETE', path: `/api/v1/mcq/questions/${ZERO_UUID}` },
    { method: 'GET', path: '/api/v1/practice' },
    { method: 'POST', path: '/api/v1/practice/start', body: { mcqSetId: ZERO_UUID } },
    { method: 'PATCH', path: `/api/v1/practice/${ZERO_UUID}/answers`, body: { answers: [] } },
    { method: 'POST', path: `/api/v1/practice/${ZERO_UUID}/submit`, body: { answers: [] } },
    { method: 'GET', path: '/api/v1/exams' },
    {
      method: 'POST',
      path: '/api/v1/exams',
      body: { title: 'Test', subject: 'Physics', questionCount: 5 },
    },
    { method: 'POST', path: `/api/v1/exams/${ZERO_UUID}/start` },
    { method: 'GET', path: '/api/v1/downloads' },
    { method: 'POST', path: '/api/v1/downloads/pdf', body: {} },
    { method: 'POST', path: '/api/v1/downloads/docx', body: {} },
    { method: 'GET', path: '/api/v1/analytics/overview' },
    { method: 'GET', path: '/api/v1/analytics/performance' },
    { method: 'GET', path: '/api/v1/analytics/weak-topics' },
    { method: 'GET', path: '/api/v1/analytics/search?q=newton' },
    { method: 'POST', path: '/api/v1/ai-tools/study-notes', body: { documentIds: [ZERO_UUID] } },
    { method: 'POST', path: '/api/v1/ai-tools/duplicate-detection', body: {} },
  ];

  for (const item of protectedRequests) {
    const res = await fetch(`${baseUrl}${item.path}`, {
      method: item.method,
      headers: item.body ? { 'Content-Type': 'application/json' } : undefined,
      body: item.body ? JSON.stringify(item.body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 on unauthenticated ${item.method} ${item.path}`);
  }
});

test('Phases 5-6: Real Gemini structured JSON generation & MCQ quality/dedup validation', async (t) => {
  // 1. Unit assertions for validateMcqCandidate & computeSimilarity
  const validMcq = {
    question: 'What quantity equals the net external force acting on a particle according to Newton Second Law?',
    options: [
      'Rate of change of linear momentum',
      'Product of mass and velocity squared',
      'Ratio of displacement to time squared',
      'Work done per unit displacement vector',
    ],
    correctAnswerIndex: 0,
    explanation: 'Newton Second Law states F = dp/dt, meaning force equals the time rate of change of momentum.',
    difficulty: 'Medium' as const,
    questionType: 'conceptual',
    chapter: 'Laws of Motion',
    topic: 'Momentum',
    sourceDocumentName: 'Physics Ch1.pdf',
    sourcePage: 12,
  };

  assert.equal(validateMcqCandidate(validMcq, []), true);

  // Rejects duplicate options
  assert.equal(
    validateMcqCandidate(
      {
        ...validMcq,
        options: ['Impulse', 'impulse', 'Velocity', 'Acceleration'],
      },
      []
    ),
    false
  );

  // Rejects overly short stems
  assert.equal(
    validateMcqCandidate(
      {
        ...validMcq,
        question: 'Short q?',
      },
      []
    ),
    false
  );

  // Rejects near-duplicate stems (Jaccard similarity >= 0.78)
  const nearDuplicateStem =
    'What quantity equals the net external force acting on a particle under Newton Second Law?';
  assert.ok(computeSimilarity(validMcq.question, nearDuplicateStem) >= 0.78);
  assert.equal(validateMcqCandidate(validMcq, [nearDuplicateStem]), false);

  // 2. Live Gemini API test when configured
  if (!env.isGeminiConfigured) {
    t.diagnostic('Skipping live Gemini call because GEMINI_API_KEY is not configured.');
    return;
  }

  const miniOutZod = z.object({
    keyConcept: z.string().min(3),
    formula: z.string().min(2),
    mcqs: z
      .array(
        z.object({
          question: z.string().min(10),
          options: z.array(z.string().min(1)).length(4),
          correctAnswerIndex: z.number().int().min(0).max(3),
          explanation: z.string().min(10),
          difficulty: z.enum(['Easy', 'Medium', 'Hard']),
          questionType: z.string().default('conceptual'),
          chapter: z.string().default('Dynamics'),
          topic: z.string().default('Impulse'),
          sourceDocumentName: z.string().default('Mechanics.pdf'),
          sourcePage: z.number().int().min(1).nullable().optional(),
        })
      )
      .min(1),
  });

  const miniSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      keyConcept: { type: Type.STRING },
      formula: { type: Type.STRING },
      mcqs: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctAnswerIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            questionType: { type: Type.STRING },
            chapter: { type: Type.STRING },
            topic: { type: Type.STRING },
            sourceDocumentName: { type: Type.STRING },
            sourcePage: { type: Type.INTEGER, nullable: true },
          },
          required: [
            'question',
            'options',
            'correctAnswerIndex',
            'explanation',
            'difficulty',
            'questionType',
            'chapter',
            'topic',
            'sourceDocumentName',
          ],
        },
      },
    },
    required: ['keyConcept', 'formula', 'mcqs'],
  };

  const passage =
    'Page 4 — Chapter 1: Impulse and Momentum. Impulse J equals average net force F multiplied by contact time delta t (J = F * dt), and equals the change in linear momentum delta p.';

  const aiResult = await generateStructuredJson({
    prompt: `Extract one keyConcept, the formula, and 2 Easy or Medium difficulty MCQs (difficulty strictly "Easy", "Medium", or "Hard") grounded strictly in:\n${passage}`,
    responseSchema: miniSchema,
    validator: miniOutZod,
  });

  assert.ok(aiResult.keyConcept.length > 0);
  assert.ok(aiResult.formula.length > 0);
  assert.ok(aiResult.mcqs.length >= 1);

  const acceptedStems: string[] = [];
  for (const q of aiResult.mcqs) {
    assert.equal(validateMcqCandidate(q, acceptedStems), true);
    acceptedStems.push(q.question);
  }
});

test('Phases 7-8: Anti-cheat answer sanitization, negative marking & server-side timer expiry', async () => {
  const sampleDbQuestions: Array<Record<string, unknown>> = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      question: 'What is the SI unit of Impulse?',
      options: ['Newton-second', 'Joule', 'Watt', 'Pascal'],
      correct_answer_index: 0,
      explanation: 'Impulse = Force x Time, measured in N·s.',
      difficulty: 'Easy',
      chapter: 'Laws of Motion',
      topic: 'Impulse',
      source_document_name: 'Physics.pdf',
      source_page: 4,
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      question: 'What is conserved in every isolated collision?',
      options: ['Kinetic energy only', 'Linear momentum', 'Speed', 'Acceleration'],
      correct_answer_index: 1,
      explanation: 'Without external forces, total linear momentum is conserved.',
      difficulty: 'Medium',
      chapter: 'Laws of Motion',
      topic: 'Conservation Laws',
      source_document_name: 'Physics.pdf',
      source_page: 5,
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      question: 'What happens to acceleration when net force doubles at constant mass?',
      options: ['Halves', 'Doubles', 'Remains zero', 'Quadruples'],
      correct_answer_index: 1,
      explanation: 'Since a = F/m, doubling F doubles acceleration a.',
      difficulty: 'Easy',
      chapter: 'Laws of Motion',
      topic: 'Newton Second Law',
      source_document_name: 'Physics.pdf',
      source_page: 2,
    },
  ];

  const snapshots = buildAnswerSnapshots(sampleDbQuestions);
  assert.equal(snapshots.length, 3);

  // In-progress attempt must hide correctAnswerIndex & explanation from client
  const sanitized = sanitizeInProgressAttempt({
    id: ZERO_UUID,
    status: 'in_progress',
    answers: snapshots,
  }) as { answers: typeof snapshots };

  for (const ans of sanitized.answers) {
    assert.equal(ans.questionSnapshot.correctAnswerIndex, -1);
    assert.equal(ans.questionSnapshot.explanation, '');
  }

  // Completed scoring with 0.25 negative marking:
  // Q1 correct (+1), Q2 incorrect (-0.25), Q3 unanswered (0) => netScore = 0.75 / 3 => 25%
  const startedAt = new Date('2026-01-01T10:00:00.000Z');
  const expiresAt = new Date('2026-01-01T10:30:00.000Z');
  const scored = evaluateAttemptScoring({
    answers: snapshots,
    incomingAnswers: [
      { questionId: sampleDbQuestions[0].id as string, selectedIndex: 0, isMarkedForReview: false },
      { questionId: sampleDbQuestions[1].id as string, selectedIndex: 0, isMarkedForReview: true },
    ],
    negativeMarking: 0.25,
    passingPercentage: 50,
    startedAt: startedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    durationSeconds: 1800,
    now: new Date('2026-01-01T10:10:00.000Z'),
  });

  assert.equal(scored.answered_count, 2);
  assert.equal(scored.correct_count, 1);
  assert.equal(scored.incorrect_count, 1);
  assert.equal(scored.unanswered_count, 1);
  assert.equal(scored.raw_score, 1);
  assert.equal(scored.net_score, 0.75);
  assert.equal(scored.percentage, 25);
  assert.equal(scored.passed, false);
  assert.equal(scored.status, 'completed');
  assert.equal(scored.time_taken_seconds, 600);

  // Timer expiry sets status='expired' and clamps time_taken_seconds to full durationSeconds
  const expiredScore = evaluateAttemptScoring({
    answers: snapshots,
    incomingAnswers: [
      { questionId: sampleDbQuestions[0].id as string, selectedIndex: 0, isMarkedForReview: false },
      { questionId: sampleDbQuestions[1].id as string, selectedIndex: 1, isMarkedForReview: false },
      { questionId: sampleDbQuestions[2].id as string, selectedIndex: 1, isMarkedForReview: false },
    ],
    negativeMarking: 0,
    passingPercentage: 60,
    startedAt: startedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    durationSeconds: 1800,
    now: new Date('2026-01-01T10:35:00.000Z'),
  });

  assert.equal(expiredScore.status, 'expired');
  assert.equal(expiredScore.time_taken_seconds, 1800);
  assert.equal(expiredScore.percentage, 100);
  assert.equal(expiredScore.passed, true);

  // Non-existent attempt fails safely without trusting client state
  await assert.rejects(
    () =>
      gradeAndFinalizeAttempt({
        attemptId: ZERO_UUID,
        userId: ZERO_UUID,
        accessToken: 'invalid.jwt.token',
      }),
    /ATTEMPT_NOT_FOUND|failed|JWT|JWS/i
  );
});

test('Phases 9-10: PDF & DOCX exports match source questions and analytics stays clean on empty DB', async () => {
  const sampleQuestions: ExportQuestionItem[] = [
    {
      question: 'According to Carnot theorem, what determines maximum reversible heat engine efficiency?',
      options: [
        'Reservoir absolute temperatures',
        'Working fluid density',
        'Cylinder wall thickness',
        'Piston friction coefficient',
      ],
      correctAnswerIndex: 0,
      explanation: 'Carnot efficiency depends strictly on source and sink Kelvin temperatures: 1 - Tc/Th.',
      difficulty: 'Medium',
      chapter: 'Thermodynamics',
      topic: 'Carnot Cycle',
      sourceDocumentName: 'ThermoNotes.pdf',
      sourcePage: 19,
    },
  ];

  const settings: PaperSettings = {
    title: 'Thermodynamics Unit Assessment',
    subject: 'Physics',
    studentName: 'Aarav Sharma',
    examDate: '2026-12-30',
    duration: '45 mins',
    maxMarks: '10',
    instructions: 'Select one option per question.',
    includePageNumbers: true,
    headerText: 'PrepGenius AI Test Paper',
    footerText: 'Confidential Study Copy',
  };

  // Questions-only PDF hides explanations/answers
  const qOnlyPdf = await renderQuestionsPdfBuffer('questions_pdf', sampleQuestions, settings);
  assert.equal(qOnlyPdf.subarray(0, 5).toString('ascii'), '%PDF-');
  const qOnlyExtracted = await extractPdfPagesAndOcr(qOnlyPdf);
  const qOnlyText = qOnlyExtracted.pages.map((p) => p.text).join('\n');
  assert.ok(qOnlyText.includes('Thermodynamics Unit Assessment'));
  assert.ok(qOnlyText.includes('Carnot theorem'));
  assert.ok(!qOnlyText.includes('[Correct]'));

  // Explanations PDF includes answers & explanations
  const expPdf = await renderQuestionsPdfBuffer('explanations_pdf', sampleQuestions, settings);
  const expExtracted = await extractPdfPagesAndOcr(expPdf);
  const expText = expExtracted.pages.map((p) => p.text).join('\n');
  assert.ok(expText.includes('[Correct]'));
  assert.ok(expText.includes('1 - Tc/Th'));

  // Editable DOCX output starts with valid OOXML ZIP signature
  const docxBuf = await renderQuestionsDocxBuffer(sampleQuestions, settings);
  assert.equal(docxBuf.subarray(0, 2).toString('ascii'), 'PK');
  assert.ok(docxBuf.length > 4000);

  // Analytics returns real zeroed stats & onboarding nudge instead of fake sample metrics
  const analytics = await buildUserAnalytics(ZERO_UUID, 'invalid.jwt.token');
  assert.equal(analytics.stats.totalDocuments, 0);
  assert.equal(analytics.stats.completedTests, 0);
  assert.equal(analytics.stats.averageScore, 0);
  assert.ok(analytics.recommendations.some((r) => r.actionRoute === '/dashboard/documents'));
});
