-- MoeGlow — the viewer's own membership list ("我的供養")
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (memberships) and 0008 (membership_price).
--
-- memberships has two foreign keys into public.users (fan_id and creator_id),
-- so a PostgREST embed would need a disambiguating constraint hint at every
-- call site. A view names the creator side once instead.
--
-- Cancelled rows are included rather than filtered: 0006 keeps them on purpose
-- so the history survives, and the page offers them back as re-subscribes.

create or replace view public.my_memberships
with (security_invoker = off) as
select
  m.creator_id       as id,
  u.username,
  u.avatar_url,
  u.bio,
  u.membership_price,
  m.status,
  m.started_at,
  m.expires_at,
  (
    select count(*) from public.posts p
    where p.author_id = m.creator_id
  ) as post_count,
  (
    select count(*) from public.posts p
    where p.author_id = m.creator_id and p.visibility = 'members'
  ) as members_post_count
from public.memberships m
join public.users u on u.id = m.creator_id
-- SECURITY DEFINER (security_invoker = off) so the counts stay accurate for a
-- cancelled membership too: under the caller's own RLS the members-only posts
-- of a creator they no longer subscribe to would be invisible, and the count
-- would silently understate what they are missing. This filter is therefore
-- the only thing scoping the view, and it must stay.
where m.fan_id = (select auth.uid())
  and (select auth.uid()) is not null;

revoke all on public.my_memberships from anon, authenticated;
grant select on public.my_memberships to authenticated;
