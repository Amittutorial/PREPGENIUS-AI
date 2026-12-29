import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAttemptAnswer {
  questionId: Types.ObjectId;
  selectedIndex: number | null;
  isCorrect: boolean;
  isMarkedForReview: boolean;
  questionSnapshot: {
    question: string;
    options: string[];
    correctAnswerIndex: number;
    explanation: string;
    difficulty: string;
    chapter: string;
    topic: string;
    sourceDocumentName: string;
    pageReference?: number | null;
  };
}

export interface IExamAttempt extends Document {
  userId: Types.ObjectId;
  mode: 'practice' | 'mock_exam' | 'incorrect_review';
  mcqSetId?: Types.ObjectId;
  examinationId?: Types.ObjectId;
  title: string;
  subject: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  rawScore: number;
  netScore: number;
  maxScore: number;
  percentage: number;
  passed: boolean | null;
  negativeMarking: number;
  passingPercentage: number | null;
  timeTakenSeconds: number;
  durationSeconds: number;
  status: 'in_progress' | 'completed';
  startedAt: Date;
  completedAt?: Date;
  answers: IAttemptAnswer[];
  createdAt: Date;
  updatedAt: Date;
}

const attemptAnswerSchema = new Schema<IAttemptAnswer>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    selectedIndex: { type: Number, default: null },
    isCorrect: { type: Boolean, default: false },
    isMarkedForReview: { type: Boolean, default: false },
    questionSnapshot: {
      question: String,
      options: [String],
      correctAnswerIndex: Number,
      explanation: String,
      difficulty: String,
      chapter: String,
      topic: String,
      sourceDocumentName: String,
      pageReference: { type: Number, default: null },
    },
  },
  { _id: false }
);

const examAttemptSchema = new Schema<IExamAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mode: {
      type: String,
      enum: ['practice', 'mock_exam', 'incorrect_review'],
      default: 'practice',
    },
    mcqSetId: { type: Schema.Types.ObjectId, ref: 'MCQSet', index: true },
    examinationId: { type: Schema.Types.ObjectId, ref: 'Examination', index: true },
    title: { type: String, required: true },
    subject: { type: String, default: 'General' },
    totalQuestions: { type: Number, required: true },
    answeredCount: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    incorrectCount: { type: Number, default: 0 },
    unansweredCount: { type: Number, default: 0 },
    rawScore: { type: Number, default: 0 },
    netScore: { type: Number, default: 0 },
    maxScore: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    passed: { type: Boolean, default: null },
    negativeMarking: { type: Number, default: 0 },
    passingPercentage: { type: Number, default: null },
    timeTakenSeconds: { type: Number, default: 0 },
    durationSeconds: { type: Number, default: 1800 },
    status: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
    answers: { type: [attemptAnswerSchema], default: [] },
  },
  { timestamps: true }
);

examAttemptSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const ExamAttempt = mongoose.model<IExamAttempt>('ExamAttempt', examAttemptSchema);
