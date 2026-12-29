import mongoose, { Schema, Document, Types } from 'mongoose';

export type ExportFormat =
  | 'questions_pdf'
  | 'answer_key_pdf'
  | 'explanations_pdf'
  | 'docx'
  | 'exam_paper_pdf';

export interface IDownload extends Document {
  userId: Types.ObjectId;
  title: string;
  subject: string;
  format: ExportFormat;
  sourceType: 'mcq_set' | 'examination' | 'attempt_results';
  sourceId: Types.ObjectId;
  fileName: string;
  filePath: string;
  fileSize: number;
  questionCount: number;
  settings: {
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
  };
  createdAt: Date;
  updatedAt: Date;
}

const downloadSchema = new Schema<IDownload>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    subject: { type: String, default: 'General' },
    format: {
      type: String,
      enum: ['questions_pdf', 'answer_key_pdf', 'explanations_pdf', 'docx', 'exam_paper_pdf'],
      required: true,
    },
    sourceType: {
      type: String,
      enum: ['mcq_set', 'examination', 'attempt_results'],
      required: true,
    },
    sourceId: { type: Schema.Types.ObjectId, required: true },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileSize: { type: Number, default: 0 },
    questionCount: { type: Number, default: 0 },
    settings: {
      title: String,
      subject: String,
      studentName: String,
      examDate: String,
      duration: String,
      maxMarks: String,
      instructions: String,
      includePageNumbers: { type: Boolean, default: true },
      headerText: String,
      footerText: String,
    },
  },
  { timestamps: true }
);

downloadSchema.index({ userId: 1, createdAt: -1 });

export const Download = mongoose.model<IDownload>('Download', downloadSchema);
