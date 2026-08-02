import Image from 'next/image'
import Link from 'next/link'
import { Lock, Globe } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DeletePostButton } from '@/components/studio/delete-post-button'
import { LikeButton } from '@/components/studio/like-button'
import { UnlockButton } from '@/components/studio/unlock-button'
import { creatorFromPost, type FeedPost } from '@/lib/posts'

export type { FeedPost }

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

export function PostCard({
  post,
  currentUserId,
}: {
  post: FeedPost
  currentUserId?: string
}) {
  const authorName = post.author_username ?? '創作者'
  const isMembers = post.visibility === 'members'
  const isOwner = currentUserId === post.author_id
  const locked = !post.unlocked

  return (
    <article className="card-float overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
      {/* Author row */}
      <header className="flex items-center gap-3 px-5 pt-5 sm:px-6">
        <Link
          href={`/studio/profile/${post.author_id}`}
          className="group flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-studio-hover">
            <Image
              src={post.author_avatar_url || '/avatar-2.png'}
              alt={authorName}
              fill
              className="object-cover"
              sizes="44px"
            />
          </span>
          <div className="min-w-0">
            <p className="truncate font-serif text-[15px] font-semibold text-studio-ink transition-colors group-hover:text-studio-gold">
              {authorName}
            </p>
            <p className="text-xs text-studio-subtle">{timeAgo(post.created_at)}</p>
          </div>
        </Link>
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
        {isOwner && <DeletePostButton postId={post.id} />}
      </header>

      {locked ? (
        <LockedBody post={post} authorName={authorName} />
      ) : (
        <>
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
        </>
      )}

      {/* Reactions. Present on locked posts too — the count is social proof on
          the teaser, but the heart itself is inert until the fan subscribes. */}
      <footer className="flex items-center border-t border-studio-line/60 px-4 py-2.5 sm:px-5">
        <LikeButton
          postId={post.id}
          initialLiked={post.liked_by_viewer}
          initialCount={post.like_count}
          locked={locked}
        />
      </footer>
    </article>
  )
}

/**
 * The teaser shown to non-subscribers. There is deliberately nothing to
 * un-blur here: public.feed_posts withholds the caption and the media path
 * entirely, so this renders a placeholder rather than hidden real content.
 */
function LockedBody({ post, authorName }: { post: FeedPost; authorName: string }) {
  return (
    <div className="relative mt-4 overflow-hidden">
      {/* Stand-in for the withheld media, shaped like whatever is behind it. */}
      <div
        className={cn(
          'w-full bg-gradient-to-br from-studio-hover via-studio-bg to-studio-gold/10',
          !post.has_media && 'aspect-[16/7]',
          post.has_media && post.media_type === 'video' && 'aspect-video',
          post.has_media && post.media_type !== 'video' && 'aspect-[4/5]',
        )}
      />

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center backdrop-blur-xl">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-studio-gold/15 text-studio-gold">
          <Lock className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </span>

        <div>
          <p className="font-serif text-base font-bold text-studio-ink">
            這是榮譽騎士限定內容
          </p>
          <p className="mt-1 text-sm text-studio-muted">
            訂閱 {authorName}，即可看見完整作品
          </p>
        </div>

        <UnlockButton creator={creatorFromPost(post)} />
      </div>
    </div>
  )
}
