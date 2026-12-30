-- PrepGenius AI: Migration 004 - Covering Foreign Key Indexes
-- Fixes Supabase database linter 0001_unindexed_foreign_keys for fast CASCADE deletes & joins.

create index if not exists chapters_document_id_idx on public.chapters (document_id);
create index if not exists examinations_mcq_set_id_idx on public.examinations (mcq_set_id);
create index if not exists questions_mcq_set_id_idx on public.questions (mcq_set_id);
