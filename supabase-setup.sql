-- ============================================================
-- BOOTH Private Encrypted Cloud Vault Setup (Supabase)
-- Zero public / anon access! Only signed-in owner can read/write.
-- Safe to run more than once (idempotent).
-- ============================================================

-- 1. Memories table (strict owner-only RLS)
create table if not exists public.memories (
  id text primary key,
  album_code text not null default 'our-booth',
  kind text not null default 'solo',
  names jsonb,
  caption text not null default '',
  date text not null default '',
  ts bigint not null,
  image_url text not null default '',
  created_at timestamptz not null default now()
);

alter table public.memories
  add column if not exists owner_id uuid not null default auth.uid();

alter table public.memories
  add column if not exists encrypted boolean not null default false;

alter table public.memories
  add column if not exists storage_path text not null default '';

create index if not exists memories_owner_album_ts_idx
  on public.memories (owner_id, album_code, ts desc);

alter table public.memories enable row level security;

-- Lock out anonymous/public users completely
revoke all on table public.memories from anon;
revoke all on table public.memories from public;
grant select, insert, update, delete on table public.memories to authenticated;

-- Drop any legacy open policies
drop policy if exists "booth_memories_select" on public.memories;
drop policy if exists "booth_memories_insert" on public.memories;
drop policy if exists "booth_memories_update" on public.memories;
drop policy if exists "booth_memories_delete" on public.memories;

drop policy if exists "booth_memories_owner_select" on public.memories;
drop policy if exists "booth_memories_owner_insert" on public.memories;
drop policy if exists "booth_memories_owner_update" on public.memories;
drop policy if exists "booth_memories_owner_delete" on public.memories;

create policy "booth_memories_owner_select"
  on public.memories for select
  to authenticated
  using (auth.uid() = owner_id);

create policy "booth_memories_owner_insert"
  on public.memories for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "booth_memories_owner_update"
  on public.memories for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "booth_memories_owner_delete"
  on public.memories for delete
  to authenticated
  using (auth.uid() = owner_id);

-- 2. Private Storage bucket (public = false!)
insert into storage.buckets (id, name, public)
values ('booth-strips', 'booth-strips', false)
on conflict (id) do update set public = false;

update storage.buckets set public = false where id = 'booth-strips';

-- Drop any legacy open storage policies
drop policy if exists "booth_strips_read" on storage.objects;
drop policy if exists "booth_strips_insert" on storage.objects;
drop policy if exists "booth_strips_update" on storage.objects;
drop policy if exists "booth_strips_delete" on storage.objects;

drop policy if exists "booth_strips_owner_select" on storage.objects;
drop policy if exists "booth_strips_owner_insert" on storage.objects;
drop policy if exists "booth_strips_owner_update" on storage.objects;
drop policy if exists "booth_strips_owner_delete" on storage.objects;

create policy "booth_strips_owner_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'booth-strips' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "booth_strips_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'booth-strips' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "booth_strips_owner_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'booth-strips' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'booth-strips' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "booth_strips_owner_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'booth-strips' and (storage.foldername(name))[1] = auth.uid()::text);
