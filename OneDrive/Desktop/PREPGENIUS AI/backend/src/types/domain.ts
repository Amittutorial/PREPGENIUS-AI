import type { User as SupabaseAuthUser } from '@supabase/supabase-js';

export interface ProfileRecord {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  target_exam: string;
  bio: string;
  theme_preference: 'dark' | 'light';
  created_at: string;
  updated_at: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  authUser: SupabaseAuthUser;
}

export interface DocumentPageData {
  pageNumber: number;
  text: string;
  charCount: number;
  usedOcr: boolean;
  ocrFailed?: boolean;
}

export interface StudyDocumentRow {
  id: string;
  user_id: string;
  title: string;
  subject: string;
  original_file_name: string;
  storage_bucket: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  page_count: number;
  extraction_status: 'uploaded' | 'extracting' | 'ocr_running' | 'extracted' | 'failed';
  analysis_status: 'pending' | 'queued' | 'analyzing' | 'completed' | 'failed';
  processing_progress: number;
  processing_message: string;
  extraction_mode: 'text' | 'ocr' | 'mixed' | 'none';
  ocr_pages_count: number;
  page_coverage: number;
  pages_json: DocumentPageData[];
  failed_pages: number[];
  error_message: string | null;
  created_at: string;
  updated_at: string;
}
