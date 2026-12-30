import axios, { type AxiosRequestConfig } from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const TOKEN_STORAGE_KEY = 'pg_access_token';
export const REFRESH_STORAGE_KEY = 'pg_refresh_token';

export function getStoredAccessToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredSession(accessToken: string | null, refreshToken?: string | null): void {
  if (accessToken) {
    localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  if (refreshToken) {
    localStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
  } else if (accessToken === null) {
    localStorage.removeItem(REFRESH_STORAGE_KEY);
  }
}

const SNAKE_TO_CAMEL: Record<string, string> = {
  id: '_id',
  user_id: 'userId',
  target_exam: 'targetExam',
  theme_preference: 'themePreference',
  avatar_url: 'avatarUrl',
  original_file_name: 'originalFileName',
  file_size: 'fileSize',
  page_count: 'pageCount',
  extraction_status: 'extractionStatus',
  analysis_status: 'analysisStatus',
  processing_progress: 'processingProgress',
  processing_message: 'processingMessage',
  extraction_mode: 'extractionMode',
  ocr_pages_count: 'ocrPagesCount',
  page_coverage: 'pageCoverage',
  error_message: 'errorMessage',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  document_id: 'documentId',
  analysis_id: 'analysisId',
  chapter_number: 'chapterNumber',
  start_page: 'startPage',
  end_page: 'endPage',
  key_points: 'keyPoints',
  source_document_title: 'sourceDocumentTitle',
  chapter_id: 'chapterId',
  chapter_title: 'chapterTitle',
  importance_score: 'importanceScore',
  is_repeated: 'isRepeated',
  repetition_count: 'repetitionCount',
  page_references: 'pageReferences',
  related_topic_names: 'relatedTopicNames',
  analysis_type: 'analysisType',
  current_phase: 'currentPhase',
  chunks_total: 'chunksTotal',
  chunks_completed: 'chunksCompleted',
  pages_processed: 'pagesProcessed',
  total_pages: 'totalPages',
  key_concepts: 'keyConcepts',
  repeated_topics: 'repeatedTopics',
  overlapping_concepts: 'overlappingConcepts',
  chapter_ids: 'chapterIds',
  topic_names: 'topicNames',
  custom_topics: 'customTopics',
  coverage_mode: 'coverageMode',
  question_types: 'questionTypes',
  requested_count: 'requestedCount',
  generated_count: 'generatedCount',
  mcq_set_id: 'mcqSetId',
  correct_answer_index: 'correctAnswerIndex',
  correct_answer: 'correctAnswer',
  question_type: 'questionType',
  source_document_id: 'sourceDocumentId',
  source_document_name: 'sourceDocumentName',
  source_page: 'pageReference',
  sourcePage: 'pageReference',
  is_edited: 'isEdited',
  is_saved: 'isSaved',
  document_ids: 'documentIds',
  chapter_names: 'chapterNames',
  question_ids: 'questionIds',
  question_count: 'questionCount',
  duration_minutes: 'durationMinutes',
  negative_marking: 'negativeMarking',
  passing_percentage: 'passingPercentage',
  examination_id: 'examinationId',
  total_questions: 'totalQuestions',
  answered_count: 'answeredCount',
  correct_count: 'correctCount',
  incorrect_count: 'incorrectCount',
  unanswered_count: 'unansweredCount',
  raw_score: 'rawScore',
  net_score: 'netScore',
  max_score: 'maxScore',
  time_taken_seconds: 'timeTakenSeconds',
  duration_seconds: 'durationSeconds',
  started_at: 'startedAt',
  completed_at: 'completedAt',
  source_type: 'sourceType',
  source_id: 'sourceId',
  file_name: 'fileName',
};

function normalizePayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizePayload);
  }
  if (value && typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) {
      const normalizedVal = normalizePayload(v);
      out[k] = normalizedVal;
      const alias = SNAKE_TO_CAMEL[k];
      if (alias && out[alias] === undefined) {
        out[alias] = normalizedVal;
      }
    }
    // Map document_analysis_documents / mcq_set_documents junction arrays to documentIds
    if (Array.isArray(src.document_analysis_documents) && !out.documentIds) {
      out.documentIds = (src.document_analysis_documents as Array<{ document_id: string }>).map(
        (d) => d.document_id
      );
    }
    if (Array.isArray(src.mcq_set_documents) && !out.documentIds) {
      out.documentIds = (src.mcq_set_documents as Array<{ document_id: string }>).map(
        (d) => d.document_id
      );
    }
    // Map saved_questions joined question object to questionId expected by SavedQuestionsPage
    if (src.question && typeof src.question === 'object' && typeof src.question_id === 'string') {
      out.questionId = normalizePayload(src.question);
    }
    // Normalize Difficulty title-case to lowercase where frontend Badges/Selects expect lowercase
    if (typeof out.difficulty === 'string' && out.question) {
      out.difficulty = out.difficulty.toLowerCase();
    }
    return out;
  }
  return value;
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const body = response.data;
    if (body && typeof body === 'object' && body.success === true && body.data && typeof body.data === 'object') {
      const normalizedData = normalizePayload(body.data) as Record<string, unknown>;
      response.data = {
        success: true,
        message: body.message,
        ...normalizedData,
      };
    } else if (body && typeof body === 'object') {
      response.data = normalizePayload(body);
    }
    return response;
  },
  async (error) => {
    const original = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;
    const refreshToken = localStorage.getItem(REFRESH_STORAGE_KEY);
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      refreshToken &&
      !String(original.url).includes('/auth/refresh')
    ) {
      original._retry = true;
      try {
        const refreshRes = await axios.post(`${baseURL}/auth/refresh`, { refreshToken });
        const sess = refreshRes.data?.data?.session;
        if (sess?.accessToken) {
          setStoredSession(sess.accessToken, sess.refreshToken);
          original.headers = {
            ...(original.headers || {}),
            Authorization: `Bearer ${sess.accessToken}`,
          };
          return api.request(original);
        }
      } catch {
        setStoredSession(null);
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
