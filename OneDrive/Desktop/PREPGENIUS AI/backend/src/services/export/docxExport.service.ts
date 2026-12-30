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
import type { ExportQuestionItem, PaperSettings } from './pdfExport.service.js';

export async function renderQuestionsDocxBuffer(
  questions: ExportQuestionItem[],
  settings: PaperSettings
): Promise<Buffer> {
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
              q.sourcePage ? ` (p. ${q.sourcePage})` : ''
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

  const docx = new DocxDocument({ sections: [{ children }] });
  return Packer.toBuffer(docx);
}
