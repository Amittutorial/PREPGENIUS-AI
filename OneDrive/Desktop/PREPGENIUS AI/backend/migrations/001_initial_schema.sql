-- PrepGenius AI: Migration 001 - Core Relational Schema
-- Follows Supabase PostgreSQL best practices: UUID PKs, explicit FK indexes, timestamptz, strict checks.

create schema if not exists private;

-- Updated-at trigger helper in private schema (never exposed via public Data API)
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. PROFILES (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  avatar_url text not null default '',
  target_exam text not null default 'General Academic Mastery',
  bio text not null default '',
  theme_preference text not null default 'dark' check (theme_preference in ('dark', 'light')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_idx on public.profiles (lower(email));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Auto-create profile when a new Supabase Auth user registers (email or OAuth)
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name, avatar_url, target_exam)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'Student'), '@', 1)
    ),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'target_exam'), ''), 'General Academic Mastery')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- 2. DOCUMENTS
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  subject text not null default 'General',
  original_file_name text not null,
  storage_bucket text not null default 'study-materials',
  storage_path text not null,
  mime_type text not null default 'application/pdf',
  file_size bigint not null check (file_size > 0),
  page_count integer not null default 0 check (page_count >= 0),
  extraction_status text not null default 'uploaded'
    check (extraction_status in ('uploaded', 'extracting', 'ocr_running', 'extracted', 'failed')),
  analysis_status text not null default 'pending'
    check (analysis_status in ('pending', 'queued', 'analyzing', 'completed', 'failed')),
  processing_progress integer not null default 0 check (processing_progress between 0 and 100),
  processing_message text not null default 'Uploaded and queued for extraction',
  extraction_mode text not null default 'none'
    check (extraction_mode in ('text', 'ocr', 'mixed', 'none')),
  ocr_pages_count integer not null default 0 check (ocr_pages_count >= 0),
  page_coverage numeric(5,2) not null default 0 check (page_coverage between 0 and 100),
  pages_json jsonb not null default '[]'::jsonb,
  failed_pages integer[] not null default '{}',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_user_id_created_idx on public.documents (user_id, created_at desc);
create unique index if not exists documents_storage_path_uidx on public.documents (storage_bucket, storage_path);

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

-- 3. DOCUMENT ANALYSIS (+ multi-document junction)
create table if not exists public.document_analysis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  analysis_type text not null default 'single' check (analysis_type in ('single', 'combined')),
  title text not null,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'partial', 'failed')),
  progress integer not null default 0 check (progress between 0 and 100),
  current_phase text not null default 'Queued for Gemini processing',
  chunks_total integer not null default 0,
  chunks_completed integer not null default 0,
  pages_processed integer not null default 0,
  total_pages integer not null default 0,
  failed_pages integer[] not null default '{}',
  page_coverage numeric(5,2) not null default 0,
  summary text not null default '',
  definitions jsonb not null default '[]'::jsonb,
  formulas jsonb not null default '[]'::jsonb,
  key_concepts jsonb not null default '[]'::jsonb,
  important_facts jsonb not null default '[]'::jsonb,
  exam_oriented_topics jsonb not null default '[]'::jsonb,
  repeated_topics jsonb not null default '[]'::jsonb,
  overlapping_concepts jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists document_analysis_user_idx on public.document_analysis (user_id, created_at desc);
create index if not exists document_analysis_doc_idx on public.document_analysis (document_id);

drop trigger if exists trg_document_analysis_updated_at on public.document_analysis;
create trigger trg_document_analysis_updated_at
  before update on public.document_analysis
  for each row execute function private.set_updated_at();

