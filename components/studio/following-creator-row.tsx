import Image from 'next/image'
import Link from 'next/link'
import { Lock, ImageIcon, CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SubscribeButton } from '@/components/studio/subscribe-button'
import { membershipSummary, type MembershipRow } from '@/lib/creators'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function FollowingCreatorRow({
  membership,
  active,
}: {
  membership: MembershipRow
  active: boolean
}) {
  const name = membership.username ?? '創作者'

  return (
    <article
      className={cn(
        'card-float flex flex-col gap-4 rounded-2xl bg-studio-surface p-5 shadow-soft sm:flex-row sm:items-center sm:gap-5',
        !active && 'opacity-75',
      )}
    >
      <Link href={`/studio/profile/${membership.id}`} className="group shrink-0">
        <span
          className={cn(
            'relative block h-16 w-16 overflow-hidden rounded-full bg-studio-hover',
            active && 'amber-avatar-ring',
          )}
        >
          <Image
            src={membership.avatar_url || '/avatar-2.png'}
            alt={name}
            fill
            className="object-cover"
            sizes="64px"
          />
        </span>
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={`/studio/profile/${membership.id}`} className="group min-w-0">
            <h2 className="truncate font-serif text-base font-bold text-studio-ink transition-colors group-hover:text-studio-gold">
              {name}
            </h2>
          </Link>
          {!active && (
            <span className="shrink-0 rounded-full bg-studio-hover px-2.5 py-0.5 text-xs font-medium text-studio-subtle">
              已取消
            </span>
          )}
        </div>

        <p className="mt-1 line-clamp-1 text-sm text-studio-muted">
          {membership.bio?.trim() || '這位創作者還沒有填寫簡介。'}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-studio-subtle">
          <span className="flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {membership.post_count} 則作品
          </span>
          {membership.members_post_count > 0 && (
            <span className={cn('flex items-center gap-1.5', active && 'text-studio-gold')}>
              <Lock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {membership.members_post_count} 則限定
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {active ? '供養自' : '曾供養自'} {formatDate(membership.started_at)}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-2">
        <p className="text-xs text-studio-muted">
          <span className="font-serif text-lg font-bold text-studio-gold">
            NT${membership.membership_price}
          </span>
          ／月
        </p>
        <SubscribeButton creator={membershipSummary(membership)} initialSubscribed={active} />
      </div>
    </article>
  )
}
