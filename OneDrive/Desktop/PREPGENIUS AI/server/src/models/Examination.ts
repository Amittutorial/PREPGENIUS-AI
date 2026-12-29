import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IExamination extends Document {
  userId: Types.ObjectId;
  title: string;
  subject: string;
  documentIds: Types.ObjectId[];
  chapterIds: Types.ObjectId[];
  chapterNames: string[];
  mcqSetId?: Types.ObjectId;
  questionIds: Types.ObjectId[];
  questionCount: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  durationMinutes: number;
  negativeMarking: number;
  passingPercentage: number;
  instructions: string;
  createdAt: Date;
  updatedAt: Date;
}

const examinationSchema = new Schema<IExamination>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    chapterIds: [{ type: Schema.Types.ObjectId, ref: 'Chapter' }],
    chapterNames: { type: [String], default: [] },
    mcqSetId: { type: Schema.Types.ObjectId, ref: 'MCQSet' },
    questionIds: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
    questionCount: { type: Number, required: true, min: 1 },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard', 'mixed'], default: 'mixed' },
    durationMinutes: { type: Number, required: true, min: 1, max: 360 },
    negativeMarking: { type: Number, default: 0, min: 0, max: 2 },
    passingPercentage: { type: Number, default: 50, min: 1, max: 100 },
    instructions: {
      type: String,
      default: 'Read every question carefully before selecting your answer. Unanswered questions carry zero penalty.',
    },
  },
  { timestamps: true }
);

examinationSchema.index({ userId: 1, createdAt: -1 });

export const Examination = mongoose.model<IExamination>('Examination', examinationSchema);
