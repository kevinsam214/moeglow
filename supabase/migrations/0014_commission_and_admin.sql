-- MoeGlow — per-creator commission rate, an admin role, and a charge ledger
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0006 (memberships, column grants on public.users).
--
-- THE CENTRAL PROBLEM. RLS is row-level, not column-level. 0001 gives every
-- user an UPDATE policy on their own public.users row, and nothing has ever
-- restricted WHICH columns that covers — so `authenticated` currently holds
-- UPDATE on all of them. Adding commission_rate under that arrangement would
-- let any creator zero out their own commission with one hand-written
-- PostgREST call. An RLS policy cannot stop it: the row is legitimately theirs.
--
-- So the rate is protected by four independent things, in order of how hard
-- they are to get around:
--
--   1. Column-level GRANT. `authenticated` is not granted UPDATE on
--      commission_rate at all, so the statement is refused on privileges
--      before RLS is even consulted. This is the real gate.
--   2. A BEFORE UPDATE trigger that rejects any change to the column from a
--      non-admin session, so the protection survives someone later re-granting
--      UPDATE too broadly.
--   3. The only write path, admin_set_commission_rate, is SECURITY DEFINER and
--      checks is_admin() itself before touching anything.
--   4. The column is not granted SELECT either: clients cannot read it. The
--      admin UI goes through a definer view gated on is_admin().
--
-- Admin is a row in public.admins, which has RLS on and no write policy at
-- all — meaning only the service role (SQL Editor, or a trusted backend) can
-- grant or revoke it. An admin cannot promote anyone, including themselves.

-- ----------------------------------------------------------------- A. admin --

