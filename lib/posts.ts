import type { createClient } from '@/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** Signed URLs are minted per render; an hour outlives any realistic page view. */
const SIGNED_URL_TTL_SECONDS = 60 * 60

/** A row of public.feed_posts — caption/media_path arrive NULL when locked. */
type FeedPostRow = {
  id: string
  author_id: string
  visibility: 'public' | 'members'
  created_at: string
  media_type: 'image' | 'video' | null
  has_media: boolean
  author_username: string | null
  author_avatar_url: string | null
  author_membership_price: number
  unlocked: boolean
  caption: string | null
  media_path: string | null
  like_count: number
  liked_by_viewer: boolean
}

/** What the UI consumes: the same row with media_path resolved to a URL. */
export type FeedPost = Omit<FeedPostRow, 'media_path'> & { media_url: string | null }

/** The creator identity an unlock modal needs, from wherever it is rendered. */
export type CreatorSummary = {
  id: string
  name: string
  avatarUrl: string | null
  price: number
}

export function creatorFromPost(post: FeedPost): CreatorSummary {
  return {
    id: post.author_id,
    name: post.author_username ?? '創作者',
    avatarUrl: post.author_avatar_url,
    price: post.author_membership_price,
  }
}

/**
 * Load the feed through public.feed_posts and mint signed URLs for whatever
 * media the viewer is actually allowed to see.
 *
 * The view has already redacted locked posts, so an unauthorised caption or
 * media path never reaches this process — signing cannot leak what was never
 * fetched. post-media is a private bucket (0007), hence the signing step.
 */
export async function loadFeed(
  supabase: ServerClient,
  options: { authorId?: string; limit?: number } = {},
): Promise<FeedPost[]> {
  const { authorId, limit = 50 } = options

  let query = supabase
    .from('feed_posts')
    .select(
      'id, author_id, visibility, created_at, media_type, has_media, author_username, author_avatar_url, author_membership_price, unlocked, caption, media_path, like_count, liked_by_viewer',
    )
    .order('created_at', { ascending: false })
    .limit(limit)

  if (authorId) {
    query = query.eq('author_id', authorId)
  }

  const { data, error } = await query
  if (error) {
    console.error('[feed] query failed:', error.message)
    return []
  }

  const rows = (data ?? []) as FeedPostRow[]
  const paths = rows.map((row) => row.media_path).filter((p): p is string => Boolean(p))

  // One batched call rather than one per post.
  const signedByPath = new Map<string, string>()
  if (paths.length > 0) {
    const { data: signed, error: signError } = await supabase.storage
      .from('post-media')
      .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)

    if (signError) {
      console.error('[feed] signing failed:', signError.message)
    }
    for (const entry of signed ?? []) {
      if (entry.signedUrl && entry.path) {
        signedByPath.set(entry.path, entry.signedUrl)
      }
    }
  }

  return rows.map(({ media_path, ...rest }) => ({
    ...rest,
    media_url: media_path ? (signedByPath.get(media_path) ?? null) : null,
  }))
}

/** Whether the viewer is an active 榮譽騎士 of this creator. */
export async function isMemberOf(
  supabase: ServerClient,
  creatorId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_member_of', { creator: creatorId })
  if (error) {
    console.error('[membership] check failed:', error.message)
    return false
  }
  return data === true
}
