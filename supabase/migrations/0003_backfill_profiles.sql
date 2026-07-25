-- MoeGlow — backfill missing public.users profile rows + enable app-side self-heal
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
--
-- Context: accounts created before the on_auth_user_created trigger existed have
-- no profile row. This backfills them, and adds an INSERT policy so the app can
-- self-heal a missing row on login going forward.

-- 1) Let authenticated users insert their own profile row (RLS: own id only).
drop policy if exists "Users can insert their own profile" on public.users;
create policy "Users can insert their own profile"
  on public.users for insert to authenticated
  with check (auth.uid() = id);

-- 2) One-time backfill: create a profile row for every auth user missing one.
--    Username comes from signup metadata, falling back to the email local-part.
insert into public.users (id, email, username)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'username', split_part(u.email, '@', 1))
from auth.users u
left join public.users p on p.id = u.id
where p.id is null
  and u.email is not null;
