-- PrepGenius AI: Migration 003 - Private Supabase Storage Buckets & RLS Policies
-- All object paths are prefixed with <user_id>/<filename> so storage policies enforce strict ownership.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-materials',
  'study-materials',
  false,
  26214400, -- 25 MB
  array['application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-exports',
  'study-exports',
  false,
  52428800, -- 50 MB
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies (SELECT + INSERT + UPDATE + DELETE for upsert & deletion)
drop policy if exists "Users read own study materials and exports" on storage.objects;
create policy "Users read own study materials and exports"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('study-materials', 'study-exports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users upload own study materials and exports" on storage.objects;
create policy "Users upload own study materials and exports"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('study-materials', 'study-exports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users update own study materials and exports" on storage.objects;
create policy "Users update own study materials and exports"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('study-materials', 'study-exports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('study-materials', 'study-exports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users delete own study materials and exports" on storage.objects;
create policy "Users delete own study materials and exports"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('study-materials', 'study-exports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
