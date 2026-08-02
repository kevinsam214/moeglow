import Image from 'next/image'
import Link from 'next/link'
import { Lock, Crown, ImageIcon } from 'lucide-react'
import { SubscribeButton } from '@/components/studio/subscribe-button'
import { creatorSummaryFromRow, type CreatorRow } from '@/lib/creators'

export function ExploreCreatorCard({ creator }: { creator: CreatorRow }) {
  const name = creator.username ?? '創作者'
  const summary = creatorSummaryFromRow(creator)

  return (
    <article className="card-float flex flex-col overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
      {/* Banner */}
      <div className="h-20 w-full shrink-0 bg-gradient-to-br from-studio-gold/30 via-studio-hover to-studio-bg" />

      <div className="flex flex-1 flex-col px-5 pb-5">
        <Link
          href={`/studio/profile/${creator.id}`}
          className="group -mt-10 flex items-end gap-3"
        >
          <span className="amber-avatar-ring relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-studio-hover">
            <Image
              src={creator.avatar_url || '/avatar-2.png'}
              alt={name}
              fill
              className="object-cover"
              sizes="80px"
            />
          </span>
        </Link>

        <Link href={`/studio/profile/${creator.id}`} className="group mt-3 min-w-0">
          <h2 className="truncate font-serif text-lg font-bold text-studio-ink transition-colors group-hover:text-studio-gold">
            {name}
          </h2>
        </Link>

        <p className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-studio-muted">
          {creator.bio?.trim() || '這位創作者還沒有填寫簡介。'}
        </p>

        {/* Stats */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-studio-subtle">
          <span className="flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {creator.post_count} 則作品
          </span>
          {creator.members_post_count > 0 && (
            <span className="flex items-center gap-1.5 text-studio-gold">
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {creator.members_post_count} 則限定
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <Crown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {creator.knight_count} 位騎士
          </span>
        </div>

        {/* Price + subscribe. mt-auto keeps the CTA aligned across a row of
            cards whose bios differ in length. */}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <p className="text-xs text-studio-muted">
            <span className="font-serif text-xl font-bold text-studio-gold">
              NT${creator.membership_price}
            </span>
            ／月
          </p>
          <SubscribeButton creator={summary} initialSubscribed={creator.subscribed} />
        </div>
      </div>
    </article>
  )
}
