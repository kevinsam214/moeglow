-- MoeGlow — per-creator membership price
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (column grants on public.users) and 0007 (feed_posts).
--
-- The unlock modal has to state what becoming a 榮譽騎士 actually costs, so the
-- price lives on the creator's profile rather than being hard-coded in the UI.
-- Monthly, in whole TWD — matching the existing「NT$50/月」copy on the landing
-- page, which is also the default for creators who never set one.

alter table public.users
  add column if not exists membership_price integer not null default 50;

do $$
begin
  alter table public.users
    add constraint users_membership_price_nonnegative check (membership_price >= 0);
exception
  when duplicate_object then null;
end
$$;

-- 0006 revoked blanket select and granted an explicit column list; the new
-- column has to be added to it or PostgREST cannot read the price.
grant select (membership_price) on public.users to authenticated;

-- Republish the feed view with the author's price appended, so a locked post
-- can render its unlock modal without a second round trip. Dropped rather than
-- CREATE OR REPLACEd because that form only permits appending columns and this
-- keeps the definition readable as a whole.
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
where (select auth.uid()) is not null;

revoke all on public.feed_posts from anon, authenticated;
grant select on public.feed_posts to authenticated;
