'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toggleLike } from '@/app/studio/actions'

type LikeState = { liked: boolean; count: number }

/** 9,999 stays as it is; 12,345 becomes 1.2萬 — a feed row has no room for six digits. */
function formatCount(count: number): string {
  if (count < 10000) return count.toLocaleString('zh-TW')
  const wan = count / 10000
  return `${wan >= 100 ? Math.round(wan) : wan.toFixed(1).replace(/\.0$/, '')}萬`
}

/**
 * The 愛心 on a post.
 *
 * The heart fills and the total moves on the same frame as the tap — a like is
 * a reflex, and waiting a round trip to acknowledge one feels broken. The
 * server's count then replaces the guess, which matters because other fans are
 * hearting the same post at the same time: useOptimistic shows count + 1, the
 * response may well say + 3.
 *
 * If the write fails, React drops the optimistic value on its own when the
 * transition ends and the heart springs back to whatever the server last said.
 */
export function LikeButton({
  postId,
  initialLiked,
  initialCount,
  locked = false,
}: {
  postId: string
  initialLiked: boolean
  initialCount: number
  /** A members-only post the viewer has not unlocked: countable, not likeable. */
  locked?: boolean
}) {
  const [state, setState] = useState<LikeState>({
    liked: initialLiked,
    count: initialCount,
  })
  const [view, applyOptimistic] = useOptimistic(state, (prev, liked: boolean) => ({
    liked,
    count: Math.max(0, prev.count + (liked ? 1 : -1)),
  }))
  const [, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleClick() {
    // Read the desired state off the optimistic view, not off `state`: on a
    // double-tap the second click lands before the first response does.
    const next = !view.liked

    startTransition(async () => {
      applyOptimistic(next)
      setError(null)

      const result = await toggleLike(postId, next)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setState({ liked: result.liked, count: result.count })
    })
  }

  if (locked) {
    return (
      <span
        className="flex items-center gap-2 rounded-full px-2 py-1.5 text-sm text-studio-subtle"
        title="成為榮譽騎士後即可按讚"
      >
        <Heart className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        <span className="tabular-nums">{formatCount(view.count)}</span>
      </span>
    )
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={view.liked}
        aria-label={view.liked ? '收回愛心' : '給這則貼文一個愛心'}
        className={cn(
          'amber-gloss flex items-center gap-2 rounded-full px-2 py-1.5 text-sm font-medium',
          'transition-transform active:scale-90',
          view.liked
            ? 'text-rose-500 hover:bg-rose-50 hover:text-rose-600'
            : 'text-studio-gray hover:bg-studio-hover hover:text-rose-500',
        )}
      >
        <Heart
          // Re-keyed on each fill so the pop replays on every like, not just the first.
          key={view.liked ? 'liked' : 'unliked'}
          className={cn('h-5 w-5', view.liked && 'heart-pop fill-current')}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="tabular-nums">{formatCount(view.count)}</span>
      </button>

      {error && (
        <span role="alert" className="text-xs text-red-500">
          {error}
        </span>
      )}
    </div>
  )
}
