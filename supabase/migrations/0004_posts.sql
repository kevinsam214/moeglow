-- MoeGlow — posts + post media storage
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).

-- 1) Posts table. author_id references public.users so PostgREST can embed the
--    author profile (username/avatar) directly in feed queries.
create table if not exists public.posts (
  id         uuid        primary key default gen_random_uuid(),
  author_id  uuid        not null references public.users (id) on delete cascade,
  caption    text,
  media_url  text,
  media_type text        check (media_type in ('image', 'video')),
  visibility text        not null default 'public' check (visibility in ('public', 'members')),
  created_at timestamptz not null default now()
);

create index if not exists posts_created_at_idx on public.posts (created_at desc);

alter table public.posts enable row level security;

-- Read: public posts to any signed-in user; members-only posts only to their
-- author (placeholder gate until a subscription model exists).
drop policy if exists "Posts are readable by tier" on public.posts;
create policy "Posts are readable by tier"
  on public.posts for select to authenticated
  using (visibility = 'public' or author_id = auth.uid());

drop policy if exists "Users can create their own posts" on public.posts;
create policy "Users can create their own posts"
  on public.posts for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
  on public.posts for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

drop policy if exists "Users can delete their own posts" on public.posts;
create policy "Users can delete their own posts"
  on public.posts for delete to authenticated
  using (author_id = auth.uid());

-- 2) Storage bucket for post media (images + videos), public read, 50 MB cap.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-media',
  'post-media',
  true,
  52428800, -- 50 MB
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Post media is publicly readable" on storage.objects;
create policy "Post media is publicly readable"
  on storage.objects for select
  using (bucket_id = 'post-media');

drop policy if exists "Users can upload their own post media" on storage.objects;
create policy "Users can upload their own post media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update their own post media" on storage.objects;
create policy "Users can update their own post media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
  );