create table if not exists public.document_analysis_documents (
  analysis_id uuid not null references public.document_analysis(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (analysis_id, document_id)
);

create index if not exists dad_document_idx on public.document_analysis_documents (document_id);
create index if not exists dad_user_idx on public.document_analysis_documents (user_id);

-- 4. CHAPTERS
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  analysis_id uuid not null references public.document_analysis(id) on delete cascade,
  chapter_number integer not null check (chapter_number >= 1),
  title text not null,
  summary text not null default '',
  start_page integer not null default 1 check (start_page >= 1),
  end_page integer not null default 1 check (end_page >= 1),
  key_points text[] not null default '{}',
  source_document_title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chapters_user_doc_idx on public.chapters (user_id, document_id, chapter_number);
create index if not exists chapters_analysis_idx on public.chapters (analysis_id);

drop trigger if exists trg_chapters_updated_at on public.chapters;
create trigger trg_chapters_updated_at
  before update on public.chapters
  for each row execute function private.set_updated_at();

-- 5. TOPICS
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  analysis_id uuid not null references public.document_analysis(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  chapter_title text not null default 'General',
  name text not null,
  subtopics text[] not null default '{}',
  summary text not null default '',
  importance text not null default 'medium' check (importance in ('high', 'medium', 'low')),
  importance_score integer not null default 50 check (importance_score between 1 and 100),
  is_repeated boolean not null default false,
  repetition_count integer not null default 1,
  page_references integer[] not null default '{}',
  related_topic_names text[] not null default '{}',
  source_document_title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists topics_user_score_idx on public.topics (user_id, importance_score desc);
create index if not exists topics_doc_idx on public.topics (document_id);
create index if not exists topics_analysis_idx on public.topics (analysis_id);
create index if not exists topics_chapter_idx on public.topics (chapter_id);

drop trigger if exists trg_topics_updated_at on public.topics;
create trigger trg_topics_updated_at
  before update on public.topics
  for each row execute function private.set_updated_at();

-- 6. MCQ SETS + JUNCTION TABLE (mcq_set_documents)
create table if not exists public.mcq_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  analysis_id uuid references public.document_analysis(id) on delete set null,
  title text not null,
  subject text not null default 'General',
  chapter_ids uuid[] not null default '{}',
  topic_names text[] not null default '{}',
  custom_topics text[] not null default '{}',
  coverage_mode text not null default 'complete'
    check (coverage_mode in ('complete', 'chapters', 'important_topics', 'selected_pdfs', 'custom_topics')),
  difficulty text not null default 'Mixed'
    check (difficulty in ('Easy', 'Medium', 'Hard', 'Mixed')),
  question_types text[] not null default '{"conceptual","application"}',
  requested_count integer not null check (requested_count between 1 and 100),
  generated_count integer not null default 0 check (generated_count >= 0),
  status text not null default 'generating' check (status in ('generating', 'completed', 'failed')),
  progress integer not null default 0 check (progress between 0 and 100),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcq_sets_user_idx on public.mcq_sets (user_id, created_at desc);
create index if not exists mcq_sets_analysis_idx on public.mcq_sets (analysis_id);

drop trigger if exists trg_mcq_sets_updated_at on public.mcq_sets;
create trigger trg_mcq_sets_updated_at
  before update on public.mcq_sets
  for each row execute function private.set_updated_at();

create table if not exists public.mcq_set_documents (
  mcq_set_id uuid not null references public.mcq_sets(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (mcq_set_id, document_id)
);

create index if not exists msd_document_idx on public.mcq_set_documents (document_id);
create index if not exists msd_user_idx on public.mcq_set_documents (user_id);

-- 7. QUESTIONS
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mcq_set_id uuid not null references public.mcq_sets(id) on delete cascade,
  source_document_id uuid references public.documents(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  question text not null,
  options text[] not null check (cardinality(options) = 4),
  correct_answer text not null,
  correct_answer_index integer not null check (correct_answer_index between 0 and 3),
  explanation text not null,
  difficulty text not null default 'Medium' check (difficulty in ('Easy', 'Medium', 'Hard')),
  question_type text not null default 'conceptual',
  chapter text not null default 'General',
  topic text not null default 'General',
  source_document_name text not null default '',
  source_page integer check (source_page is null or source_page >= 1),
  is_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_user_set_idx on public.questions (user_id, mcq_set_id);
create index if not exists questions_doc_idx on public.questions (source_document_id);
create index if not exists questions_chapter_idx on public.questions (chapter_id);

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
  before update on public.questions
  for each row execute function private.set_updated_at();

-- 8. EXAMINATIONS
create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mcq_set_id uuid references public.mcq_sets(id) on delete set null,
  title text not null,
  subject text not null,
  document_ids uuid[] not null default '{}',
  chapter_ids uuid[] not null default '{}',
  chapter_names text[] not null default '{}',
  question_ids uuid[] not null default '{}',
  question_count integer not null check (question_count >= 1),
  difficulty text not null default 'Mixed' check (difficulty in ('Easy', 'Medium', 'Hard', 'Mixed')),
  duration_minutes integer not null check (duration_minutes between 1 and 360),
  negative_marking numeric(4,2) not null default 0 check (negative_marking >= 0),
  passing_percentage numeric(5,2) not null default 50 check (passing_percentage between 1 and 100),
  instructions text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists examinations_user_idx on public.examinations (user_id, created_at desc);

drop trigger if exists trg_examinations_updated_at on public.examinations;
create trigger trg_examinations_updated_at
  before update on public.examinations
  for each row execute function private.set_updated_at();

-- 9. EXAM ATTEMPTS
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null default 'practice' check (mode in ('practice', 'mock_exam', 'incorrect_review')),
  mcq_set_id uuid references public.mcq_sets(id) on delete set null,
  examination_id uuid references public.examinations(id) on delete set null,
  title text not null,
  subject text not null default 'General',
  total_questions integer not null check (total_questions >= 1),
  answered_count integer not null default 0,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  unanswered_count integer not null default 0,
  raw_score numeric(8,2) not null default 0,
  net_score numeric(8,2) not null default 0,
  max_score numeric(8,2) not null default 0,
  percentage numeric(5,2) not null default 0,
  passed boolean,
  negative_marking numeric(4,2) not null default 0,
  passing_percentage numeric(5,2),
  time_taken_seconds integer not null default 0,
  duration_seconds integer not null default 1800,
  expires_at timestamptz not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'expired')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exam_attempts_user_status_idx on public.exam_attempts (user_id, status, created_at desc);
create index if not exists exam_attempts_exam_idx on public.exam_attempts (examination_id);
create index if not exists exam_attempts_set_idx on public.exam_attempts (mcq_set_id);

drop trigger if exists trg_exam_attempts_updated_at on public.exam_attempts;
create trigger trg_exam_attempts_updated_at
  before update on public.exam_attempts
  for each row execute function private.set_updated_at();

-- 10. SAVED QUESTIONS
create table if not exists public.saved_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  notes text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists saved_questions_user_idx on public.saved_questions (user_id, created_at desc);
create index if not exists saved_questions_question_idx on public.saved_questions (question_id);

drop trigger if exists trg_saved_questions_updated_at on public.saved_questions;
create trigger trg_saved_questions_updated_at
  before update on public.saved_questions
  for each row execute function private.set_updated_at();

-- 11. DOWNLOADS
create table if not exists public.downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  subject text not null default 'General',
  format text not null check (format in ('questions_pdf', 'answer_key_pdf', 'explanations_pdf', 'docx', 'exam_paper_pdf')),
  source_type text not null check (source_type in ('mcq_set', 'examination', 'attempt_results')),
  source_id uuid not null,
  file_name text not null,
  storage_bucket text not null default 'study-exports',
  storage_path text not null,
  file_size bigint not null default 0,
  question_count integer not null default 0,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists downloads_user_idx on public.downloads (user_id, created_at desc);

drop trigger if exists trg_downloads_updated_at on public.downloads;
create trigger trg_downloads_updated_at
  before update on public.downloads
  for each row execute function private.set_updated_at();
