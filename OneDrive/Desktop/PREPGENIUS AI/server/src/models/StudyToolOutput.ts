import mongoose, { Schema, Document, Types } from 'mongoose';

export type StudyToolType =
  | 'study_notes'
  | 'chapter_summaries'
  | 'flashcards'
  | 'important_questions'
  | 'pyq_analysis'
  | 'smart_revision'
  | 'study_assistant'
  | 'weak_topics'
  | 'duplicate_detection';

export interface IStudyToolOutput extends Document {
  userId: Types.ObjectId;
  toolType: StudyToolType;
  title: string;
  documentIds: Types.ObjectId[];
  payload: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const studyToolOutputSchema = new Schema<IStudyToolOutput>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    toolType: {
      type: String,
      enum: [
        'study_notes',
        'chapter_summaries',
        'flashcards',
        'important_questions',
        'pyq_analysis',
        'smart_revision',
        'study_assistant',
        'weak_topics',
        'duplicate_detection',
      ],
      required: true,
    },
    title: { type: String, required: true },
    documentIds: [{ type: Schema.Types.ObjectId, ref: 'Document' }],
    payload: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

studyToolOutputSchema.index({ userId: 1, toolType: 1, createdAt: -1 });

export const StudyToolOutput = mongoose.model<IStudyToolOutput>(
  'StudyToolOutput',
  studyToolOutputSchema
);
