-- MoeGlow — redacted teaser feed + private post media
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (public.memberships, public.is_member_of).
--
-- Two halves:
--   A. A view that hands non-subscribers a redacted row (author + timestamp +
--      lock flag, but no caption/media) so the UI can render a blurred teaser.
--      RLS can only filter whole rows, which is why this is a view and not a
--      policy — 0006's posts policy would make locked posts vanish entirely.
--   B. post-media becomes a private bucket. Until now a members-only post's
--      image was downloadable by anyone holding the URL, which made any
--      front-end blur purely cosmetic.

-- ---------------------------------------------------------------- A. feed --

-- Storage object path, e.g. "<author-uuid>/<uuid>.webp". Replaces media_url as
-- the source of truth: a private bucket has no usable public URL, so the app
-- signs a short-lived URL from this path at render time instead.
alter table public.posts add column if not exists media_path text;

-- Backfill from the legacy public URLs written before this migration.
update public.posts
set media_path = substring(media_url from '/post-media/(.*)$')
where media_url is not null
  and media_path is null;

-- Serves the storage read policy in part B, which looks objects up by path.
create index if not exists posts_media_path_idx
  on public.posts (media_path) where media_path is not null;

-- NOTE: posts.media_url is now deprecated. It is left in place (dropping it
-- would be destructive) but is no longer written or read — it holds public
-- URLs that stopped resolving when the bucket went private below.

-- The feed's read model. SECURITY DEFINER (security_invoker = off) so it can
-- see rows that 0006's posts policy hides; every gate is therefore expressed
-- inside the view itself, and caption/media_path are NULLed rather than
-- filtered so a locked post still yields a teaser row.
create or replace view public.feed_posts
with (security_invoker = off) as
select
  p.id,
  p.author_id,
  p.visibility,
  p.created_at,
  p.media_type,
  (p.media_path is not null)                    as has_media,
  u.username                                    as author_username,
  u.avatar_url                                  as author_avatar_url,
  g.unlocked,
  case when g.unlocked then p.caption    end    as caption,
  case when g.unlocked then p.media_path end    as media_path
from public.posts p
join public.users u on u.id = p.author_id
cross join lateral (
  select (
    p.visibility = 'public'
    or p.author_id = (select auth.uid())
    or public.is_member_of(p.author_id)
  ) as unlocked
) g
-- Belt and braces alongside the grant below: a definer view would otherwise
-- happily serve anonymous requests.
where (select auth.uid()) is not null;

revoke all on public.feed_posts from anon, authenticated;
grant select on public.feed_posts to authenticated;

-- --------------------------------------------------------------- B. media --

update storage.buckets set public = false where id = 'post-media';

-- Replaces 0004's blanket "anyone may read post-media". Reads now mirror the
-- owning post's visibility; authors keep access to their own folder so an
-- upload is readable in the window before its posts row exists.
drop policy if exists "Post media is publicly readable" on storage.objects;
drop policy if exists "Post media follows post visibility" on storage.objects;
create policy "Post media follows post visibility"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'post-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.posts p
        where p.media_path = storage.objects.name
          and (
            p.visibility = 'public'
            or public.is_member_of(p.author_id)
          )
      )
    )
  );
