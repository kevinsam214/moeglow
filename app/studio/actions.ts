'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  COMMENT_SELECT,
  flattenComment,
  loadComments,
  type CommentRow,
  type PostComment,
} from '@/lib/posts'

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export type ActionResult = { ok: true } | { ok: false; error: string }

/**
 * Become a 榮譽騎士 of one creator (Patreon-style: subscriptions are per
 * creator, never global).
 *
 * Re-subscribing reuses the existing row — the unique (fan_id, creator_id)
 * constraint means a cancelled membership is reactivated rather than
 * duplicated.
 *
 * NOTE: this grants access with no payment step. It is the unlock path only
 * until a payment provider exists; at that point the write should move behind
 * a webhook running as the service role, and 0006's fan-writable policies
 * should be dropped.
 */
export async function subscribeToCreator(creatorId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }
  if (user.id === creatorId) {
    return { ok: false, error: '無法訂閱自己。' }
  }

  const { error } = await supabase.from('memberships').upsert(
    {
      fan_id: user.id,
      creator_id: creatorId,
      status: 'active',
      started_at: new Date().toISOString(),
      expires_at: null,
    },
    { onConflict: 'fan_id,creator_id' },
  )

  if (error) {
    console.error('[membership] subscribe failed:', error.message)
    return { ok: false, error: '訂閱失敗，請稍後再試。' }
  }

  revalidatePath('/studio')
  revalidatePath('/studio/explore')
  revalidatePath('/studio/following')
  revalidatePath(`/studio/profile/${creatorId}`)
  return { ok: true }
}

/**
 * Delete a post and its media.
 *
 * This runs server-side because the feed no longer hands the client a storage
 * path — public.feed_posts returns a short-lived signed URL, and locked posts
 * return nothing at all. The path is re-read from the row under the caller's
 * own session.
 */
export async function deletePost(postId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  const { data: post } = await supabase
    .from('posts')
    .select('author_id, media_path')
    .eq('id', postId)
    .maybeSingle()

  if (!post || post.author_id !== user.id) {
    return { ok: false, error: '找不到貼文，或你沒有權限刪除。' }
  }

  const { error } = await supabase.from('posts').delete().eq('id', postId)
  if (error) {
    console.error('[post] delete failed:', error.message)
    return { ok: false, error: '刪除失敗，請稍後再試。' }
  }

  // Best-effort: an orphaned file is harmless, a dangling row is not, so the
  // media only goes after the row is confirmed gone.
  if (post.media_path) {
    await supabase.storage.from('post-media').remove([post.media_path])
  }

  revalidatePath('/studio')
  // Both surfaces show the author's post count.
  revalidatePath('/studio/explore')
  revalidatePath('/studio/following')
  revalidatePath(`/studio/profile/${user.id}`)
  return { ok: true }
}

export type LikeResult =
  | { ok: true; liked: boolean; count: number }
  | { ok: false; error: string }

/**
 * Heart or un-heart a post, and report the resulting total.
 *
 * Takes the desired end state rather than "flip whatever is there": a fan
 * double-tapping fires two overlapping requests, and a toggle-relative-to-the-
 * database write would have them race to opposite answers. Stated as a target,
 * each write is idempotent and the last one in wins — which is the one the fan
 * saw last.
 *
 * Whether the post may be hearted at all is settled by RLS (0011): the insert
 * policy calls can_view_post, so a members-only post cannot be liked — or have
 * its existence confirmed — by someone who never unlocked it.
 *
 * No revalidatePath here. /studio and the profile pages read the session
 * cookie, so they are dynamic and re-render on their own next visit; the
 * returned count is what reconciles the tapping fan's own optimistic UI, and
 * busting the route cache on every heart would cost a full feed re-render for
 * nothing.
 */
export async function toggleLike(postId: string, liked: boolean): Promise<LikeResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  if (liked) {
    // ON CONFLICT DO NOTHING — re-liking an already-liked post is a no-op
    // rather than an error, which is what makes the retry above safe.
    const { error } = await supabase
      .from('post_likes')
      .upsert(
        { post_id: postId, user_id: user.id },
        { onConflict: 'post_id,user_id', ignoreDuplicates: true },
      )

    if (error) {
      console.error('[like] insert failed:', error.message)
      return { ok: false, error: '按讚失敗，請稍後再試。' }
    }
  } else {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', user.id)

    if (error) {
      console.error('[like] delete failed:', error.message)
      return { ok: false, error: '取消讚失敗，請稍後再試。' }
    }
  }

  // Re-read rather than trusting the client's arithmetic — other fans have been
  // hearting the same post in the meantime.
  const { count, error: countError } = await supabase
    .from('post_likes')
    .select('post_id', { count: 'exact', head: true })
    .eq('post_id', postId)

  if (countError) {
    console.error('[like] count failed:', countError.message)
    return { ok: false, error: '按讚失敗，請稍後再試。' }
  }

  return { ok: true, liked, count: count ?? 0 }
}

/** Longest comment we accept. Mirrors the check constraint in 0012. */
const MAX_COMMENT_LENGTH = 2000

export type CommentsResult =
  | { ok: true; comments: PostComment[] }
  | { ok: false; error: string }

