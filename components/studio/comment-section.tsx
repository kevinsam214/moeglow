'use client'

import type React from 'react'
import { useEffect, useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Loader2, Send, Trash2 } from 'lucide-react'
import { cn, timeAgo } from '@/lib/utils'
import { addComment, deleteComment, fetchComments } from '@/app/studio/actions'
import type { PostComment } from '@/lib/posts'

const MAX_COMMENT_LENGTH = 2000

/** Show the counter only once it is close enough to matter. */
const COUNTER_VISIBLE_FROM = 1800

/**
 * The expanded 留言區 under one post: the thread, then a box to add to it.
 *
 * Mounted only once the reader opens it, which is what makes the fetch-on-mount
 * below the whole loading strategy — the feed itself carries no comment bodies.
 */
export function CommentSection({
  postId,
  postAuthorId,
  currentUserId,
  onCountChange,
}: {
  postId: string
  postAuthorId: string
  currentUserId?: string
  /** Reports net additions/removals so the collapsed toggle stays truthful. */
  onCountChange: (delta: number) => void
}) {
  const [comments, setComments] = useState<PostComment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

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

  function handleAdded(comment: PostComment) {
    setComments((prev) => [...(prev ?? []), comment])
    onCountChange(1)
  }

  function handleDeleted(commentId: string) {
    setComments((prev) => (prev ?? []).filter((c) => c.id !== commentId))
    onCountChange(-1)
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

      {comments !== null && comments.length > 0 && (
        <ul className="mb-1 flex max-h-96 flex-col gap-4 overflow-y-auto pb-3">
          {comments.map((comment) => (
            <CommentRowItem
              key={comment.id}
              comment={comment}
              canDelete={
                currentUserId === comment.author_id || currentUserId === postAuthorId
              }
              onDeleted={handleDeleted}
            />
          ))}
        </ul>
      )}

      <CommentComposer postId={postId} onAdded={handleAdded} />
    </div>
  )
}

function CommentRowItem({
  comment,
  canDelete,
  onDeleted,
}: {
  comment: PostComment
  canDelete: boolean
  onDeleted: (commentId: string) => void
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
      onDeleted(comment.id)
    })
  }

  return (
    <li className={cn('group flex gap-3', pending && 'opacity-50')}>
      <Link href={`/studio/profile/${comment.author_id}`} className="shrink-0">
        <span className="relative block h-8 w-8 overflow-hidden rounded-full bg-studio-hover">
          <Image
            src={comment.author_avatar_url || '/avatar-2.png'}
            alt={name}
            fill
            className="object-cover"
            sizes="32px"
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
          aria-label={`刪除 ${name} 的留言`}
          // Hidden until hover on pointer devices, always visible on touch —
          // where there is no hover to reveal it.
          className="amber-gloss flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover hover:text-red-500 focus-visible:opacity-100 disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function CommentComposer({
  postId,
  onAdded,
}: {
  postId: string
  onAdded: (comment: PostComment) => void
}) {
  const [body, setBody] = useState('')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const trimmed = body.trim()

  function submit() {
    if (!trimmed || pending) return

    setError(null)
    startTransition(async () => {
      const result = await addComment(postId, trimmed)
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
  }

  return (
    <div className="flex items-start gap-2 border-t border-studio-line/60 pt-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={`comment-${postId}`} className="sr-only">
          留言內容
        </label>
        <textarea
          id={`comment-${postId}`}
          rows={2}
          value={body}
          maxLength={MAX_COMMENT_LENGTH}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="寫下你的留言…（⌘/Ctrl + Enter 送出）"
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
        aria-label="送出留言"
        className="amber-gloss mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-studio-gold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:bg-studio-line disabled:text-studio-subtle disabled:shadow-none"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
