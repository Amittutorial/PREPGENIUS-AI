import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDocumentPage {
  pageNumber: number;
  text: string;
  charCount: number;
  usedOcr: boolean;
}

export interface IStudyDocument extends Document {
  userId: Types.ObjectId;
  title: string;
  subject: string;
  originalFileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  extractionStatus: 'uploaded' | 'extracting' | 'ocr_running' | 'extracted' | 'failed';
  analysisStatus: 'pending' | 'queued' | 'analyzing' | 'completed' | 'failed';
  processingProgress: number;
  processingMessage: string;
  extractionMode: 'text' | 'ocr' | 'mixed' | 'none';
  ocrPagesCount: number;
  pageCoverage: number;
  pages: IDocumentPage[];
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const documentPageSchema = new Schema<IDocumentPage>(
  {
    pageNumber: { type: Number, required: true },
    text: { type: String, default: '' },
    charCount: { type: Number, default: 0 },
    usedOcr: { type: Boolean, default: false },
  },
  { _id: false }
);

const studyDocumentSchema = new Schema<IStudyDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    subject: { type: String, default: 'General', trim: true, maxlength: 100 },
    originalFileName: { type: String, required: true },
    storedFileName: { type: String, required: true },
    filePath: { type: String, required: true },
    mimeType: { type: String, default: 'application/pdf' },
    fileSize: { type: Number, required: true },
    pageCount: { type: Number, default: 0 },
    extractionStatus: {
      type: String,
      enum: ['uploaded', 'extracting', 'ocr_running', 'extracted', 'failed'],
      default: 'uploaded',
    },
    analysisStatus: {
      type: String,
      enum: ['pending', 'queued', 'analyzing', 'completed', 'failed'],
      default: 'pending',
    },
    processingProgress: { type: Number, default: 0, min: 0, max: 100 },
    processingMessage: { type: String, default: 'Uploaded and awaiting processing' },
    extractionMode: {
      type: String,
      enum: ['text', 'ocr', 'mixed', 'none'],
      default: 'none',
    },
    ocrPagesCount: { type: Number, default: 0 },
    pageCoverage: { type: Number, default: 0 },
    pages: { type: [documentPageSchema], default: [], select: false },
    errorMessage: { type: String },
  },
  { timestamps: true }
);

studyDocumentSchema.index({ userId: 1, createdAt: -1 });
studyDocumentSchema.index({ userId: 1, title: 'text', subject: 'text' });

export const StudyDocument = mongoose.model<IStudyDocument>('Document', studyDocumentSchema);
