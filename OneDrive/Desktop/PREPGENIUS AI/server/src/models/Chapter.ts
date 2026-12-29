import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IChapter extends Document {
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  analysisId: Types.ObjectId;
  chapterNumber: number;
  title: string;
  summary: string;
  startPage: number;
  endPage: number;
  keyPoints: string[];
  sourceDocumentTitle: string;
  createdAt: Date;
  updatedAt: Date;
}

const chapterSchema = new Schema<IChapter>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: 'DocumentAnalysis', required: true, index: true },
    chapterNumber: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    startPage: { type: Number, default: 1 },
    endPage: { type: Number, default: 1 },
    keyPoints: { type: [String], default: [] },
    sourceDocumentTitle: { type: String, default: '' },
  },
  { timestamps: true }
);

chapterSchema.index({ userId: 1, documentId: 1, chapterNumber: 1 });

export const Chapter = mongoose.model<IChapter>('Chapter', chapterSchema);
