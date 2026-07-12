-- MoeGlow — users profile table
-- Run this in the Supabase Dashboard → SQL Editor (or via the Supabase CLI).
--
-- Supabase Auth already stores accounts in the private `auth.users` table.
-- This `public.users` table is the app-facing profile row, keyed 1:1 to the
-- auth account, and is what your frontend reads/writes.

create table if not exists public.users (
  id         uuid        primary key references auth.users (id) on delete cascade,
  email      text        not null,
  username   text        unique,
  created_at timestamptz not null default now()
);

-- Row Level Security: each user can only see and edit their own profile row.
alter table public.users enable row level security;

drop policy if exists "Users can view their own profile" on public.users;
create policy "Users can view their own profile"
  on public.users for select
  using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.users;
create policy "Users can update their own profile"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Auto-create the profile row whenever a new auth account signs up.
-- `username` is read from the metadata passed to supabase.auth.signUp().
-- SECURITY DEFINER lets the trigger insert past RLS on the user's behalf.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, username)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'username'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
