import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IQuestion extends Document {
  userId: Types.ObjectId;
  mcqSetId: Types.ObjectId;
  question: string;
  options: [string, string, string, string];
  correctAnswerIndex: number;
  correctAnswer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: string;
  chapter: string;
  chapterId?: Types.ObjectId;
  topic: string;
  sourceDocumentId?: Types.ObjectId;
  sourceDocumentName: string;
  pageReference?: number | null;
  isEdited: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const questionSchema = new Schema<IQuestion>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mcqSetId: { type: Schema.Types.ObjectId, ref: 'MCQSet', required: true, index: true },
    question: { type: String, required: true, trim: true },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length === 4 && arr.every((o) => o.trim().length > 0),
        message: 'Every MCQ must have exactly 4 non-empty options',
      },
    },
    correctAnswerIndex: { type: Number, required: true, min: 0, max: 3 },
    correctAnswer: { type: String, required: true },
    explanation: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    questionType: { type: String, default: 'conceptual' },
    chapter: { type: String, default: 'General' },
    chapterId: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    topic: { type: String, default: 'General' },
    sourceDocumentId: { type: Schema.Types.ObjectId, ref: 'Document' },
    sourceDocumentName: { type: String, default: 'Uploaded Document' },
    pageReference: { type: Number, default: null },
    isEdited: { type: Boolean, default: false },
  },
  { timestamps: true }
);

questionSchema.index({ userId: 1, mcqSetId: 1 });
questionSchema.index({ userId: 1, chapter: 1, topic: 1 });

export const Question = mongoose.model<IQuestion>('Question', questionSchema);
