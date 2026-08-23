/**
 * MoeGlow — 平台抽成比例 unit conversion and lookup.
 *
 * 0015 stores the rate in basis points (1 bps = 0.01%, so 1000 = 10%) because
 * money math must not inherit binary-float rounding. Every human-facing surface
 * speaks percent instead. Both directions live here so the Server Action and the
 * admin form cannot drift apart on how they round.
 *
 * The conversions below are pure and safe to import from Client Components; the
 * lookups at the bottom take a server client and are server-only. The
 * `import type` is erased at compile time, so it pulls nothing into the client
 * bundle — same arrangement as lib/creators.ts.
 */
import type { createClient } from '@/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** 100% — also the CHECK constraint's upper bound in 0015. */
export const MAX_COMMISSION_BPS = 10_000

/** Default from 0015, used when the settings row cannot be read. */
export const DEFAULT_COMMISSION_BPS = 1_000

/** 1000 → "10", 1250 → "12.5". Trailing zeros are dropped by Number→String. */
export function bpsToPercentText(bps: number): string {
  return String(bps / 100)
}

/**
 * "12.5" → 1250, rejecting anything outside 0–100 with null.
 *
 * Rounded rather than truncated because `12.35 * 100` is 1234.9999999999998 in
 * binary float, which would silently become 12.34%. The empty-string guard is
 * separate because `Number('')` is 0, not NaN — without it, clearing the field
 * would read as a valid 0%.
 */
export function percentTextToBps(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  const percent = Number(trimmed)
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null

  return Math.round(percent * 100)
}

/**
 * Split a gross amount the way the platform would at this rate.
 *
 * The platform's cut is rounded down so the creator is never short-changed by
 * a rounding artefact, and the creator's share is the remainder — which keeps
 * the two halves summing to exactly `gross` at every rate.
 */
export function splitAmount(gross: number, bps: number): { platform: number; creator: number } {
  const platform = Math.floor((gross * bps) / MAX_COMMISSION_BPS)
  return { platform, creator: gross - platform }
}

/** One row of the admin 創作者個別抽成 table — see 0016's listing function. */
export type CreatorCommissionRow = {
  id: string
  username: string | null
  avatar_url: string | null
  membership_price: number
  post_count: number
  /** null means this creator has no override and follows the global rate. */
  custom_commission_bps: number | null
  /** What actually applies: the override if set, else the global rate. */
  effective_bps: number
}

/**
 * The rate that actually applies to one creator.
 *
 * Resolved in Postgres (0016) rather than by reading both values here: the
 * override column is granted to nobody, so the SECURITY DEFINER function is the
 * only way to see it, and keeping the COALESCE there means the fallback rule has
 * exactly one definition.
 *
 * Returns null when the rate could not be resolved — a missing row, or a caller
 * who is neither the creator nor an admin. Callers computing real money must
 * treat null as a hard failure and must NOT substitute a default, or a creator
 * on a negotiated 30% would silently be paid out at 10%.
 */
export async function getEffectiveCommissionBps(
  supabase: ServerClient,
  userId: string,
): Promise<number | null> {
  const { data, error } = await supabase.rpc('effective_commission_bps', { creator: userId })

  if (error) {
    console.error('[commission] effective_commission_bps 失敗:', error.code, error.message)
    return null
  }
  return typeof data === 'number' ? data : null
}

/**
 * The admin listing, newest-and-busiest creators first.
 *
 * `search` is matched server-side (0016) over username and email rather than
 * filtered here, so it stays correct past the function's 100-row limit.
 * Non-admins get zero rows by construction — the gate is a WHERE clause in the
 * function, not something this wrapper enforces.
 */
export async function loadCreatorCommissions(
  supabase: ServerClient,
  search?: string,
): Promise<{ rows: CreatorCommissionRow[]; error: string | null }> {
  const { data, error } = await supabase.rpc('admin_creator_commissions', {
    search: search?.trim() || null,
  })

  if (error) {
    console.error('[commission] admin_creator_commissions 失敗:', error.code, error.message)
    return { rows: [], error: `${error.message}${error.code ? `（代碼 ${error.code}）` : ''}` }
  }
  return { rows: (data ?? []) as CreatorCommissionRow[], error: null }
}
