'use client'

import { useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { cn, formatCount } from '@/lib/utils'
import { LikeButton } from '@/components/studio/like-button'
import { CommentSection } from '@/components/studio/comment-section'

/**
 * The action bar under a post, plus the 留言區 it expands into.
 *
 * The heart and the comment toggle live in one client component because the
 * toggle and the panel below it share a piece of state, and a server component
 * cannot hold it. That is also why the bar owns the comment total: adding or
 * deleting a comment inside the panel has to move the number on the collapsed
 * button.
 */
export function PostActions({
  postId,
  postAuthorId,
  initialLiked,
  initialLikeCount,
  initialCommentCount,
  currentUserId,
  locked = false,
}: {
  postId: string
  postAuthorId: string
  initialLiked: boolean
  initialLikeCount: number
  initialCommentCount: number
  currentUserId?: string
  /** A members-only post the viewer has not unlocked: countable, not readable. */
  locked?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [commentCount, setCommentCount] = useState(initialCommentCount)

  return (
    <div className="border-t border-studio-line/60">
      <div className="flex items-center gap-1 px-4 py-2.5 sm:px-5">
        <LikeButton
          postId={postId}
          initialLiked={initialLiked}
          initialCount={initialLikeCount}
          locked={locked}
        />

        {locked ? (
          <span
            className="flex items-center gap-2 rounded-full px-2 py-1.5 text-sm text-studio-subtle"
            title="成為榮譽騎士後即可查看留言"
          >
            <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span className="tabular-nums">{formatCount(commentCount)}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-label={open ? '收起留言' : '查看留言'}
            className={cn(
              'amber-gloss flex items-center gap-2 rounded-full px-2 py-1.5 text-sm font-medium',
              'transition-transform active:scale-90',
              open
                ? 'text-studio-gold hover:bg-studio-gold/10'
                : 'text-studio-gray hover:bg-studio-hover hover:text-studio-gold',
            )}
          >
            <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span className="tabular-nums">{formatCount(commentCount)}</span>
          </button>
        )}
      </div>

      {open && !locked && (
        <CommentSection
          postId={postId}
          postAuthorId={postAuthorId}
          currentUserId={currentUserId}
          onCountChange={(delta) => setCommentCount((prev) => Math.max(0, prev + delta))}
        />
      )}
    </div>
  )
}
