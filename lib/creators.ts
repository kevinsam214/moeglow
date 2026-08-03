import type { createClient } from '@/lib/supabase/server'
import type { CreatorSummary } from '@/lib/posts'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** A row of public.creators — one card on the explore page. */
export type CreatorRow = {
  id: string
  username: string | null
  avatar_url: string | null
  bio: string | null
  membership_price: number
  post_count: number
  members_post_count: number
  knight_count: number
  subscribed: boolean
}

/**
 * The creator directory, most-supported first.
 *
 * `subscribed` is resolved inside the view, so rendering N cards costs one
 * query rather than N membership checks.
 */
export async function loadCreators(
  supabase: ServerClient,
  options: { excludeId?: string; limit?: number } = {},
): Promise<CreatorRow[]> {
  const { excludeId, limit = 60 } = options

  let query = supabase
    .from('creators')
    .select(
      'id, username, avatar_url, bio, membership_price, post_count, members_post_count, knight_count, subscribed',
    )
    .order('knight_count', { ascending: false })
    .order('post_count', { ascending: false })
    .limit(limit)

  if (excludeId) {
    query = query.neq('id', excludeId)
  }

  const { data, error } = await query
  if (error) {
    console.error('[creators] query failed:', error.message)
    return []
  }

  return (data ?? []) as CreatorRow[]
}

export function creatorSummaryFromRow(row: CreatorRow): CreatorSummary {
  return {
    id: row.id,
    name: row.username ?? '創作者',
    avatarUrl: row.avatar_url,
    price: row.membership_price,
  }
}

/** A row of public.my_memberships — one creator the viewer supports. */
export type MembershipRow = {
  id: string
  username: string | null
  avatar_url: string | null
  bio: string | null
  membership_price: number
  status: 'active' | 'canceled' | 'expired'
  started_at: string
  expires_at: string | null
  post_count: number
  members_post_count: number
}

/** Whether a membership row still grants access right now. */
export function isActiveMembership(row: MembershipRow): boolean {
  if (row.status !== 'active') return false
  return row.expires_at === null || new Date(row.expires_at) > new Date()
}

/**
 * Every creator the viewer has ever subscribed to, newest first.
 *
 * Cancelled rows come back too — the caller splits them out so the page can
 * offer them as re-subscribes rather than losing the history.
 */
export async function loadMyMemberships(
  supabase: ServerClient,
): Promise<MembershipRow[]> {
  const { data, error } = await supabase
    .from('my_memberships')
    .select(
      'id, username, avatar_url, bio, membership_price, status, started_at, expires_at, post_count, members_post_count',
    )
    .order('started_at', { ascending: false })

  if (error) {
    console.error('[memberships] query failed:', error.message)
    return []
  }

  return (data ?? []) as MembershipRow[]
}

export function membershipSummary(row: MembershipRow): CreatorSummary {
  return {
    id: row.id,
    name: row.username ?? '創作者',
    avatarUrl: row.avatar_url,
    price: row.membership_price,
  }
}
