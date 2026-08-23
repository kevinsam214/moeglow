-- MoeGlow — 管理員 (admin) flag on the profile row
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Granted/revoked out-of-band by lib/admin-tools.ts (service role), never by
-- the app itself — there is deliberately no UI path that writes this column.
--
-- Two parts:
--   A. public.users.is_admin, plus the column-level GRANTs that stop a fan from
--      PATCHing themselves into an admin through PostgREST.
--   B. public.is_admin() — the "am *I* an admin?" test for future RLS policies,
--      which is also why the column itself is never granted for SELECT.

-- ------------------------------------------------------------- A. the column --

alter table public.users
  add column if not exists is_admin boolean not null default false;

-- RLS on public.users is row-level only: the "Users can update their own
-- profile" policy from 0001 says *which row* you may write, not which columns.
-- Table-wide UPDATE therefore made every column of your own row fair game, so
-- adding is_admin without this would hand every user a self-promotion button.
-- Closed the same way 0006 closed `email` for SELECT — with column GRANTs.
revoke insert, update on public.users from anon, authenticated;

-- The columns account-settings.tsx actually writes. is_admin and email are
-- absent by design; email is set once by the signup trigger (SECURITY DEFINER)
-- and changed through Supabase Auth, not here.
grant update (username, avatar_url, bio, membership_price)
  on public.users to authenticated;

-- The self-heal insert in app/studio/layout.tsx, for accounts that predate the
-- signup trigger. Its RLS policy already pins the row to auth.uid().
grant insert (id, email, username) on public.users to authenticated;

-- ------------------------------------------------------------- B. the test --

-- SECURITY DEFINER for the same reason as is_member_of in 0006: called from
-- inside a policy it must not be filtered by the policy it is describing.
-- STABLE lets the planner hoist it out of per-row evaluation.
--
-- Note this reads only the caller's own row, and no SELECT grant is issued on
-- the is_admin column. Who the admins are is not a list the client can pull.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select coalesce(
    (select u.is_admin from public.users u where u.id = (select auth.uid())),
    false
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
