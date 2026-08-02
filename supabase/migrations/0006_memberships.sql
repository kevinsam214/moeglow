-- MoeGlow — 榮譽騎士 (membership) model + real members-only read gate
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
--
-- Patreon-style: a fan subscribes to ONE creator at a time, so unlocking is
-- always evaluated per (fan, creator) pair — there is no global paid tier.
-- This replaces the placeholder gate in 0004 that only let authors read their
-- own members-only posts.

-- 1) The subscription edge. One row per (fan, creator); re-subscribing after a
--    cancel reuses the row, which is why status/expires_at live here rather
--    than the row being deleted.
create table if not exists public.memberships (
  id         uuid        primary key default gen_random_uuid(),
  fan_id     uuid        not null references public.users (id) on delete cascade,
  creator_id uuid        not null references public.users (id) on delete cascade,
  status     text        not null default 'active' check (status in ('active', 'canceled', 'expired')),
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (fan_id, creator_id),
  constraint memberships_not_self check (fan_id <> creator_id)
);

-- (fan_id, creator_id) is covered by the unique constraint; this index serves
-- the reverse lookup ("who are my knights?") on a creator's dashboard.
create index if not exists memberships_creator_idx
  on public.memberships (creator_id) where status = 'active';

alter table public.memberships enable row level security;

drop policy if exists "Fans can read their own memberships" on public.memberships;
create policy "Fans can read their own memberships"
  on public.memberships for select to authenticated
  using (fan_id = (select auth.uid()));

drop policy if exists "Creators can read their own subscribers" on public.memberships;
create policy "Creators can read their own subscribers"
  on public.memberships for select to authenticated
  using (creator_id = (select auth.uid()));

-- Fans manage their own subscription row. NOTE: this trusts the client to
-- create the row, which is correct only until real payment exists — once a
-- payment provider is wired in, drop these two policies and let a webhook
-- (service role) be the sole writer.
drop policy if exists "Fans can subscribe themselves" on public.memberships;
create policy "Fans can subscribe themselves"
  on public.memberships for insert to authenticated
  with check (fan_id = (select auth.uid()));

drop policy if exists "Fans can update their own membership" on public.memberships;
create policy "Fans can update their own membership"
  on public.memberships for update to authenticated
  using (fan_id = (select auth.uid()))
  with check (fan_id = (select auth.uid()));

-- 2) Membership test used by the posts policy.
--    SECURITY DEFINER so the check does not itself get filtered by the
--    memberships RLS above, and so it stays correct if those policies tighten.
--    STABLE lets the planner hoist it out of per-row evaluation.
create or replace function public.is_member_of(creator uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.creator_id = creator
      and m.fan_id = (select auth.uid())
      and m.status = 'active'
      and (m.expires_at is null or m.expires_at > now())
  );
$$;

revoke execute on function public.is_member_of(uuid) from public;
grant execute on function public.is_member_of(uuid) to authenticated;

-- 3) The real read gate. A members-only post is now visible to its author and
--    to active subscribers of that author — nobody else, including via a
--    hand-crafted PostgREST query.
drop policy if exists "Posts are readable by tier" on public.posts;
create policy "Posts are readable by tier"
  on public.posts for select to authenticated
  using (
    visibility = 'public'
    or author_id = (select auth.uid())
    or public.is_member_of(author_id)
  );

-- 4) Profile rows must be readable by other users, otherwise the feed's
--    `author:users(username, avatar_url)` embed returns null for everyone
--    else's posts (an existing bug: every foreign author rendered as the
--    fallback「創作者」with the default avatar).
--
--    Email must NOT ride along with that. RLS is row-level only, so the column
--    is closed with a column-level GRANT instead: no role can select
--    public.users.email through PostgREST at all. Own-email reads are served
--    from the auth session (user.email) by the app, and the signup trigger
--    still writes it via SECURITY DEFINER.
drop policy if exists "Users can view their own profile" on public.users;
create policy "Profiles are readable by authenticated users"
  on public.users for select to authenticated
  using (true);

revoke select on public.users from anon, authenticated;
grant select (id, username, avatar_url, bio, created_at) on public.users to authenticated;
