import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ITopic extends Document {
  userId: Types.ObjectId;
  documentId: Types.ObjectId;
  analysisId: Types.ObjectId;
  chapterId?: Types.ObjectId;
  chapterTitle: string;
  name: string;
  summary: string;
  importance: 'high' | 'medium' | 'low';
  importanceScore: number;
  isRepeated: boolean;
  repetitionCount: number;
  pageReferences: number[];
  relatedTopicNames: string[];
  sourceDocumentTitle: string;
  createdAt: Date;
  updatedAt: Date;
}

const topicSchema = new Schema<ITopic>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    analysisId: { type: Schema.Types.ObjectId, ref: 'DocumentAnalysis', required: true, index: true },
    chapterId: { type: Schema.Types.ObjectId, ref: 'Chapter', index: true },
    chapterTitle: { type: String, default: 'General' },
    name: { type: String, required: true, trim: true },
    summary: { type: String, default: '' },
    importance: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    importanceScore: { type: Number, default: 50, min: 1, max: 100 },
    isRepeated: { type: Boolean, default: false },
    repetitionCount: { type: Number, default: 1 },
    pageReferences: { type: [Number], default: [] },
    relatedTopicNames: { type: [String], default: [] },
    sourceDocumentTitle: { type: String, default: '' },
  },
  { timestamps: true }
);

topicSchema.index({ userId: 1, importanceScore: -1 });
topicSchema.index({ userId: 1, name: 'text' });

export const Topic = mongoose.model<ITopic>('Topic', topicSchema);
