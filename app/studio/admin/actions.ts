'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { isAdmin } from '@/lib/admin'
import { isValidCommissionRate, normalizeCommissionRate } from '@/lib/billing'

export type AdminActionResult = { ok: true; rate: number } | { ok: false; error: string }

/**
 * Set one creator's commission rate.
 *
 * A Server Action is reachable by a direct POST, not only through the button
 * that renders it, so this authorises from scratch every time: signed in, then
 * admin, then a rate in range. None of those checks trust anything the client
 * sent beyond the two arguments.
 *
 * They are also not the last line of defence. admin_set_commission_rate
 * re-checks is_admin() and the range inside the database, the guard trigger
 * rejects the write from a non-admin session whatever called it, and
 * `authenticated` holds no UPDATE privilege on the column in the first place
 * (0014). If every check here were deleted, a non-admin still could not move
 * the number — which is the property worth having.
 */
export async function setCommissionRate(
  creatorId: string,
  rate: number,
): Promise<AdminActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  if (!(await isAdmin(supabase))) {
    // Same wording whether the caller is a logged-in creator or a curious
    // script: there is nothing here to learn from the difference.
    return { ok: false, error: '你沒有權限調整抽成比例。' }
  }

  if (!creatorId) {
    return { ok: false, error: '缺少創作者 ID。' }
  }

  if (!isValidCommissionRate(rate)) {
    return { ok: false, error: '抽成比例必須介於 0% 與 100% 之間。' }
  }

  // Snap to numeric(5,4) here so the value returned to the UI is the value
  // stored, rather than something the column silently rounded.
  const normalized = normalizeCommissionRate(rate)

  const { data, error } = await supabase.rpc('admin_set_commission_rate', {
    creator: creatorId,
    rate: normalized,
  })

  if (error) {
    console.error('[admin] set commission rate failed:', error.message)
    return { ok: false, error: '更新失敗，請稍後再試。' }
  }

  revalidatePath('/studio/admin')
  return { ok: true, rate: Number(data) }
}
