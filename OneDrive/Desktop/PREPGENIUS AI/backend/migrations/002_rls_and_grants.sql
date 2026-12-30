-- PrepGenius AI: Migration 002 - Row Level Security & Least-Privilege Grants
-- Follows Supabase 2026 security checklist:
-- - Explicit GRANTs to authenticated only (no anon access to private tables)
-- - (select auth.uid()) cached per query for high RLS performance
-- - Both USING and WITH CHECK on UPDATE policies

grant usage on schema public to authenticated, service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.documents,
  public.document_analysis,
  public.document_analysis_documents,
  public.chapters,
  public.topics,
  public.mcq_sets,
  public.mcq_set_documents,
  public.questions,
  public.examinations,
  public.exam_attempts,
  public.saved_questions,
  public.downloads
to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke all on all tables in schema public from anon, public;

-- Enable & force RLS on every user-data table
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_analysis enable row level security;
alter table public.document_analysis_documents enable row level security;
alter table public.chapters enable row level security;
alter table public.topics enable row level security;
alter table public.mcq_sets enable row level security;
alter table public.mcq_set_documents enable row level security;
alter table public.questions enable row level security;
alter table public.examinations enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.saved_questions enable row level security;
alter table public.downloads enable row level security;

-- Profiles (id = auth.uid())
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Helper macro pattern: explicit SELECT/INSERT/UPDATE/DELETE policies per table
do $$
declare
  tbl text;
  tables text[] := array[
    'documents',
    'document_analysis',
    'document_analysis_documents',
    'chapters',
    'topics',
    'mcq_sets',
    'mcq_set_documents',
    'questions',
    'examinations',
    'exam_attempts',
    'saved_questions',
    'downloads'
  ];
begin
  foreach tbl in array tables loop
    execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
    execute format('create policy %I_select_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)', tbl, tbl);

    execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
    execute format('create policy %I_insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', tbl, tbl);

    execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
    execute format('create policy %I_update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', tbl, tbl);

    execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);
    execute format('create policy %I_delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', tbl, tbl);
  end loop;
end $$;
