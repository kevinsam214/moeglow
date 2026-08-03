-- MoeGlow — 愛心 (post likes) + live like counts on the feed
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (is_member_of) and 0008 (the current feed_posts definition).
--
-- Three parts:
--   A. public.post_likes — one heart per (post, fan), the row itself being the
--      like. Unliking deletes it; there is no history worth keeping here, which
--      is what makes this different from memberships in 0006.
--   B. public.can_view_post — the "is this post unlocked for me?" test, lifted
--      out of feed_posts so the like policies can reuse it. A fan must not be
--      able to heart a members-only post they cannot read.
--   C. feed_posts republished with like_count / liked_by_viewer, so the feed
--      still renders in a single query instead of one count per post.

-- ------------------------------------------------------------ B. viewability --

-- SECURITY DEFINER for the same reason as is_member_of: called from inside a
-- policy, it must not itself be filtered by the posts policy it is describing.
-- STABLE lets the planner hoist it out of per-row evaluation.
create or replace function public.can_view_post(post uuid)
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
      and (
        p.visibility = 'public'
        or p.author_id = (select auth.uid())
        or public.is_member_of(p.author_id)
      )
  );
$$;

revoke execute on function public.can_view_post(uuid) from public;
grant execute on function public.can_view_post(uuid) to authenticated;

-- ------------------------------------------------------------------ A. likes --

-- (post_id, user_id) is the primary key rather than a surrogate id: it enforces
-- "one heart per fan" structurally, and its index is exactly the one the count
-- aggregate in part C scans.
create table if not exists public.post_likes (
  post_id    uuid        not null references public.posts (id) on delete cascade,
  user_id    uuid        not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- The reverse lookup ("everything I have hearted"), which the PK cannot serve
-- because user_id is its trailing column.
create index if not exists post_likes_user_idx on public.post_likes (user_id);

alter table public.post_likes enable row level security;

-- Likes are a public signal, but only on posts the viewer is allowed to see —
-- otherwise the like list would confirm who is reading a locked post.
drop policy if exists "Likes are readable on visible posts" on public.post_likes;
create policy "Likes are readable on visible posts"
  on public.post_likes for select to authenticated
  using (public.can_view_post(post_id));

-- You may only heart as yourself, and only what you can actually read. The
-- second half is the real gate: without it a fan could heart (and so confirm
-- the existence of) a members-only post they never unlocked.
drop policy if exists "Fans can like visible posts" on public.post_likes;
create policy "Fans can like visible posts"
  on public.post_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.can_view_post(post_id)
  );

-- Unliking stays possible even if the post later locks (a membership lapsing
-- should not strand a fan's own heart on it), hence no can_view_post here.
drop policy if exists "Fans can remove their own like" on public.post_likes;
create policy "Fans can remove their own like"
  on public.post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------- C. feed --

-- Republished with the two like columns appended. Dropped rather than CREATE OR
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
  ) as liked_by_viewer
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
