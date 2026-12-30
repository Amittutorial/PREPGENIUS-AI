export type ThemeMode = 'dark' | 'light';

export interface User {
  _id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  targetExam: string;
  bio: string;
  themePreference: ThemeMode;
  googleId?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export interface StudyDocument {
  _id: string;
  title: string;
  subject: string;
  originalFileName: string;
  fileSize: number;
  pageCount: number;
  extractionStatus: 'uploaded' | 'extracting' | 'ocr_running' | 'extracted' | 'failed';
  analysisStatus: 'pending' | 'queued' | 'analyzing' | 'completed' | 'failed';
  processingProgress: number;
  processingMessage: string;
  extractionMode: 'text' | 'ocr' | 'mixed' | 'none';
  ocrPagesCount: number;
  pageCoverage: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChapterItem {
  _id: string;
  documentId: string;
  analysisId: string;
  chapterNumber: number;
  title: string;
  summary: string;
  startPage: number;
  endPage: number;
  keyPoints: string[];
  sourceDocumentTitle: string;
}

export interface TopicItem {
  _id: string;
  documentId: string;
  analysisId: string;
  chapterId?: string;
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
}

export interface DocumentAnalysis {
  _id: string;
  analysisType: 'single' | 'combined';
  title: string;
  documentIds: string[];
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  currentPhase: string;
  chunksTotal: number;
  chunksCompleted: number;
  pagesProcessed: number;
  totalPages: number;
  summary: string;
  definitions: Array<{
    term: string;
    definition: string;
    context?: string;
    pageReference?: number;
    documentId?: string;
    documentTitle?: string;
  }>;
  formulas: Array<{
    name: string;
    expression: string;
    variables?: string;
    usageNotes?: string;
    pageReference?: number;
    documentId?: string;
    documentTitle?: string;
  }>;
  keyConcepts: Array<{
    concept: string;
    relatedConcepts: string[];
    description: string;
    pageReference?: number;
    documentId?: string;
    documentTitle?: string;
  }>;
  repeatedTopics: Array<{
    topic: string;
    occurrences: number;
    documentTitles: string[];
    notes: string;
  }>;
  overlappingConcepts: Array<{
    topic: string;
    occurrences: number;
    documentTitles: string[];
    notes: string;
  }>;
  errorMessage?: string;
  createdAt: string;
}

export interface MCQSet {
  _id: string;
  title: string;
  subject: string;
  documentIds: string[];
  chapterIds: string[];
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
  createdAt: string;
}

export interface MCQQuestion {
  _id: string;
  mcqSetId: string;
  question: string;
  options: [string, string, string, string];
  correctAnswerIndex: number;
  correctAnswer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: string;
  chapter: string;
  chapterId?: string;
  topic: string;
  sourceDocumentId?: string;
  sourceDocumentName: string;
  pageReference?: number | null;
  isEdited: boolean;
  isSaved?: boolean;
}

export interface Examination {
  _id: string;
  title: string;
  subject: string;
  documentIds: string[];
  chapterIds: string[];
  chapterNames: string[];
  mcqSetId?: string;
  questionIds: string[];
  questionCount: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  durationMinutes: number;
  negativeMarking: number;
  passingPercentage: number;
  instructions: string;
  createdAt: string;
}

export interface AttemptAnswer {
  questionId: string;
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

export interface ExamAttempt {
  _id: string;
  mode: 'practice' | 'mock_exam' | 'incorrect_review';
  mcqSetId?: string;
  examinationId?: string;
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
  status: 'in_progress' | 'completed' | 'expired';
  startedAt: string;
  completedAt?: string;
  answers: AttemptAnswer[];
}

export interface SavedQuestionRecord {
  _id: string;
  questionId: MCQQuestion;
  notes: string;
  tags: string[];
  createdAt: string;
}

export interface DownloadRecord {
  _id: string;
  title: string;
  subject: string;
  format: 'questions_pdf' | 'answer_key_pdf' | 'explanations_pdf' | 'docx' | 'exam_paper_pdf';
  sourceType: 'mcq_set' | 'examination' | 'attempt_results';
  sourceId: string;
  fileName: string;
  fileSize: number;
  questionCount: number;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AnalyticsOverview {
  stats: {
    totalDocuments: number;
    analyzedDocuments: number;
    generatedQuestions: number;
    completedTests: number;
    averageScore: number;
    highestScore: number;
    accuracy: number;
  };
  recentDocuments: StudyDocument[];
  recentAttempts: ExamAttempt[];
  activityTimeline: Array<{ date: string; tests: number; questions: number; avgScore: number }>;
  subjectPerformance: Array<{ subject: string; attempts: number; accuracy: number; avgScore: number }>;
  chapterPerformance: Array<{ chapter: string; total: number; correct: number; accuracy: number }>;
  weakTopics: Array<{ topic: string; chapter: string; total: number; incorrect: number; accuracy: number }>;
  recommendations: Array<{ title: string; description: string; actionLabel: string; actionRoute: string }>;
}
