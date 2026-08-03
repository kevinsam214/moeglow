-- MoeGlow — 留言區 (post comments)
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0011 (can_view_post, and the current feed_posts definition).
--
-- Three parts:
--   A. public.is_post_author — the moderation test, so a creator can remove a
--      comment from their own post without being able to touch anyone else's.
--   B. public.post_comments — flat, chronological, one row per comment. No
--      threading and no editing: both are real features rather than a schema
--      afterthought, and pretending otherwise here would just add columns
--      nothing writes.
--   C. feed_posts republished with comment_count, so a card can show「N 則留言」
--      without the feed firing a count per post. The comments themselves are
--      NOT joined in — a 50-post feed would carry hundreds of rows nobody has
--      asked to read yet, so the panel fetches them when it opens.
--
-- Note there is deliberately no view for reading comments, unlike feed_posts.
-- That view exists because a locked post must still yield a redacted teaser
-- ROW; a comment on a post you cannot see should simply not exist as far as you
-- are concerned, and filtering whole rows is exactly what RLS does well.

-- ----------------------------------------------------------- A. moderation --

-- SECURITY DEFINER for the same reason as can_view_post in 0011: called from
-- inside a policy, it must not be re-filtered by the posts policy. Writing it
-- as a plain EXISTS against public.posts would work today only because that
-- policy happens to let authors read their own rows — a dependency the next
-- person to tighten it would not see.
create or replace function public.is_post_author(post uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.posts p
    where p.id = post
      and p.author_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_post_author(uuid) from public;
grant execute on function public.is_post_author(uuid) to authenticated;

-- ------------------------------------------------------------- B. comments --

create table if not exists public.post_comments (
  id         uuid        primary key default gen_random_uuid(),
  post_id    uuid        not null references public.posts (id) on delete cascade,
  author_id  uuid        not null references public.users (id) on delete cascade,
  body       text        not null,
  created_at timestamptz not null default now(),
  -- Whitespace-only is not a comment. Enforced here as well as in the action so
  -- a hand-crafted PostgREST insert cannot plant a blank row.
  constraint post_comments_body_not_blank check (btrim(body) <> ''),
  constraint post_comments_body_length   check (char_length(body) <= 2000)
);

-- The panel reads one post's comments oldest-first, which this serves end to
-- end — both the filter and the sort.
create index if not exists post_comments_post_idx
  on public.post_comments (post_id, created_at);

-- Reverse lookup ("everything this account has said"), for moderation later.
create index if not exists post_comments_author_idx
  on public.post_comments (author_id);

alter table public.post_comments enable row level security;

-- Readable exactly when the post is. On a members-only post this hides the
-- discussion along with the content — a comment thread is a spoiler, and its
-- mere presence would confirm what sits behind the paywall.
drop policy if exists "Comments are readable on visible posts" on public.post_comments;
create policy "Comments are readable on visible posts"
  on public.post_comments for select to authenticated
  using (public.can_view_post(post_id));

-- You may only speak as yourself, and only where you can read.
drop policy if exists "Fans can comment on visible posts" on public.post_comments;
create policy "Fans can comment on visible posts"
  on public.post_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.can_view_post(post_id)
  );

-- Two people may remove a comment: whoever wrote it, and whoever owns the post
-- it sits under. The second is moderation — a creator needs to be able to clear
-- abuse from their own wall without waiting for anyone.
drop policy if exists "Authors and post owners can delete comments" on public.post_comments;
create policy "Authors and post owners can delete comments"
  on public.post_comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or public.is_post_author(post_id)
  );

-- No update policy: comments are not editable. Left out rather than added and
-- disabled, so the absence is a decision and not an oversight.

-- ----------------------------------------------------------------- C. feed --

-- Republished with comment_count appended. Dropped rather than CREATE OR
-- REPLACEd for the reason given in 0008: that form only permits appending
-- columns and this keeps the definition readable as a whole.
drop view if exists public.feed_posts;

create view public.feed_posts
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
  u.membership_price                            as author_membership_price,
  g.unlocked,
  case when g.unlocked then p.caption    end    as caption,
  case when g.unlocked then p.media_path end    as media_path,
  -- Counted for locked posts too: the total is social proof on the teaser, and
  -- unlike the caption it gives nothing away about the content itself.
  (
    select count(*) from public.post_likes l
    where l.post_id = p.id
  ) as like_count,
  exists (
    select 1 from public.post_likes l
    where l.post_id = p.id
      and l.user_id = (select auth.uid())
  ) as liked_by_viewer,
  -- Same reasoning as like_count: a bare total, never the comment bodies.
  (
    select count(*) from public.post_comments c
    where c.post_id = p.id
  ) as comment_count
from public.posts p
join public.users u on u.id = p.author_id
cross join lateral (
  select (
    p.visibility = 'public'
    or p.author_id = (select auth.uid())
    or public.is_member_of(p.author_id)
  ) as unlocked
) g
where (select auth.uid()) is not null;

revoke all on public.feed_posts from anon, authenticated;
grant select on public.feed_posts to authenticated;