export type AddCommentResult =
  | { ok: true; comment: PostComment }
  | { ok: false; error: string }

/**
 * A post's comments, fetched when the panel opens rather than with the feed.
 *
 * Eager-loading would put every comment of all 50 posts into the initial
 * payload for the sake of the one thread the reader might expand. The card
 * already has comment_count from feed_posts, which is all it needs to render
 * the collapsed state.
 */
export async function fetchComments(postId: string): Promise<CommentsResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  // A post the viewer cannot see yields an empty thread, not an error: RLS
  // filters the rows out, and saying "denied" would confirm they exist.
  return { ok: true, comments: await loadComments(supabase, postId) }
}

/**
 * Post a comment, or a reply to one, and hand back the stored row.
 *
 * Returning the created comment — author profile and all — is what lets the
 * client append it without re-fetching the thread or guessing at the timestamp
 * the database assigned.
 *
 * Whether the post accepts comments at all is settled by RLS (0012): the insert
 * policy calls can_view_post, so a members-only post cannot be commented on by
 * someone who never unlocked it. Whether parentId is a legal target is settled
 * by the trigger in 0013 — it must be a top-level comment on this same post,
 * which is what keeps replies exactly one level deep.
 */
export async function addComment(
  postId: string,
  body: string,
  parentId?: string | null,
): Promise<AddCommentResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  const trimmed = body.trim()
  if (!trimmed) {
    return { ok: false, error: '請先輸入留言內容。' }
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    return { ok: false, error: `留言不可超過 ${MAX_COMMENT_LENGTH} 字。` }
  }

  const { data, error } = await supabase
    .from('post_comments')
    .insert({
      post_id: postId,
      author_id: user.id,
      parent_id: parentId ?? null,
      body: trimmed,
    })
    .select(COMMENT_SELECT)
    .single()

  if (error || !data) {
    console.error('[comments] insert failed:', error?.message)
    return {
      ok: false,
      error: parentId ? '回覆失敗，請稍後再試。' : '留言失敗，請稍後再試。',
    }
  }

  return { ok: true, comment: flattenComment(data as unknown as CommentRow) }
}

/**
 * Remove a comment. Only ever your own.
 *
 * Three independent things enforce that, deliberately: the delete policy in
 * 0013 (`author_id = auth.uid()`), the explicit ownership check below, and the
 * UI only rendering the control on your own rows. RLS is the one that actually
 * cannot be bypassed — a direct POST to this action, or to PostgREST, gets the
 * same answer as the button does — but the check here fails closed if that
 * policy is ever loosened by mistake, and it turns a silent no-op into a clear
 * message.
 *
 * Deleting a top-level comment also removes the replies underneath it, via the
 * ON DELETE CASCADE in 0013. That is the one way someone else's words can
 * disappear at your request, and it is the conventional meaning of deleting a
 * comment that has been replied to.
 */
export async function deleteComment(commentId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  const { data: comment } = await supabase
    .from('post_comments')
    .select('author_id')
    .eq('id', commentId)
    .maybeSingle()

  if (!comment || comment.author_id !== user.id) {
    return { ok: false, error: '找不到留言，或你只能刪除自己的留言。' }
  }

  // Still scoped to the caller in the statement itself, so the window between
  // the check above and this delete cannot be used to remove anything else.
  const { data, error } = await supabase
    .from('post_comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', user.id)
    .select('id')

  if (error) {
    console.error('[comments] delete failed:', error.message)
    return { ok: false, error: '刪除留言失敗，請稍後再試。' }
  }
  if (!data || data.length === 0) {
    return { ok: false, error: '找不到留言，或你只能刪除自己的留言。' }
  }

  return { ok: true }
}

/**
 * Expire the cached routes that render another view of your own profile row.
 *
 * The 帳號設定 form writes public.users straight from the browser rather than
 * through a Server Action, so it can only call router.refresh() — and that
 * "clears the Client Cache for the current route" only, i.e. /studio/settings.
 * The 月費 it just saved is read back through public.creators on /studio/explore
 * and public.users on the profile page, so without this those routes keep
 * serving the old price and the save looks like it never happened.
 *
 * Same four paths as the membership actions above; the profile one is pinned to
 * the caller's own id, which is also why this takes no arguments — nothing here
 * is caller-supplied, so there is nothing to validate.
 */
export async function revalidateOwnProfilePaths(): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  revalidatePath('/studio')
  revalidatePath('/studio/explore')
  revalidatePath('/studio/following')
  revalidatePath(`/studio/profile/${user.id}`)
  return { ok: true }
}

/** Cancel a subscription. The row is kept so the history survives. */
export async function unsubscribeFromCreator(creatorId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: '請先登入。' }
  }

  const { error } = await supabase
    .from('memberships')
    .update({ status: 'canceled' })
    .eq('fan_id', user.id)
    .eq('creator_id', creatorId)

  if (error) {
    console.error('[membership] unsubscribe failed:', error.message)
    return { ok: false, error: '取消訂閱失敗，請稍後再試。' }
  }

  revalidatePath('/studio')
  revalidatePath('/studio/explore')
  revalidatePath('/studio/following')
  revalidatePath(`/studio/profile/${creatorId}`)
  return { ok: true }
}
