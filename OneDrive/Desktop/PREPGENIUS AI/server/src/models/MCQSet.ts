import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IMCQSet extends Document {
  userId: Types.ObjectId;
  title: string;
  subject: string;
  documentIds: Types.ObjectId[];
  analysisId?: Types.ObjectId;
  chapterIds: Types.ObjectId[];
  topicNames: string[];
  customTopics: string[];
  coverageMode: 'complete' | 'chapters' | 'important_topics' | 'selected_pdfs' | 'custom_topics';
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  questionTypes: string[];
  requestedCount: number;
  generatedCount: number;
  status: 'generating' | 'completed' | 'failed';
  progress: number;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const mcqSetSchema = new Schema<IMCQSet>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    subject: { type: String, default: 'General', trim: true },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    analysisId: { type: Schema.Types.ObjectId, ref: 'DocumentAnalysis' },
    chapterIds: [{ type: Schema.Types.ObjectId, ref: 'Chapter' }],
    topicNames: { type: [String], default: [] },
    customTopics: { type: [String], default: [] },
    coverageMode: {
      type: String,
      enum: ['complete', 'chapters', 'important_topics', 'selected_pdfs', 'custom_topics'],
      default: 'complete',
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard', 'mixed'],
      default: 'mixed',
    },
    questionTypes: { type: [String], default: ['conceptual', 'application'] },
    requestedCount: { type: Number, required: true, min: 1, max: 100 },
    generatedCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['generating', 'completed', 'failed'],
      default: 'generating',
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    errorMessage: { type: String },
  },
  { timestamps: true }
);

mcqSetSchema.index({ userId: 1, createdAt: -1 });

export const MCQSet = mongoose.model<IMCQSet>('MCQSet', mcqSetSchema);
