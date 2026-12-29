import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { createApp } from '../index.js';
import { User } from '../models/User.js';
import { StudyDocument } from '../models/Document.js';
import { DocumentAnalysis } from '../models/DocumentAnalysis.js';
import { Chapter } from '../models/Chapter.js';
import { Topic } from '../models/Topic.js';
import { MCQSet } from '../models/MCQSet.js';
import { Question } from '../models/Question.js';
import { Examination } from '../models/Examination.js';
import { ExamAttempt } from '../models/ExamAttempt.js';
import { SavedQuestion } from '../models/SavedQuestion.js';
import { Download } from '../models/Download.js';
import { StudyToolOutput } from '../models/StudyToolOutput.js';
import { Notification } from '../models/Notification.js';

async function createSampleStudyPdfBuffer(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('Chapter 1: Foundations of Chemical Thermodynamics');
    doc.moveDown();
    doc
      .fontSize(11)
      .text(
        'Thermodynamics studies energy transformations and spontaneity. A system is the specific portion of the universe under observation, while the surroundings represent everything else.'
      );
    doc.moveDown();
    doc.text(
      'Definition - Enthalpy (H): Enthalpy is a state function defined as H = U + PV, where U is internal energy, P is pressure, and V is volume.'
    );
    doc.moveDown();
    doc.text(
      'First Law of Thermodynamics: Energy cannot be created or destroyed in an isolated system. Mathematically, delta U = q + w, where q is heat absorbed and w is work done on the system.'
    );
    doc.addPage();
    doc.fontSize(18).text('Chapter 2: Entropy, Carnot Efficiency & Gibbs Free Energy');
    doc.moveDown();
    doc
      .fontSize(11)
      .text(
        'Second Law of Thermodynamics: For any spontaneous process, the total entropy of the universe increases (delta S_universe > 0). Entropy (S) measures molecular disorder and accessible microstates.'
      );
    doc.moveDown();
    doc.text(
      'Formula - Carnot Efficiency: The maximum theoretical efficiency of a reversible heat engine operating between a hot reservoir at T_hot and cold reservoir at T_cold (in Kelvin) is eta = 1 - (T_cold / T_hot).'
    );
    doc.moveDown();
    doc.text(
      'Formula - Gibbs Free Energy: delta G = delta H - T * delta S. At constant temperature and pressure, a reaction is spontaneous when delta G < 0, at equilibrium when delta G = 0, and non-spontaneous when delta G > 0.'
    );
    doc.end();
  });
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

