import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISavedQuestion extends Document {
  userId: Types.ObjectId;
  questionId: Types.ObjectId;
  notes: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const savedQuestionSchema = new Schema<ISavedQuestion>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    notes: { type: String, default: '', maxlength: 500 },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

savedQuestionSchema.index({ userId: 1, questionId: 1 }, { unique: true });

export const SavedQuestion = mongoose.model<ISavedQuestion>('SavedQuestion', savedQuestionSchema);
