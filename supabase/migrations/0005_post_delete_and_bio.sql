-- MoeGlow — allow deleting own post media + add profile bio
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).

-- 1) Let users delete their own post media (0004 only granted select/insert/update).
drop policy if exists "Users can delete their own post media" on storage.objects;
create policy "Users can delete their own post media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2) Bio for the creator profile page.
alter table public.users add column if not exists bio text;
