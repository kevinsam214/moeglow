-- MoeGlow — creator directory for the explore page
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (memberships, is_member_of) and 0008 (membership_price).
--
-- Rolls up everything a creator card needs — price, post counts, knight count,
-- and whether the viewer already subscribes — into one row, so the explore
-- page does not fire a membership check per creator.

create or replace view public.creators
with (security_invoker = off) as
select
  u.id,
  u.username,
  u.avatar_url,
  u.bio,
  u.membership_price,
  (
    select count(*) from public.posts p
    where p.author_id = u.id
  ) as post_count,
  (
    select count(*) from public.posts p
    where p.author_id = u.id and p.visibility = 'members'
  ) as members_post_count,
  (
    select count(*) from public.memberships m
    where m.creator_id = u.id
      and m.status = 'active'
      and (m.expires_at is null or m.expires_at > now())
  ) as knight_count,
  public.is_member_of(u.id) as subscribed
from public.users u
-- Only accounts that have actually published. Every signup has a users row, so
-- without this the directory would list the entire user base.
where exists (select 1 from public.posts p where p.author_id = u.id)
  and (select auth.uid()) is not null;

revoke all on public.creators from anon, authenticated;
grant select on public.creators to authenticated;
