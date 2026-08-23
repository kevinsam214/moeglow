'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { MAX_COMMISSION_BPS } from '@/lib/commission'
import type { ActionResult } from '@/app/studio/actions'

/**
 * Admin-only actions live in their own module rather than in
 * app/studio/actions.ts. Every export from a 'use server' file is a public HTTP
 * endpoint, so keeping the privileged ones in one small file makes the surface
 * that needs an is_admin check auditable at a glance.
 */

/**
 * Set the global platform commission rate.
 *
 * `bps` is basis points (see lib/commission.ts) — the form converts from the
 * percent the admin typed, so this never has to parse user text.
 */
export async function updateCommissionBps(bps: number): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  // Re-validated server-side because a Server Action is a public endpoint: the
  // form's check is a convenience for the admin, not a boundary. The CHECK
  // constraint in 0015 is the last line of defence behind this.
  if (!Number.isInteger(bps) || bps < 0 || bps > MAX_COMMISSION_BPS) {
    return { ok: false, error: '抽成比例必須在 0% 到 100% 之間。' }
  }

  // RLS (0015) is the real gate — this call cannot grant anything it denies.
  // It exists to turn a policy rejection into a clear message: PostgREST does
  // not treat a policy mismatch as an error, it just updates zero rows, which
  // would otherwise surface as a silent no-op.
  //
  // users.is_admin has no SELECT grant (0014), so this SECURITY DEFINER helper
  // is the only way to read the flag at all.
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin')

  if (adminError) {
    console.error('[admin] is_admin() 查詢失敗:', adminError.message)
    return { ok: false, error: '無法確認管理員身分，請稍後再試。' }
  }
  if (!isAdmin) {
    return { ok: false, error: '只有管理員可以修改平台抽成比例。' }
  }

  // updated_at / updated_by are deliberately absent: 0015's trigger stamps
  // them, and the column GRANT would reject them if sent.
  const { data, error } = await supabase
    .from('platform_settings')
    .update({ commission_bps: bps })
    .eq('id', true)
    .select('commission_bps, updated_at')

  if (error) {
    console.error('[admin] 抽成比例寫入失敗:', error.code, error.message)
    return { ok: false, error: `寫入失敗：${error.message}（代碼 ${error.code}）` }
  }
  if (!data || data.length === 0) {
    // is_admin() passed but RLS still matched nothing: either the flag was
    // revoked between the two calls, or 0015's seed row is missing.
    return {
      ok: false,
      error: '寫入未生效：RLS 未匹配任何資料列（請確認 0015 的種子列存在）。',
    }
  }

  revalidatePath('/studio/admin')
  return { ok: true }
}

/** public.users.id is the auth.users UUID, so a malformed arg is caught early. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Result of a per-creator write. Carries the resulting effective rate so the UI
 * can confirm what the creator now actually pays — which matters most when
 * clearing an override, where the answer is「whatever the global rate is」and
 * not the value that was just removed.
 */
export type CreatorCommissionResult =
  | { ok: true; effectiveBps: number }
  | { ok: false; error: string }

/**
 * Set or clear one creator's commission override.
 *
 * Pass `null` for `bps` to remove the override and fall back to the global rate.
 */
export async function updateCreatorCommission(
  userId: string,
  bps: number | null,
): Promise<CreatorCommissionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }
  if (!UUID_RE.test(userId)) {
    return { ok: false, error: '創作者 ID 格式不正確。' }
  }
  if (bps !== null && (!Number.isInteger(bps) || bps < 0 || bps > MAX_COMMISSION_BPS)) {
    return { ok: false, error: '抽成比例必須在 0% 到 100% 之間。' }
  }

  // 0016's set_creator_commission() checks is_admin() itself and raises 42501
  // otherwise — that is the gate. This only turns it into a readable message.
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin')

  if (adminError) {
    console.error('[admin] is_admin() 查詢失敗:', adminError.message)
    return { ok: false, error: '無法確認管理員身分，請稍後再試。' }
  }
  if (!isAdmin) {
    return { ok: false, error: '只有管理員可以修改創作者抽成比例。' }
  }

  // The column has no UPDATE grant at all (0016), so this RPC is the only write
  // path in existence — there is no PostgREST equivalent to fall back on.
  const { data, error } = await supabase.rpc('set_creator_commission', {
    target: userId,
    bps,
  })

  if (error) {
    console.error('[admin] set_creator_commission 失敗:', error.code, error.message)
    return {
      ok: false,
      error: `寫入失敗：${error.message}${error.code ? `（代碼 ${error.code}）` : ''}`,
    }
  }

  revalidatePath('/studio/admin')
  return {
    ok: true,
    // The function returns the resulting effective rate; fall back to the
    // requested value only if the response shape is unexpected.
    effectiveBps: typeof data === 'number' ? data : (bps ?? 0),
  }
}
