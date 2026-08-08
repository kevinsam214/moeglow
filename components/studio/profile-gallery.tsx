'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Play,
  Quote,
  X,
} from 'lucide-react'
import { cn, formatCount } from '@/lib/utils'
import { PostCard } from '@/components/studio/post-card'
import type { FeedPost } from '@/lib/posts'

const TABS = [
  { id: 'all', label: '全部貼文' },
  { id: 'image', label: '圖片' },
  { id: 'video', label: '影片' },
  { id: 'liked', label: '已按讚' },
] as const

type TabId = (typeof TABS)[number]['id']

function matchesTab(post: FeedPost, tab: TabId): boolean {
  switch (tab) {
    case 'image':
      return post.has_media && post.media_type === 'image'
    case 'video':
      return post.has_media && post.media_type === 'video'
    // Posts of this creator that the VIEWER has hearted. See the note in
    // ProfileGallery for the other reading of this tab.
    case 'liked':
      return post.liked_by_viewer
    case 'all':
    default:
      return true
  }
}

/**
 * The creator's work, as a thumbnail wall.
 *
 * A grid crops, which the single-column feed deliberately did not — that is the
 * trade the grid layout makes, and it is why the tile keeps one fixed square
 * ratio: mixed portrait artwork and landscape video only read as a wall if
 * every cell agrees on its shape.
 *
 * Tapping a tile opens the post in a lightbox that renders the ordinary
 * PostCard, so caption, 愛心 and 留言區 stay reachable. Without it the grid
 * would be a downgrade dressed as an upgrade: prettier, and with the actual
 * content unreachable.
 *
 * NOTE on 已按讚: this filters the creator's posts down to the ones the VIEWER
 * has hearted, because liked_by_viewer is what the feed already carries. The
 * other reading — "everything this creator has hearted, across the platform",
 * which is what TikTok's ❤️ tab means — needs its own query and a privacy
 * decision about whose likes are public, so it is not what this does.
 */
