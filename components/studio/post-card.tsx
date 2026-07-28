import Image from 'next/image'
import { Lock, Globe } from 'lucide-react'

export type StudioPost = {
  id: string
  caption: string | null
  media_url: string | null
  media_type: 'image' | 'video' | null
  visibility: 'public' | 'members'
  created_at: string
  author: { username: string | null; avatar_url: string | null } | null
}

function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return '剛剛'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分鐘前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小時前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} 個月前`
  return `${Math.floor(months / 12)} 年前`
}

export function PostCard({ post }: { post: StudioPost }) {
  const authorName = post.author?.username ?? '創作者'
  const isMembers = post.visibility === 'members'

  return (
    <article className="card-float overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
      {/* Author row */}
      <header className="flex items-center gap-3 px-5 pt-5 sm:px-6">
        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-studio-hover">
          <Image
            src={post.author?.avatar_url || '/avatar-2.png'}
            alt={authorName}
            fill
            className="object-cover"
            sizes="44px"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-[15px] font-semibold text-studio-ink">
            {authorName}
          </p>
          <p className="text-xs text-studio-subtle">{timeAgo(post.created_at)}</p>
        </div>
        <span
          className={
            isMembers
              ? 'flex shrink-0 items-center gap-1 rounded-full bg-studio-gold/12 px-3 py-1 text-xs font-medium text-studio-gold'
              : 'flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600'
          }
        >
          {isMembers ? (
            <>
              <Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              榮譽騎士限定
            </>
          ) : (
            <>
              <Globe className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              公開
            </>
          )}
        </span>
      </header>

      {/* Media */}
      {post.media_url && post.media_type === 'image' && (
        <div className="mt-4 w-full bg-studio-hover">
          {/* Natural aspect ratio, no crop — intrinsic dimensions are unknown
              server-side, so a plain <img> with h-auto shows the full image.
              eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.media_url}
            alt={post.caption ?? '貼文圖片'}
            loading="lazy"
            className="h-auto w-full"
          />
        </div>
      )}
      {post.media_url && post.media_type === 'video' && (
        <div className="mt-4 aspect-video w-full overflow-hidden bg-black">
          <video
            src={post.media_url}
            controls
            preload="metadata"
            className="h-full w-full object-contain"
          />
        </div>
      )}

      {/* Caption */}
      {post.caption && (
        <div className="px-5 py-5 sm:px-6">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-studio-ink">
            {post.caption}
          </p>
        </div>
      )}
    </article>
  )
}
