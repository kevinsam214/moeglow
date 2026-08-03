'use client'

import type React from 'react'
import { useEffect, useMemo, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { CornerDownRight, Loader2, Send, Trash2, X } from 'lucide-react'
import { cn, timeAgo } from '@/lib/utils'
import { addComment, deleteComment, fetchComments } from '@/app/studio/actions'
import type { PostComment } from '@/lib/posts'

const MAX_COMMENT_LENGTH = 2000

/** Show the counter only once it is close enough to matter. */
const COUNTER_VISIBLE_FROM = 1800

/** A top-level comment with the replies hanging off it. Exactly two levels. */
type Thread = { comment: PostComment; replies: PostComment[] }

/** Who is being replied to, and which top-level comment the reply attaches to. */
type ReplyTarget = { parentId: string; name: string }

/**
 * Groups the flat list from the server into threads.
 *
 * The rows arrive sorted by created_at, and this preserves that order at both
 * levels, so a thread reads top to bottom without a second sort.
 */
function buildThreads(all: PostComment[]): Thread[] {
  const repliesByParent = new Map<string, PostComment[]>()
  for (const comment of all) {
    if (!comment.parent_id) continue
    const siblings = repliesByParent.get(comment.parent_id)
    if (siblings) siblings.push(comment)
    else repliesByParent.set(comment.parent_id, [comment])
  }

  return all
    .filter((comment) => !comment.parent_id)
    .map((comment) => ({ comment, replies: repliesByParent.get(comment.id) ?? [] }))
}

/**
 * The expanded 留言區 under one post: the threads, then a box to add to them.
 *
 * Mounted only once the reader opens it, which is what makes the fetch-on-mount
 * below the whole loading strategy — the feed itself carries no comment bodies.
 */
export function CommentSection({
  postId,
  currentUserId,
  onCountChange,
}: {
  postId: string
  currentUserId?: string
  /** Reports net additions/removals so the collapsed toggle stays truthful. */
  onCountChange: (delta: number) => void
}) {
  const [comments, setComments] = useState<PostComment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)

  useEffect(() => {
    let active = true

    fetchComments(postId)
      .then((result) => {
        if (!active) return
        if (!result.ok) {
          setLoadError(result.error)
          return
        }
        setComments(result.comments)
      })
      .catch((err) => {
        console.error('[comments] load failed:', err)
        if (active) setLoadError('留言載入失敗，請重新整理再試。')
      })

    // The panel can be collapsed again before the request lands.
    return () => {
      active = false
    }
  }, [postId])

  const threads = useMemo(() => buildThreads(comments ?? []), [comments])

  function handleAdded(comment: PostComment) {
    setComments((prev) => [...(prev ?? []), comment])
    onCountChange(1)
    setReplyTo(null)
  }

  /**
   * A top-level comment takes its replies with it — the database cascades
   * (0013), so the count has to move by the whole subtree, not by one.
   */
  function handleDeleted(deleted: PostComment) {
    const all = comments ?? []
    const removed = new Set<string>([deleted.id])
    if (!deleted.parent_id) {
      for (const c of all) {
        if (c.parent_id === deleted.id) removed.add(c.id)
      }
    }

    setComments(all.filter((c) => !removed.has(c.id)))
    onCountChange(-removed.size)
    if (replyTo && removed.has(replyTo.parentId)) setReplyTo(null)
  }

  /**
   * Replying to a reply attaches to that reply's parent, not to the reply — the
   * schema allows one level and no more (0013). The name still shows who is
   * being answered, so the flattening is visible rather than silent.
   */
  function handleReply(comment: PostComment) {
    setReplyTo({
      parentId: comment.parent_id ?? comment.id,
      name: comment.author_username ?? '創作者',
    })
  }

  return (
    <div className="border-t border-studio-line/60 bg-studio-bg/40 px-4 py-4 sm:px-5">
      {loadError && (
        <p role="alert" className="pb-3 text-sm text-red-500">
          {loadError}
        </p>
      )}

      {comments === null && !loadError && (
        <p className="flex items-center gap-2 pb-3 text-sm text-studio-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          載入留言中…
        </p>
      )}

      {comments !== null && comments.length === 0 && (
        <p className="pb-3 text-sm text-studio-muted">還沒有留言，成為第一個留言的人吧！</p>
      )}

      {threads.length > 0 && (
        <ul className="mb-1 flex max-h-96 flex-col gap-4 overflow-y-auto pb-3">
          {threads.map(({ comment, replies }) => (
            <li key={comment.id}>
              <CommentRow
                comment={comment}
                canDelete={currentUserId === comment.author_id}
                onDeleted={handleDeleted}
                onReply={handleReply}
              />

              {replies.length > 0 && (
                <ul className="mt-3 flex flex-col gap-3 pl-11">
                  {replies.map((reply) => (
                    <li key={reply.id}>
                      <CommentRow
                        comment={reply}
                        isReply
                        canDelete={currentUserId === reply.author_id}
                        onDeleted={handleDeleted}
                        onReply={handleReply}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {replyTo?.parentId === comment.id && (
                <div className="mt-3 pl-11">
                  <CommentComposer
                    postId={postId}
                    parentId={comment.id}
                    replyingTo={replyTo.name}
                    onAdded={handleAdded}
                    onCancel={() => setReplyTo(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <CommentComposer postId={postId} onAdded={handleAdded} />
    </div>
  )
}

function CommentRow({
  comment,
  isReply = false,
  canDelete,
  onDeleted,
  onReply,
}: {
  comment: PostComment
  isReply?: boolean
  /** True only for the viewer's own comment — see deleteComment for the rest. */
  canDelete: boolean
  onDeleted: (comment: PostComment) => void
  onReply: (comment: PostComment) => void
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const name = comment.author_username ?? '創作者'

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteComment(comment.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onDeleted(comment)
    })
  }

  return (
    <div className={cn('group flex gap-3', pending && 'opacity-50')}>
      <Link href={`/studio/profile/${comment.author_id}`} className="shrink-0">
        <span
          className={cn(
            'relative block overflow-hidden rounded-full bg-studio-hover',
            isReply ? 'h-7 w-7' : 'h-8 w-8',
          )}
        >
          <Image
            src={comment.author_avatar_url || '/avatar-2.png'}
            alt={name}
            fill
            className="object-cover"
            sizes={isReply ? '28px' : '32px'}
          />
        </span>
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <Link
            href={`/studio/profile/${comment.author_id}`}
            className="truncate text-sm font-semibold text-studio-ink transition-colors hover:text-studio-gold"
          >
            {name}
          </Link>
          <span className="shrink-0 text-xs text-studio-subtle">
            {timeAgo(comment.created_at)}
          </span>
        </div>

        {/* break-words so an unbroken 300-character string cannot widen the card. */}
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-studio-ink">
          {comment.body}
        </p>

        <button
          type="button"
          onClick={() => onReply(comment)}
          className="amber-gloss mt-1 flex items-center gap-1 text-xs font-medium text-studio-subtle hover:text-studio-gold"
        >
          <CornerDownRight className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          回覆
        </button>

        {error && (
          <p role="alert" className="mt-1 text-xs text-red-500">
            {error}
          </p>
        )}
      </div>

      {canDelete && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={pending}
          aria-label="刪除我的留言"
          // Hidden until hover on pointer devices, always visible on touch —
          // where there is no hover to reveal it.
          className="amber-gloss flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover hover:text-red-500 focus-visible:opacity-100 disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function CommentComposer({
  postId,
  parentId,
  replyingTo,
  onAdded,
  onCancel,
}: {
  postId: string
  /** Set when this box is a reply, in which case it renders inside a thread. */
  parentId?: string
  replyingTo?: string
  onAdded: (comment: PostComment) => void
  onCancel?: () => void
}) {
  const [body, setBody] = useState('')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const trimmed = body.trim()
  const isReply = Boolean(parentId)

  function submit() {
    if (!trimmed || pending) return

    setError(null)
    startTransition(async () => {
      const result = await addComment(postId, trimmed, parentId ?? null)
      if (!result.ok) {
        setError(result.error)
        return
      }
      // Cleared only on success, so a failed send does not lose what was typed.
      setBody('')
      onAdded(result.comment)
    })
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl/⌘+Enter sends; plain Enter stays a newline, since a comment here is
    // as likely to be a paragraph as a one-liner.
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      submit()
    }
    if (e.key === 'Escape' && onCancel) onCancel()
  }

  const fieldId = `comment-${postId}${parentId ? `-${parentId}` : ''}`

  return (
    <div className={cn(!isReply && 'border-t border-studio-line/60 pt-3')}>
      {isReply && replyingTo && (
        <div className="mb-1.5 flex items-center gap-1.5 text-xs text-studio-muted">
          <CornerDownRight className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">
            回覆 <span className="font-semibold text-studio-ink">{replyingTo}</span>
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="取消回覆"
              className="amber-gloss ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full hover:bg-studio-hover hover:text-studio-ink"
            >
              <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={fieldId} className="sr-only">
            {isReply ? '回覆內容' : '留言內容'}
          </label>
          <textarea
            id={fieldId}
            rows={2}
            value={body}
            maxLength={MAX_COMMENT_LENGTH}
            // Opening a reply box is an explicit action, so taking the caret is
            // what the reader just asked for. The top-level box never steals it.
            autoFocus={isReply}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isReply ? '寫下你的回覆…' : '寫下你的留言…（⌘/Ctrl + Enter 送出）'
            }
            className="w-full resize-none rounded-lg border border-studio-line bg-studio-surface px-3 py-2 text-sm leading-relaxed text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
          />

          {body.length >= COUNTER_VISIBLE_FROM && (
            <p className="mt-1 text-right text-xs text-studio-subtle">
              {body.length} / {MAX_COMMENT_LENGTH}
            </p>
          )}

          {error && (
            <p role="alert" className="mt-1 text-sm text-red-500">
              {error}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={!trimmed || pending}
          aria-label={isReply ? '送出回覆' : '送出留言'}
          className={cn(
            'amber-gloss mt-0.5 flex shrink-0 items-center justify-center rounded-full bg-studio-gold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:bg-studio-line disabled:text-studio-subtle disabled:shadow-none',
            isReply ? 'h-9 w-9' : 'h-10 w-10',
          )}
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  )
}