export function ProfileGallery({
  posts,
  currentUserId,
}: {
  posts: FeedPost[]
  currentUserId?: string
}) {
  const [tab, setTab] = useState<TabId>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const counts = useMemo(
    () =>
      TABS.reduce<Record<TabId, number>>(
        (acc, t) => {
          acc[t.id] = posts.filter((p) => matchesTab(p, t.id)).length
          return acc
        },
        { all: 0, image: 0, video: 0, liked: 0 },
      ),
    [posts],
  )

  const visible = useMemo(() => posts.filter((p) => matchesTab(p, tab)), [posts, tab])

  const openIndex = openId ? visible.findIndex((p) => p.id === openId) : -1

  // The owner can delete from inside the lightbox, which refreshes the server
  // component and drops the post from props. Close rather than hold a ghost.
  useEffect(() => {
    if (openId && !posts.some((p) => p.id === openId)) setOpenId(null)
  }, [openId, posts])

  const step = useCallback(
    (delta: number) => {
      if (openIndex < 0) return
      const next = visible[openIndex + delta]
      if (next) setOpenId(next.id)
    },
    [openIndex, visible],
  )

  return (
    <>
      {/* Tabs */}
      <div className="mt-8 border-b border-studio-line">
        <nav className="-mb-px flex gap-5 overflow-x-auto sm:gap-6" aria-label="作品分類">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={cn(
                'amber-gloss flex shrink-0 items-center gap-1.5 border-b-2 px-1 pb-3 text-sm font-medium',
                tab === t.id
                  ? 'border-studio-gold text-studio-ink'
                  : 'border-transparent text-studio-muted hover:text-studio-ink',
              )}
            >
              {t.label}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs tabular-nums',
                  tab === t.id ? 'bg-studio-gold/12 text-studio-gold' : 'text-studio-subtle',
                )}
              >
                {counts[t.id]}
              </span>
            </button>
          ))}
        </nav>
      </div>

      {visible.length > 0 ? (
        <ul className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
          {visible.map((post) => (
            <li key={post.id}>
              <GalleryTile post={post} onOpen={() => setOpenId(post.id)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 rounded-2xl bg-studio-surface p-10 text-center shadow-soft">
          <p className="text-sm text-studio-muted">
            {tab === 'all'
              ? '這位創作者還沒有發布任何貼文。'
              : `這個分類還沒有內容。`}
          </p>
        </div>
      )}

      {openIndex >= 0 && (
        <Lightbox
          post={visible[openIndex]}
          currentUserId={currentUserId}
          position={`${openIndex + 1} / ${visible.length}`}
          hasPrev={openIndex > 0}
          hasNext={openIndex < visible.length - 1}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}

/**
 * One square cell.
 *
 * Counts sit under a gradient that rises on hover, and are shown outright on
 * touch screens — there is no hover there to reveal them, and a control that
 * only exists on a mouse is not a control.
 */
function GalleryTile({ post, onOpen }: { post: FeedPost; onOpen: () => void }) {
  const locked = !post.unlocked
  const isVideo = post.media_type === 'video'

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        locked
          ? '榮譽騎士限定貼文，開啟查看'
          : `開啟貼文${post.caption ? `：${post.caption.slice(0, 20)}` : ''}`
      }
      className="amber-gloss group relative block aspect-square w-full overflow-hidden rounded-xl bg-studio-hover focus-visible:ring-2 focus-visible:ring-studio-gold focus-visible:ring-offset-2"
    >
      {locked ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-studio-hover via-studio-bg to-studio-gold/20">
          <Lock className="h-6 w-6 text-studio-gold/70" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : post.media_url && post.media_type === 'image' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.media_url}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
      ) : post.media_url && isVideo ? (
        // preload="metadata" is enough for a first frame; autoplaying a wall of
        // videos would cost far more than the poster it would buy.
        <video
          src={post.media_url}
          preload="metadata"
          muted
          playsInline
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
        />
      ) : (
        // Text-only post: the caption IS the thumbnail.
        <div className="flex h-full w-full flex-col justify-center gap-2 bg-gradient-to-br from-studio-gold/12 via-studio-bg to-studio-hover p-4 text-left">
          <Quote className="h-4 w-4 shrink-0 text-studio-gold/70" strokeWidth={2} aria-hidden="true" />
          <p className="line-clamp-4 text-xs leading-relaxed text-studio-gray">
            {post.caption ?? ''}
          </p>
        </div>
      )}

      {/* Corner badges — always legible, never dependent on hover. */}
      <div className="pointer-events-none absolute right-1.5 top-1.5 flex gap-1">
        {locked && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-studio-ink/55 text-white backdrop-blur-sm">
            <Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          </span>
        )}
        {!locked && isVideo && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-studio-ink/55 text-white backdrop-blur-sm">
            <Play className="h-3 w-3 fill-current" strokeWidth={2} aria-hidden="true" />
          </span>
        )}
        {!locked && !isVideo && post.has_media && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-studio-ink/45 text-white opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">
            <ImageIcon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          </span>
        )}
      </div>

      {/* Engagement overlay */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-studio-ink/80 via-studio-ink/35 to-transparent px-2.5 pb-2 pt-8 text-white',
          'transition-all duration-300 ease-out',
          'translate-y-0 opacity-100 sm:translate-y-1.5 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:group-focus-visible:translate-y-0 sm:group-focus-visible:opacity-100',
        )}
      >
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Heart
            className={cn('h-3.5 w-3.5', post.liked_by_viewer && 'fill-current text-rose-400')}
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="tabular-nums">{formatCount(post.like_count)}</span>
        </span>
        <span className="flex items-center gap-1 text-xs font-semibold">
          <MessageCircle className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          <span className="tabular-nums">{formatCount(post.comment_count)}</span>
        </span>
      </div>
    </button>
  )
}

function Lightbox({
  post,
  currentUserId,
  position,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}: {
  post: FeedPost
  currentUserId?: string
  position: string
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  onClose: () => void
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') onPrev()
      if (e.key === 'ArrowRight') onNext()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, onPrev, onNext])

  return createPortal(
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-studio-ink/70 p-4 backdrop-blur-sm sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="貼文內容"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-white/70 tabular-nums">{position}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              aria-label="上一則"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              aria-label="下一則"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* The ordinary feed card, reused verbatim — same media, caption, 愛心
            and 留言區 the single-column feed showed. */}
        <PostCard post={post} currentUserId={currentUserId} />
      </div>
    </div>,
    document.body,
  )
}
