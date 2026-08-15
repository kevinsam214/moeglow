import type { createClient } from '@/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** A row of public.admin_creator_rates — the admin-only view added in 0014. */
export type CreatorRateRow = {
  id: string
  username: string | null
  avatar_url: string | null
  membership_price: number
  commission_rate: number
  active_members: number
}

/**
 * Whether the caller holds admin.
 *
 * Goes through the is_admin() function rather than reading public.admins
 * directly, so there is one definition of "is an admin" shared by the policies,
 * the guard trigger, the write function and this app.
 *
 * Fails closed: any error answers no.
 */
export async function isAdmin(supabase: ServerClient): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_admin')
  if (error) {
    console.error('[admin] check failed:', error.message)
    return false
  }
  return data === true
}

/**
 * Every account with its commission rate, busiest creators first.
 *
 * public.users.commission_rate is not granted to clients at all, so this reads
 * the definer view instead — which returns zero rows to a non-admin rather than
 * raising, meaning a non-admin cannot even tell the view is there.
 */
export async function loadCreatorRates(supabase: ServerClient): Promise<CreatorRateRow[]> {
  const { data, error } = await supabase
    .from('admin_creator_rates')
    .select('id, username, avatar_url, membership_price, commission_rate, active_members')
    .order('active_members', { ascending: false })
    .order('username', { ascending: true })

  if (error) {
    console.error('[admin] rate list failed:', error.message)
    return []
  }

  // PostgREST can hand numeric back as a string depending on the column; coerce
  // rather than trusting it, since these two feed an arithmetic preview.
  return (data ?? []).map((row) => ({
    ...row,
    commission_rate: Number(row.commission_rate),
    membership_price: Number(row.membership_price),
    active_members: Number(row.active_members),
  })) as CreatorRateRow[]
}
