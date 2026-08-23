-- MoeGlow — 平台抽成比例 (global platform commission rate)
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0014 (public.is_admin()).
--
-- One global setting, so this is a deliberately single-row table rather than a
-- key/value store: a typed column gets a CHECK constraint and a real integer,
-- where a generic `value text` would push validation into the app.
--
-- Three parts:
--   A. public.platform_settings — the singleton row.
--   B. RLS: everyone signed in reads, only public.is_admin() writes.
--   C. A stamp trigger, so updated_at/updated_by cannot be forged by the client.

-- ------------------------------------------------------------- A. the table --

-- Stored in basis points (1 bps = 0.01%), so 1000 = 10% and 1250 = 12.5%.
-- An integer rather than numeric/float for the same reason membership_price is
-- an integer in 0008: money math must not inherit binary-float rounding, and
-- PostgREST hands numeric back in a form the client has to re-parse. The UI
-- speaks percent and converts at the edge.
create table if not exists public.platform_settings (
  -- `id boolean primary key default true` + the CHECK below is the singleton
  -- idiom: `true` is the only value that satisfies both, so a second row is
  -- structurally impossible rather than merely discouraged.
  id             boolean     primary key default true,
  commission_bps integer     not null default 1000,
  updated_at     timestamptz not null default now(),
  updated_by     uuid        references public.users (id) on delete set null,
  constraint platform_settings_singleton check (id),
  constraint platform_settings_commission_range check (commission_bps between 0 and 10000)
);

-- Seed the one row. Without it every UPDATE would match zero rows and the admin
-- form would report「找不到設定」forever — there is no INSERT path for clients.
insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

-- ---------------------------------------------------------------- B. access --

alter table public.platform_settings enable row level security;

-- The rate is not a secret: a creator has to be able to see what the platform
-- takes before agreeing to a price, so every signed-in user may read it.
drop policy if exists "Platform settings are readable by authenticated users"
  on public.platform_settings;
create policy "Platform settings are readable by authenticated users"
  on public.platform_settings for select to authenticated
  using (true);

-- The write gate. public.is_admin() (0014) reads the caller's own is_admin
-- flag through SECURITY DEFINER, which is what makes this checkable at all —
-- the column itself has no SELECT grant, so the client cannot self-assess.
drop policy if exists "Only admins can update platform settings"
  on public.platform_settings;
create policy "Only admins can update platform settings"
  on public.platform_settings for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No INSERT or DELETE policy is defined, so RLS denies both for anon and
-- authenticated by default — the singleton row cannot be dropped or duplicated
-- even by an admin. The revoke says the same thing at the GRANT layer.
--
-- Starts from `all` because Supabase's default privileges grant every table in
-- `public` to anon and authenticated on creation, anon included. Same shape as
-- 0009: strip everything, then add back exactly what is needed.
revoke all on public.platform_settings from anon, authenticated;

grant select on public.platform_settings to authenticated;

-- Only the rate is client-writable. updated_at/updated_by are set by the
-- trigger in part C, so leaving them out here means a forged value is rejected
-- by Postgres rather than silently overwritten.
grant update (commission_bps) on public.platform_settings to authenticated;

-- ----------------------------------------------------------------- C. audit --

-- A money-affecting setting should record who last moved it. Stamped in a
-- trigger rather than by the app so the values cannot be spoofed by a
-- hand-crafted PostgREST request, and so they stay correct no matter which
-- code path performs the write.
--
-- SECURITY INVOKER (the default): this only writes to the row already being
-- updated, so it needs no elevated rights, and auth.uid() must resolve to the
-- actual caller. A service-role write leaves updated_by null, which is why the
-- column is nullable.
create or replace function public.stamp_platform_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

drop trigger if exists platform_settings_stamp on public.platform_settings;
create trigger platform_settings_stamp
  before update on public.platform_settings
  for each row execute function public.stamp_platform_settings();