create table if not exists public.admins (
  user_id    uuid        primary key references public.users (id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- Readable only to tell your own session that it is an admin. Deliberately not
-- "all admins are visible to each other": nothing in the app needs that.
drop policy if exists "Admins can read their own row" on public.admins;
create policy "Admins can read their own row"
  on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policy exists, so with RLS enabled every client write
-- is refused no matter who asks. The grants below say the same thing a second
-- way, at the privilege layer.
revoke insert, update, delete on public.admins from anon, authenticated;

-- Membership test. SECURITY DEFINER so it is not itself filtered by the policy
-- above, STABLE so the planner can hoist it out of per-row evaluation.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where a.user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ------------------------------------------------------------ B. the column --

-- Stored as a fraction, not a percentage: 0.1000 is 10%. numeric(5,4) holds
-- 0.0000 through 1.0000 exactly, which float would not.
alter table public.users
  add column if not exists commission_rate numeric(5,4) not null default 0.1000;

-- Range check at the storage layer, so no code path — not the admin function,
-- not a migration, not the SQL Editor — can store a negative or >100% rate.
do $$
begin
  alter table public.users
    add constraint users_commission_rate_range
    check (commission_rate >= 0 and commission_rate <= 1);
exception
  when duplicate_object then null;
end
$$;

-- ---------------------------------------------------- C. lock the column down --

-- Layer 1. Until now `authenticated` had UPDATE on every column of
-- public.users. Narrow it to exactly what the settings form writes
-- (components/studio/account-settings.tsx). commission_rate is absent, and so
-- are id, email and created_at — none of which the client has ever written:
-- email changes go through supabase.auth.updateUser(), and the signup trigger
-- writes the row via SECURITY DEFINER.
revoke update on public.users from anon, authenticated;
grant update (username, avatar_url, bio, membership_price) on public.users to authenticated;

-- Note what is NOT granted: select on commission_rate. 0006 replaced blanket
-- SELECT with an explicit column list and 0008 appended membership_price to it;
-- by staying off that list, the rate is invisible to every client query.

-- Layer 2. Defence in depth against a future over-broad grant.
create or replace function public.users_guard_commission_rate()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.commission_rate is not distinct from old.commission_rate then
    return new;
  end if;

  -- No end-user session means this is the service role, a migration, or the SQL
  -- Editor — all already inside the trust boundary. It cannot be an anonymous
  -- web request: `anon` has no UPDATE privilege at all after the revoke above,
  -- so such a statement fails before any trigger runs.
  if (select auth.uid()) is null then
    return new;
  end if;

  if not public.is_admin() then
    raise exception 'commission_rate may only be changed by an administrator';
  end if;

  return new;
end;
$$;

-- Plain BEFORE UPDATE rather than BEFORE UPDATE OF commission_rate: the latter
-- only fires when the column appears in the SET list, which is a detail of how
-- the caller wrote the statement and not something to hang a guard on.
drop trigger if exists users_guard_commission_rate on public.users;
create trigger users_guard_commission_rate
  before update on public.users
  for each row execute function public.users_guard_commission_rate();

-- ------------------------------------------------- D. the only write path --

-- Layer 3. Runs as the owner, so it holds the UPDATE privilege the caller does
-- not — which is exactly why it has to check is_admin() itself, first.
create or replace function public.admin_set_commission_rate(creator uuid, rate numeric)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored numeric;
begin
  if not public.is_admin() then
    raise exception 'only an administrator may change a commission rate';
  end if;

  if rate is null or rate < 0 or rate > 1 then
    raise exception 'commission_rate must be between 0 and 1, got %', rate;
  end if;

  update public.users
  set commission_rate = rate
  where id = creator
  returning commission_rate into stored;

  if stored is null then
    raise exception 'no such user: %', creator;
  end if;

  return stored;
end;
$$;

revoke execute on function public.admin_set_commission_rate(uuid, numeric) from public, anon;
grant execute on function public.admin_set_commission_rate(uuid, numeric) to authenticated;

-- Layer 4. What the admin screen reads. Definer, and every row is gated on
-- is_admin(), so a non-admin selecting from it gets nothing rather than an
-- error — there is no signal here to probe.
create or replace view public.admin_creator_rates
with (security_invoker = off) as
select
  u.id,
  u.username,
  u.avatar_url,
  u.membership_price,
  u.commission_rate,
  (
    select count(*) from public.memberships m
    where m.creator_id = u.id
      and m.status = 'active'
      and (m.expires_at is null or m.expires_at > now())
  ) as active_members
from public.users u
where public.is_admin();

revoke all on public.admin_creator_rates from anon, authenticated;
grant select on public.admin_creator_rates to authenticated;

-- --------------------------------------------------------------- E. ledger --

-- One row per charge, with the rate SNAPSHOTTED. Storing the rate that applied
-- is not redundant with users.commission_rate: rates change, and a receipt that
-- silently re-computes when someone edits a setting is not a receipt.
--
-- Amounts are whole TWD integers, matching users.membership_price.
create table if not exists public.subscription_charges (
  id               uuid        primary key default gen_random_uuid(),
  -- SET NULL rather than CASCADE: closing an account must not erase the
  -- platform's record of money that actually moved.
  fan_id           uuid        references public.users (id) on delete set null,
  creator_id       uuid        references public.users (id) on delete set null,
  gross_amount     integer     not null check (gross_amount >= 0),
  commission_rate  numeric(5,4) not null check (commission_rate >= 0 and commission_rate <= 1),
  platform_fee     integer     not null check (platform_fee >= 0),
  creator_earnings integer     not null check (creator_earnings >= 0),
  charged_at       timestamptz not null default now(),
  -- Rounding must not lose or invent money.
  constraint subscription_charges_splits_add_up
    check (platform_fee + creator_earnings = gross_amount)
);

create index if not exists subscription_charges_creator_idx
  on public.subscription_charges (creator_id, charged_at desc);

create index if not exists subscription_charges_fan_idx
  on public.subscription_charges (fan_id, charged_at desc);

alter table public.subscription_charges enable row level security;

drop policy if exists "Fans can read their own charges" on public.subscription_charges;
create policy "Fans can read their own charges"
  on public.subscription_charges for select to authenticated
  using (fan_id = (select auth.uid()));

-- A creator may see what was deducted from their own income. That does reveal
-- the rate applied to them, which is deliberate: hiding the deduction on a
-- payout statement would be worse than showing it.
drop policy if exists "Creators can read charges on their account" on public.subscription_charges;
create policy "Creators can read charges on their account"
  on public.subscription_charges for select to authenticated
  using (creator_id = (select auth.uid()));

drop policy if exists "Admins can read all charges" on public.subscription_charges;
create policy "Admins can read all charges"
  on public.subscription_charges for select to authenticated
  using (public.is_admin());

-- No write policy, and no write privilege: a client never records a charge.
revoke insert, update, delete on public.subscription_charges from anon, authenticated;

-- The split, computed server-side. The caller passes what was charged; it does
-- NOT pass the rate, because a caller-supplied rate is a caller-controlled
-- payout. The rate is read here, from the protected column, at charge time.
--
-- Granted to service_role ONLY. This is meant to be called by the payment
-- webhook once a provider exists — never from a user session, which is why
-- `authenticated` is excluded even for admins.
create or replace function public.record_subscription_charge(
  fan uuid,
  creator uuid,
  gross integer
)
returns public.subscription_charges
language plpgsql
security definer
set search_path = ''
as $$
declare
  rate numeric(5,4);
  fee  integer;
  saved public.subscription_charges;
begin
  if gross is null or gross < 0 then
    raise exception 'gross must be zero or more, got %', gross;
  end if;

  select u.commission_rate into rate
  from public.users u
  where u.id = creator;

  if rate is null then
    raise exception 'no such creator: %', creator;
  end if;

  -- Fee rounded, earnings taken as the remainder, so the two always sum to
  -- gross no matter how the rounding falls.
  fee := round(gross * rate);

  insert into public.subscription_charges (
    fan_id, creator_id, gross_amount, commission_rate, platform_fee, creator_earnings
  )
  values (fan, creator, gross, rate, fee, gross - fee)
  returning * into saved;

  return saved;
end;
$$;

revoke execute on function public.record_subscription_charge(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.record_subscription_charge(uuid, uuid, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- Granting admin (run separately, as the service role / SQL Editor):
--
--   insert into public.admins (user_id, note)
--   select id, 'founder' from public.users where username = 'YOUR_USERNAME';
--
-- There is deliberately no in-app way to do this.
-- ---------------------------------------------------------------------------
