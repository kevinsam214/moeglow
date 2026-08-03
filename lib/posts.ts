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
  comment_count: number
}

/** One row of public.post_comments with its author's profile flattened in. */
export type PostComment = {
  id: string
  post_id: string
  author_id: string
  /** NULL for a top-level comment; the comment being replied to otherwise. */
  parent_id: string | null
  body: string
  created_at: string
  author_username: string | null
  author_avatar_url: string | null
}

/** The shape PostgREST returns for the author embed below. */
type CommentRow = Omit<PostComment, 'author_username' | 'author_avatar_url'> & {
  author: { username: string | null; avatar_url: string | null } | null
}

const COMMENT_SELECT =
  'id, post_id, author_id, parent_id, body, created_at, author:users(username, avatar_url)'

function flattenComment(row: CommentRow): PostComment {
  const { author, ...rest } = row
  return {
    ...rest,
    author_username: author?.username ?? null,
    author_avatar_url: author?.avatar_url ?? null,
  }
}

/**
 * One post's comments and replies, oldest first — a thread reads top to bottom.
 *
 * Both levels arrive in this single query, flat, and the UI groups them by
 * parent_id. There are only ever two levels (0013), so a recursive read would
 * buy nothing over sorting a flat list client-side.
 *
 * No feed_posts-style view here: post_comments RLS already returns nothing at
 * all for a post the viewer cannot see, which is the correct answer for a
 * comment (unlike a locked post, which still owes the UI a teaser row).
 *
 * The author profile arrives as a PostgREST embed, which works because 0006
 * made public.users readable to authenticated users while keeping email closed
 * behind a column grant.
 */
export async function loadComments(
  supabase: ServerClient,
  postId: string,
  limit = 200,
): Promise<PostComment[]> {
  const { data, error } = await supabase
    .from('post_comments')
    .select(COMMENT_SELECT)
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (error) {
    console.error('[comments] query failed:', error.message)
    return []
  }

  return (data ?? []).map((row) => flattenComment(row as unknown as CommentRow))
}

export { COMMENT_SELECT, flattenComment }
export type { CommentRow }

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
      'id, author_id, visibility, created_at, media_type, has_media, author_username, author_avatar_url, author_membership_price, unlocked, caption, media_path, like_count, liked_by_viewer, comment_count',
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