test('PrepGenius AI End-to-End API, Extraction, Gemini Analysis, MCQ, Exam & Export Flow', async (t) => {
  process.env.NODE_ENV = 'test';
  await connectDatabase();
  const app = createApp();
  const server = app.listen(0);
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const testEmail = `qa_e2e_${Date.now()}@prepgenius.test`;
  let createdUserId: string | null = null;

  t.after(async () => {
    if (createdUserId) {
      const uid = new mongoose.Types.ObjectId(createdUserId);
      const docs = await StudyDocument.find({ userId: uid });
      for (const d of docs) {
        await fs.unlink(d.filePath).catch(() => undefined);
      }
      const dls = await Download.find({ userId: uid });
      for (const dl of dls) {
        await fs.unlink(dl.filePath).catch(() => undefined);
      }
      await Promise.all([
        User.deleteOne({ _id: uid }),
        StudyDocument.deleteMany({ userId: uid }),
        DocumentAnalysis.deleteMany({ userId: uid }),
        Chapter.deleteMany({ userId: uid }),
        Topic.deleteMany({ userId: uid }),
        MCQSet.deleteMany({ userId: uid }),
        Question.deleteMany({ userId: uid }),
        Examination.deleteMany({ userId: uid }),
        ExamAttempt.deleteMany({ userId: uid }),
        SavedQuestion.deleteMany({ userId: uid }),
        Download.deleteMany({ userId: uid }),
        StudyToolOutput.deleteMany({ userId: uid }),
        Notification.deleteMany({ userId: uid }),
      ]);
    }
    server.close();
    await disconnectDatabase();
  });

  // 1. Health Check
  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { success: boolean; database: string; geminiConfigured: boolean };
  assert.equal(healthJson.success, true);
  assert.equal(healthJson.database, 'connected');
  assert.equal(healthJson.geminiConfigured, true);

  // 2. Register & Cookie Persistence
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'QA Tester',
      email: testEmail,
      password: 'Password123!',
      targetExam: 'Thermodynamics Quiz',
    }),
  });
  assert.equal(regRes.status, 201);
  const setCookie = regRes.headers.get('set-cookie') || '';
  const cookieHeader = setCookie.split(';')[0];
  assert.ok(cookieHeader.startsWith('pg_token='), 'Should set pg_token cookie');
  const regData = (await regRes.json()) as { user: { _id: string } };
  createdUserId = regData.user._id;

  // Verify unauthenticated block
  const unauthRes = await fetch(`${baseUrl}/documents`);
  assert.equal(unauthRes.status, 401);

  // 3. Reject non-PDF spoofed upload
  const fakeForm = new FormData();
  fakeForm.append('files', new Blob(['not a pdf at all'], { type: 'application/pdf' }), 'spoof.pdf');
  const spoofRes = await fetch(`${baseUrl}/documents/upload`, {
    method: 'POST',
    headers: { Cookie: cookieHeader },
    body: fakeForm,
  });
  assert.equal(spoofRes.status, 400);

  // 4. Upload real generated 2-page PDF
  const pdfBuffer = await createSampleStudyPdfBuffer();
  const uploadForm = new FormData();
  uploadForm.append('files', new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' }), 'thermo.pdf');
  uploadForm.append('subject', 'Thermodynamics');
  const uploadRes = await fetch(`${baseUrl}/documents/upload`, {
    method: 'POST',
    headers: { Cookie: cookieHeader },
    body: uploadForm,
  });
  assert.equal(uploadRes.status, 201);
  const uploadJson = (await uploadRes.json()) as { documents: Array<{ _id: string }> };
  const docId = uploadJson.documents[0]._id;

  // Wait for PDF extraction to complete
  let extractedDoc: { extractionStatus: string; pageCount: number } | null = null;
  for (let i = 0; i < 20; i++) {
    const check = await fetch(`${baseUrl}/documents/${docId}`, { headers: { Cookie: cookieHeader } });
    const checkJson = (await check.json()) as { document: { extractionStatus: string; pageCount: number } };
    if (checkJson.document.extractionStatus === 'extracted') {
      extractedDoc = checkJson.document;
      break;
    }
    await sleep(400);
  }
  assert.ok(extractedDoc, 'PDF should finish extracting');
  assert.equal(extractedDoc.pageCount, 2);

  // 5. Run real Gemini Document Analysis
  const analysisStartRes = await fetch(`${baseUrl}/analyses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ documentIds: [docId], title: 'QA Thermo Analysis' }),
  });
  assert.equal(analysisStartRes.status, 202);
  const analysisStartJson = (await analysisStartRes.json()) as { analysis: { _id: string } };
  const analysisId = analysisStartJson.analysis._id;

  let completedAnalysis: { status: string; definitions: unknown[]; formulas: unknown[] } | null = null;
  let chaptersCount = 0;
  for (let i = 0; i < 45; i++) {
    const res = await fetch(`${baseUrl}/analyses/${analysisId}`, { headers: { Cookie: cookieHeader } });
    const json = (await res.json()) as {
      analysis: { status: string; definitions: unknown[]; formulas: unknown[]; errorMessage?: string };
      chapters: unknown[];
    };
    if (json.analysis.status === 'completed') {
      completedAnalysis = json.analysis;
      chaptersCount = json.chapters.length;
      break;
    }
    if (json.analysis.status === 'failed') {
      assert.fail(`Analysis failed: ${json.analysis.errorMessage}`);
    }
    await sleep(1500);
  }
  assert.ok(completedAnalysis, 'Gemini analysis should complete');
  assert.ok(chaptersCount >= 1, 'Should extract chapters');

  // 6. Generate 5 validated MCQs with Gemini
  const mcqStartRes = await fetch(`${baseUrl}/mcqs/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      documentIds: [docId],
      subject: 'Thermodynamics',
      requestedCount: 5,
      difficulty: 'mixed',
      questionTypes: ['conceptual', 'formula', 'definition'],
    }),
  });
  assert.equal(mcqStartRes.status, 202);
  const mcqSetId = ((await mcqStartRes.json()) as { mcqSet: { _id: string } }).mcqSet._id;

  let generatedQuestions: Array<{ _id: string; options: string[]; correctAnswerIndex: number }> = [];
  for (let i = 0; i < 45; i++) {
    const res = await fetch(`${baseUrl}/mcqs/${mcqSetId}`, { headers: { Cookie: cookieHeader } });
    const json = (await res.json()) as {
      mcqSet: { status: string; errorMessage?: string };
      questions: Array<{ _id: string; options: string[]; correctAnswerIndex: number }>;
    };
    if (json.mcqSet.status === 'completed') {
      generatedQuestions = json.questions;
      break;
    }
    if (json.mcqSet.status === 'failed') {
      assert.fail(`MCQ generation failed: ${json.mcqSet.errorMessage}`);
    }
    await sleep(1500);
  }
  assert.equal(generatedQuestions.length, 5, 'Should generate 5 validated MCQs');
  assert.equal(generatedQuestions[0].options.length, 4);

  // 7. Practice Attempt + Submit + Analytics Verification
  const practiceStartRes = await fetch(`${baseUrl}/practice/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ mcqSetId }),
  });
  assert.equal(practiceStartRes.status, 201);
  const attemptId = ((await practiceStartRes.json()) as { attempt: { _id: string } }).attempt._id;

  const submitRes = await fetch(`${baseUrl}/practice/${attemptId}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({
      answers: generatedQuestions.map((q, idx) => ({
        questionId: q._id,
        selectedIndex: idx === 0 ? q.correctAnswerIndex : (q.correctAnswerIndex + 1) % 4,
        isMarkedForReview: false,
      })),
      timeTakenSeconds: 45,
    }),
  });
  assert.equal(submitRes.status, 200);
  const submitJson = (await submitRes.json()) as { attempt: { status: string; correctCount: number } };
  assert.equal(submitJson.attempt.status, 'completed');
  assert.equal(submitJson.attempt.correctCount, 1);

  const analyticsRes = await fetch(`${baseUrl}/analytics/overview`, { headers: { Cookie: cookieHeader } });
  assert.equal(analyticsRes.status, 200);
  const analyticsJson = (await analyticsRes.json()) as {
    stats: { totalDocuments: number; generatedQuestions: number; completedTests: number };
  };
  assert.equal(analyticsJson.stats.totalDocuments, 1);
  assert.equal(analyticsJson.stats.generatedQuestions, 5);
  assert.equal(analyticsJson.stats.completedTests, 1);

  // 8. Export PDF & DOCX
  for (const format of ['explanations_pdf', 'docx'] as const) {
    const expRes = await fetch(`${baseUrl}/downloads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        sourceType: 'mcq_set',
        sourceId: mcqSetId,
        format,
        settings: {
          title: `QA Export ${format}`,
          subject: 'Thermodynamics',
          studentName: 'QA Tester',
          includePageNumbers: true,
        },
      }),
    });
    assert.equal(expRes.status, 201);
    const expJson = (await expRes.json()) as { download: { _id: string; fileSize: number } };
    assert.ok(expJson.download.fileSize > 500, `Exported ${format} should be non-empty`);

    const dlStreamRes = await fetch(`${baseUrl}/downloads/${expJson.download._id}/file`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(dlStreamRes.status, 200);
    const bytes = new Uint8Array(await dlStreamRes.arrayBuffer());
    assert.ok(bytes.length > 500);
  }
});
