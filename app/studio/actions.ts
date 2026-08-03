'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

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
