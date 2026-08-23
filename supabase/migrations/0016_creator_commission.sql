-- MoeGlow — 創作者個別抽成比例 (per-creator commission override)
-- Run in the Supabase Dashboard → SQL Editor (project: hunxwndnelrbtjiyhcsz).
-- Depends on 0014 (public.is_admin()) and 0015 (public.platform_settings).
--
-- NULL means「套用全域設定」rather than 0%: an override has to be
-- distinguishable from a deliberate zero-commission deal, which a sentinel
-- value like -1 or 0 could not express.
--
-- Four parts:
--   A. public.users.custom_commission_bps — the override, granted to nobody.
--   B. public.effective_commission_bps() — the override-or-global resolution.
--   C. public.set_creator_commission() — the admin-only write path.
--   D. public.admin_creator_commissions() — the admin-only listing.

-- ------------------------------------------------------------- A. the column --

alter table public.users
  add column if not exists custom_commission_bps integer;

-- Same shape as 0008's price constraint. NULL passes deliberately — it is the
-- "no override" state, not a missing value.
do $$
begin
  alter table public.users
    add constraint users_custom_commission_range
    check (custom_commission_bps is null or custom_commission_bps between 0 and 10000);
exception
  when duplicate_object then null;
end
$$;

-- No GRANT is issued for this column, and that omission IS the security model.
--
-- 0006 replaced blanket SELECT on public.users with an explicit column list and
-- 0014 did the same for UPDATE, so a newly added column falls outside both
-- lists automatically: through PostgREST it is neither readable nor writable by
-- anon or authenticated. Concretely, a creator cannot discover their own rate
-- by selecting it, and — more importantly — cannot grant themselves a 0% cut by
-- PATCHing their own profile row, even though the 0001 policy still lets them
-- update that row's other columns.
--
-- Every legitimate path therefore goes through the SECURITY DEFINER functions
-- below, each of which checks public.is_admin() for itself.

-- --------------------------------------------------- B. the effective rate --

-- The resolution rule the whole feature exists for: the creator's own override
-- if set, otherwise the global rate from 0015, otherwise the same 10% default
-- that 0015's column carries (reached only if the singleton row is missing).
--
-- SECURITY DEFINER because the column it reads is granted to nobody; STABLE so
-- the planner can hoist it. Commercial terms are confidential per creator, so
-- the guard admits a creator reading their own rate and an admin reading
-- anyone's, and refuses everything else rather than leaking who negotiated a
-- special deal.
create or replace function public.effective_commission_bps(creator uuid)
returns integer
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_result integer;
begin
  if not (public.is_admin() or creator = (select auth.uid())) then
    raise exception 'not allowed to read the commission rate for this creator'
      using errcode = '42501';
  end if;

  select coalesce(
           u.custom_commission_bps,
           (select s.commission_bps from public.platform_settings s where s.id),
           1000
         )
    into v_result
    from public.users u
   where u.id = creator;

  -- Null only when no row matched: the coalesce above cannot return null.
  if v_result is null then
    raise exception 'creator % not found', creator using errcode = 'P0002';
  end if;

  return v_result;
end;
$$;

revoke execute on function public.effective_commission_bps(uuid) from public;
grant execute on function public.effective_commission_bps(uuid) to authenticated;

-- ------------------------------------------------------------- C. the write --

-- Pass NULL for `bps` to clear the override and fall back to the global rate.
-- Returns the resulting effective rate so the caller does not have to re-read
-- it, which also means clearing an override reports the global value it landed
-- on rather than a bare null.
create or replace function public.set_creator_commission(target uuid, bps integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin may set a creator commission rate'
      using errcode = '42501';
  end if;

  -- Checked here as well as by the column constraint: this gives the admin UI a
  -- clean error instead of a raw constraint-violation message.
  if bps is not null and (bps < 0 or bps > 10000) then
    raise exception 'commission must be between 0 and 10000 bps, got %', bps
      using errcode = '23514';
  end if;

  update public.users set custom_commission_bps = bps where id = target;

  if not found then
    raise exception 'creator % not found', target using errcode = 'P0002';
  end if;

  return public.effective_commission_bps(target);
end;
$$;

revoke execute on function public.set_creator_commission(uuid, integer) from public;
grant execute on function public.set_creator_commission(uuid, integer) to authenticated;

-- ----------------------------------------------------------- D. the listing --

-- One row per account for the admin table, newest-and-busiest creators first.
--
-- Written in SQL rather than plpgsql on purpose: a plpgsql function with
-- RETURNS TABLE puts its output column names in scope as variables, which
-- collide with the same-named table columns ("column reference is ambiguous").
-- A plain SQL body has no such scope, so the admin gate becomes a WHERE clause
-- and a non-admin simply gets zero rows instead of an exception — acceptable
-- for a listing, and the page 404s non-admins long before this runs.
--
-- Lists every account, not just those with posts: an admin needs to be able to
-- pre-agree a rate with someone who has not published yet. post_count is
-- returned so actual creators sort to the top and are recognisable.
--
-- `search` also matches email, which is otherwise revoked (0006) — searchable
-- but deliberately NOT returned, so the admin can look someone up without the
-- column being re-exposed through this function.
create or replace function public.admin_creator_commissions(search text default null)
returns table (
  id                    uuid,
  username              text,
  avatar_url            text,
  membership_price      integer,
  post_count            bigint,
  custom_commission_bps integer,
  effective_bps         integer
)
language sql
security definer
stable
set search_path = ''
as $$
  select
    u.id,
    u.username,
    u.avatar_url,
    u.membership_price,
    (select count(*) from public.posts p where p.author_id = u.id),
    u.custom_commission_bps,
    coalesce(
      u.custom_commission_bps,
      (select s.commission_bps from public.platform_settings s where s.id),
      1000
    )
  from public.users u
  where public.is_admin()
    and (
      search is null
      or search = ''
      or u.username ilike '%' || search || '%'
      or u.email    ilike '%' || search || '%'
    )
  order by (select count(*) from public.posts p where p.author_id = u.id) desc,
           u.username asc nulls last
  limit 100;
$$;

revoke execute on function public.admin_creator_commissions(text) from public;
grant execute on function public.admin_creator_commissions(text) to authenticated;
