import PDFDocument from 'pdfkit';

export interface ExportQuestionItem {
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  difficulty: string;
  chapter: string;
  topic: string;
  sourceDocumentName: string;
  sourcePage?: number | null;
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

export type PdfExportFormat =
  | 'questions_pdf'
  | 'answer_key_pdf'
  | 'explanations_pdf'
  | 'exam_paper_pdf';

export async function renderQuestionsPdfBuffer(
  format: PdfExportFormat,
  questions: ExportQuestionItem[],
  settings: PaperSettings
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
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

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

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

    // Answer-key-only format outputs concise key + explanations immediately
    if (format === 'answer_key_pdf') {
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('Official Answer Key');
      doc.moveDown(0.6);

      questions.forEach((q, idx) => {
        if (doc.y > doc.page.height - 95) doc.addPage();
        const letter = String.fromCharCode(65 + q.correctAnswerIndex);
        doc
          .font('Helvetica-Bold')
          .fontSize(10)
          .fillColor('#0F172A')
          .text(`Q${idx + 1}. Option ${letter} `, { continued: true })
          .font('Helvetica')
          .fillColor('#334155')
          .text(`— ${q.options[q.correctAnswerIndex] || ''}`);
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#64748B')
          .text(
            `   Chapter: ${q.chapter} • Source: ${q.sourceDocumentName}${
              q.sourcePage ? ` (p. ${q.sourcePage})` : ''
            }`
          );
        doc.moveDown(0.35);
      });
    } else {
      const includeExplanations = format === 'explanations_pdf';

      questions.forEach((q, idx) => {
        if (doc.y > doc.page.height - 170) doc.addPage();

        doc
          .font('Helvetica-Bold')
          .fontSize(10.5)
          .fillColor('#0F172A')
          .text(`Q${idx + 1}. ${q.question}`, { width: pageWidth });

        doc
          .moveDown(0.15)
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text(
            `[${q.difficulty.toUpperCase()}]  Chapter: ${q.chapter}  •  Source: ${q.sourceDocumentName}${
              q.sourcePage ? ` (p. ${q.sourcePage})` : ''
            }`
          );

        doc.moveDown(0.3);

        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          const isCorrect = optIdx === q.correctAnswerIndex;
          const mark = includeExplanations && isCorrect ? '  [Correct]' : '';
          doc
            .font(includeExplanations && isCorrect ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(9.8)
            .fillColor(includeExplanations && isCorrect ? '#047857' : '#1E293B')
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

      if (includeExplanations) {
        doc.addPage();
        doc.font('Helvetica-Bold').fontSize(14).fillColor('#0F172A').text('Quick Answer Key');
        doc.moveDown(0.5);
        questions.forEach((q, idx) => {
          if (doc.y > doc.page.height - 70) doc.addPage();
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
    }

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
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(settings.footerText || 'Generated by PrepGenius AI', doc.page.margins.left, footerY, {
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
