import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { env } from '../config/env.js';
import type { ExportFormat } from '../models/Download.js';
import { sanitizeFileSlug } from '../utils/pdfMagic.js';

export interface ExportQuestionItem {
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  difficulty: string;
  chapter: string;
  topic: string;
  sourceDocumentName: string;
  pageReference?: number | null;
  selectedIndex?: number | null;
}

export interface PaperSettings {
  title: string;
  subject: string;
  studentName: string;
  examDate: string;
  duration: string;
  maxMarks: string;
  instructions: string;
  includePageNumbers: boolean;
  headerText: string;
  footerText: string;
}

export async function generateExportArtifact(options: {
  userId: string;
  format: ExportFormat;
  questions: ExportQuestionItem[];
  settings: PaperSettings;
}): Promise<{ fileName: string; filePath: string; fileSize: number }> {
  const userExportDir = path.join(env.exportDir, options.userId);
  await fsp.mkdir(userExportDir, { recursive: true });

  const slug = sanitizeFileSlug(options.settings.title);
  const ext = options.format === 'docx' ? 'docx' : 'pdf';
  const fileName = `${slug}-${options.format}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const filePath = path.join(userExportDir, fileName);

  if (options.format === 'docx') {
    await buildDocxFile(filePath, options.questions, options.settings);
  } else {
    await buildPdfFile(filePath, options.format, options.questions, options.settings);
  }

  const stat = await fsp.stat(filePath);
  return { fileName, filePath, fileSize: stat.size };
}

async function buildPdfFile(
  filePath: string,
  format: Exclude<ExportFormat, 'docx'>,
  questions: ExportQuestionItem[],
  settings: PaperSettings
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 64, bottom: 60, left: 50, right: 50 },
      bufferPages: true,
      info: {
        Title: settings.title,
        Subject: settings.subject,
        Author: 'PrepGenius AI',
      },
    });

    const stream = fs.createWriteStream(filePath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);
    doc.pipe(stream);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header Title Banner
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#0F172A')
      .text(settings.title, { align: format === 'exam_paper_pdf' ? 'center' : 'left' });

    doc
      .moveDown(0.25)
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#475569')
      .text(
        `Subject: ${settings.subject || 'General'}   |   Questions: ${questions.length}   |   Max Marks: ${
          settings.maxMarks || String(questions.length)
        }`,
        { align: format === 'exam_paper_pdf' ? 'center' : 'left' }
      );

    if (format === 'exam_paper_pdf' || settings.studentName || settings.examDate || settings.duration) {
      doc.moveDown(0.6);
      const boxY = doc.y;
      doc
        .roundedRect(doc.page.margins.left, boxY, pageWidth, 46, 6)
        .strokeColor('#CBD5E1')
        .lineWidth(1)
        .stroke();

      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#334155')
        .text(`Candidate: ${settings.studentName || '________________________'}`, doc.page.margins.left + 12, boxY + 10)
        .text(`Date: ${settings.examDate || '____________'}`, doc.page.margins.left + 255, boxY + 10)
        .text(`Duration: ${settings.duration || '60 mins'}`, doc.page.margins.left + 390, boxY + 10);

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#475569')
        .text(
          `Instructions: ${settings.instructions || 'Select the single best answer for each question.'}`,
          doc.page.margins.left + 12,
          boxY + 26,
          { width: pageWidth - 24, ellipsis: true }
        );

      doc.y = boxY + 58;
    } else {
      doc.moveDown(0.6);
    }

    doc
      .moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.margins.left + pageWidth, doc.y)
      .strokeColor('#E2E8F0')
      .lineWidth(1)
      .stroke();
    doc.moveDown(0.8);

    const includeExplanations = format === 'explanations_pdf';
    const includeInlineKey = format === 'explanations_pdf';

    // Questions Loop
    questions.forEach((q, idx) => {
      if (doc.y > doc.page.height - 170) {
        doc.addPage();
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor('#0F172A')
        .text(`Q${idx + 1}. ${q.question}`, { width: pageWidth });

      if (q.chapter || q.difficulty) {
        doc
          .moveDown(0.15)
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text(
            `[${q.difficulty.toUpperCase()}]  Chapter: ${q.chapter}  •  Source: ${q.sourceDocumentName}${
              q.pageReference ? ` (p. ${q.pageReference})` : ''
            }`
          );
      }

      doc.moveDown(0.3);

      q.options.forEach((opt, optIdx) => {
        const letter = String.fromCharCode(65 + optIdx);
        const isCorrect = optIdx === q.correctAnswerIndex;
        const mark = includeInlineKey && isCorrect ? '  [Correct]' : '';
        doc
          .font(includeInlineKey && isCorrect ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9.8)
          .fillColor(includeInlineKey && isCorrect ? '#047857' : '#1E293B')
          .text(`   ${letter}. ${opt}${mark}`, { width: pageWidth - 14 });
      });

      if (includeExplanations && q.explanation) {
        doc
          .moveDown(0.25)
          .font('Helvetica-Oblique')
          .fontSize(9)
          .fillColor('#334155')
          .text(`   Explanation: ${q.explanation}`, { width: pageWidth - 14 });
      }

      doc.moveDown(0.75);
    });

    // Separate Answer Key Section for answer_key_pdf & explanations_pdf
    if (format === 'answer_key_pdf' || format === 'explanations_pdf') {
      doc.addPage();
      doc
        .font('Helvetica-Bold')
        .fontSize(15)
        .fillColor('#0F172A')
        .text('Answer Key Reference');
      doc.moveDown(0.6);

      questions.forEach((q, idx) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        const letter = String.fromCharCode(65 + q.correctAnswerIndex);
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#0F172A')
          .text(`Q${idx + 1}: Option ${letter}`, { continued: true })
          .font('Helvetica')
          .fillColor('#475569')
          .text(` — ${q.options[q.correctAnswerIndex] || ''}`);
      });
    }

    // Headers, Footers & Page Numbers across all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const oldBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 10;

      if (settings.headerText) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text(settings.headerText, doc.page.margins.left, 28, {
            width: pageWidth,
            align: 'right',
          });
      }

      const footerY = doc.page.height - 36;
      const footerLeft = settings.footerText || 'Generated by PrepGenius AI';
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(footerLeft, doc.page.margins.left, footerY, {
          width: pageWidth / 2,
          align: 'left',
        });

      if (settings.includePageNumbers) {
        doc.text(`Page ${i + 1} of ${range.count}`, doc.page.margins.left + pageWidth / 2, footerY, {
          width: pageWidth / 2,
          align: 'right',
        });
      }

      doc.page.margins.bottom = oldBottom;
    }

    doc.end();
  });
}

async function buildDocxFile(
  filePath: string,
  questions: ExportQuestionItem[],
  settings: PaperSettings
): Promise<void> {
  const children: Array<Paragraph | Table> = [];

  children.push(
    new Paragraph({
      text: settings.title,
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Subject: ${settings.subject || 'General'}  |  Questions: ${questions.length}  |  Max Marks: ${
            settings.maxMarks || String(questions.length)
          }`,
          color: '475569',
          size: 20,
        }),
      ],
    })
  );

  // Paper metadata table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'Student: ', bold: true, size: 19 }),
                    new TextRun({ text: settings.studentName || '____________________', size: 19 }),
                  ],
                }),
              ],
            }),
            new TableCell({
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'Date: ', bold: true, size: 19 }),
                    new TextRun({ text: settings.examDate || '____________', size: 19 }),
                    new TextRun({ text: '   Duration: ', bold: true, size: 19 }),
                    new TextRun({ text: settings.duration || '60 mins', size: 19 }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  if (settings.instructions) {
    children.push(
      new Paragraph({
        spacing: { before: 160, after: 220 },
        children: [
          new TextRun({ text: 'Instructions: ', bold: true, size: 20 }),
          new TextRun({ text: settings.instructions, size: 20, color: '334155' }),
        ],
      })
    );
  }

  questions.forEach((q, idx) => {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 80 },
        children: [
          new TextRun({ text: `Q${idx + 1}. `, bold: true, size: 22 }),
          new TextRun({ text: q.question, bold: true, size: 22 }),
        ],
      })
    );

    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: `[${q.difficulty.toUpperCase()}] Chapter: ${q.chapter} • Source: ${q.sourceDocumentName}${
              q.pageReference ? ` (p. ${q.pageReference})` : ''
            }`,
            size: 16,
            color: '64748B',
          }),
        ],
      })
    );

    q.options.forEach((opt, optIdx) => {
      const letter = String.fromCharCode(65 + optIdx);
      children.push(
        new Paragraph({
          indent: { left: 360 },
          spacing: { after: 45 },
          children: [new TextRun({ text: `${letter}. ${opt}`, size: 20 })],
        })
      );
    });
  });

  // Answer Key & Explanations Section
  children.push(
    new Paragraph({
      text: 'Answer Key & Detailed Explanations',
      heading: HeadingLevel.HEADING_2,
      pageBreakBefore: true,
      spacing: { after: 160 },
    })
  );

  questions.forEach((q, idx) => {
    const letter = String.fromCharCode(65 + q.correctAnswerIndex);
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 40 },
        children: [
          new TextRun({ text: `Q${idx + 1}. Correct Answer: ${letter} `, bold: true, size: 20 }),
          new TextRun({ text: `(${q.options[q.correctAnswerIndex] || ''})`, size: 20 }),
        ],
      })
    );
    children.push(
      new Paragraph({
        indent: { left: 260 },
        spacing: { after: 100 },
        children: [
          new TextRun({ text: 'Explanation: ', bold: true, italics: true, size: 19, color: '334155' }),
          new TextRun({ text: q.explanation || '', italics: true, size: 19, color: '334155' }),
        ],
      })
    );
  });

  const docx = new DocxDocument({
    sections: [{ children }],
  });

  const buffer = await Packer.toBuffer(docx);
  await fsp.writeFile(filePath, buffer);
}
