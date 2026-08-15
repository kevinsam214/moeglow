-- MoeGlow — move admin identity onto public.users.role
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0014. Run 0014 FIRST — this migration is only safe because of it.
--
-- Replaces the public.admins table from 0014 with a role column, per product
-- decision. The rows are carried over first, so an admin granted under 0014
-- stays an admin. One source of truth either way: two places that both mean
-- "is an administrator" is how someone ends up revoked in one and not the
-- other.
--
-- WHY THIS IS SAFE, AND WHY IT WOULD NOT HAVE BEEN BEFORE 0014.
-- 0001 gives every user an UPDATE policy on their own public.users row. Before
-- 0014 narrowed that to four named columns, a role column on this table would
-- have been self-writable: any user could have made themselves an
-- administrator with one hand-written PostgREST call. It is safe now for
-- exactly one reason — `authenticated` holds UPDATE on
-- (username, avatar_url, bio, membership_price) and nothing else, so `role` is
-- unreachable. Do not add it to that grant list.
--
-- The guard trigger below is stricter for role than for commission_rate: no
-- end-user session may change it, not even an administrator's. Promotion runs
-- outside the user-facing perimeter — the service-role script in
-- lib/admin-tools.ts, or this SQL Editor.

-- ------------------------------------------------------------- A. the column --

alter table public.users
  add column if not exists role text not null default 'user';

do $$
begin
  alter table public.users
    add constraint users_role_allowed
    check (role in ('user', 'admin'));
exception
  when duplicate_object then null;
end
$$;

-- Deliberately NOT added to either grant list from 0006/0008/0014: clients can
-- neither read nor write this column. The app asks is_admin() instead.

-- ------------------------------------------------- B. carry 0014's admins over --

do $$
begin
  if to_regclass('public.admins') is not null then
    update public.users u
    set role = 'admin'
    where exists (select 1 from public.admins a where a.user_id = u.id)
      and u.role <> 'admin';
  end if;
end
$$;

-- ------------------------------------------------------------ C. one source --

-- is_admin() keeps its name and contract, so every policy, the guard trigger
-- and admin_set_commission_rate from 0014 follow along untouched. Still
-- SECURITY DEFINER: `role` is not readable by authenticated, so an invoker-side
-- version would see nothing and answer no for everyone.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = (select auth.uid())
      and u.role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Dropped after is_admin() stopped reading it, and after the rows were carried
-- over above. Nothing else referenced it.
drop table if exists public.admins;

-- ------------------------------------------------------ D. extend the guard --

-- Replaces 0014's version. commission_rate rules are unchanged; role is added,
-- with a stricter rule — see the header.
create or replace function public.users_guard_commission_rate()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- Null for the service role, a migration, or the SQL Editor: all outside the
  -- end-user perimeter. It cannot be an anonymous web request — `anon` has no
  -- UPDATE privilege on this table at all (0014), so such a statement fails on
  -- privileges before any trigger runs.
  caller uuid := (select auth.uid());
begin
  if new.role is distinct from old.role then
    if caller is not null then
      raise exception
        'role may only be changed by a trusted server-side process, not from a user session';
    end if;
  end if;

  if new.commission_rate is distinct from old.commission_rate then
    if caller is not null and not public.is_admin() then
      raise exception 'commission_rate may only be changed by an administrator';
    end if;
  end if;

  return new;
end;
$$;

-- Same trigger name as 0014 so this replaces rather than stacks.
drop trigger if exists users_guard_commission_rate on public.users;
create trigger users_guard_commission_rate
  before update on public.users
  for each row execute function public.users_guard_commission_rate();

-- ---------------------------------------------------------------------------
-- Granting admin. Either run lib/admin-tools.ts with the service-role key, or
-- do it here:
--
--   update public.users set role = 'admin' where username = 'YOUR_USERNAME';
--
-- Revoking:
--
--   update public.users set role = 'user' where username = 'YOUR_USERNAME';
-- ---------------------------------------------------------------------------
