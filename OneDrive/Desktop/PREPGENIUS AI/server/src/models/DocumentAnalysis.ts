import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IDefinitionItem {
  term: string;
  definition: string;
  context?: string;
  pageReference?: number;
  documentId?: Types.ObjectId;
  documentTitle?: string;
}

export interface IFormulaItem {
  name: string;
  expression: string;
  variables?: string;
  usageNotes?: string;
  pageReference?: number;
  documentId?: Types.ObjectId;
  documentTitle?: string;
}

export interface IKeyConceptItem {
  concept: string;
  relatedConcepts: string[];
  description: string;
  pageReference?: number;
  documentId?: Types.ObjectId;
  documentTitle?: string;
}

export interface IRepeatedTopicItem {
  topic: string;
  occurrences: number;
  documentTitles: string[];
  notes: string;
}

export interface IDocumentAnalysis extends Document {
  userId: Types.ObjectId;
  analysisType: 'single' | 'combined';
  title: string;
  documentIds: Types.ObjectId[];
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  currentPhase: string;
  chunksTotal: number;
  chunksCompleted: number;
  pagesProcessed: number;
  totalPages: number;
  summary: string;
  definitions: IDefinitionItem[];
  formulas: IFormulaItem[];
  keyConcepts: IKeyConceptItem[];
  repeatedTopics: IRepeatedTopicItem[];
  overlappingConcepts: IRepeatedTopicItem[];
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const documentAnalysisSchema = new Schema<IDocumentAnalysis>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    analysisType: { type: String, enum: ['single', 'combined'], default: 'single' },
    title: { type: String, required: true, trim: true },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document', required: true }],
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'failed'],
      default: 'queued',
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    currentPhase: { type: String, default: 'Queued for processing' },
    chunksTotal: { type: Number, default: 0 },
    chunksCompleted: { type: Number, default: 0 },
    pagesProcessed: { type: Number, default: 0 },
    totalPages: { type: Number, default: 0 },
    summary: { type: String, default: '' },
    definitions: [
      {
        term: String,
        definition: String,
        context: String,
        pageReference: Number,
        documentId: { type: Schema.Types.ObjectId, ref: 'Document' },
        documentTitle: String,
      },
    ],
    formulas: [
      {
        name: String,
        expression: String,
        variables: String,
        usageNotes: String,
        pageReference: Number,
        documentId: { type: Schema.Types.ObjectId, ref: 'Document' },
        documentTitle: String,
      },
    ],
    keyConcepts: [
      {
        concept: String,
        relatedConcepts: [String],
        description: String,
        pageReference: Number,
        documentId: { type: Schema.Types.ObjectId, ref: 'Document' },
        documentTitle: String,
      },
    ],
    repeatedTopics: [
      {
        topic: String,
        occurrences: Number,
        documentTitles: [String],
        notes: String,
      },
    ],
    overlappingConcepts: [
      {
        topic: String,
        occurrences: Number,
        documentTitles: [String],
        notes: String,
      },
    ],
    errorMessage: { type: String },
  },
  { timestamps: true }
);

documentAnalysisSchema.index({ userId: 1, createdAt: -1 });
documentAnalysisSchema.index({ userId: 1, documentIds: 1 });

export const DocumentAnalysis = mongoose.model<IDocumentAnalysis>(
  'DocumentAnalysis',
  documentAnalysisSchema
);
