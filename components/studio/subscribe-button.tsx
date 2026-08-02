'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Crown, Check, Loader2 } from 'lucide-react'
import { subscribeToCreator, unsubscribeFromCreator } from '@/app/studio/actions'

/**
 * Subscribe/unsubscribe control for one creator.
 *
 * `subscribed` is seeded from the server and then kept in step locally, but
 * the source of truth is the membership row — router.refresh() re-runs the
 * page so the feed's locked posts unlock in the same interaction.
 */
export function SubscribeButton({
  creatorId,
  initialSubscribed,
}: {
  creatorId: string
  initialSubscribed: boolean
}) {
  const router = useRouter()
  const [subscribed, setSubscribed] = useState(initialSubscribed)
  const [hovering, setHovering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, next: boolean) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSubscribed(next)
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-2">
      {subscribed ? (
        <button
          type="button"
          disabled={pending}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onClick={() => run(() => unsubscribeFromCreator(creatorId), false)}
          className="amber-gloss flex items-center gap-2 rounded-full border border-studio-gold/40 px-5 py-2.5 text-sm font-semibold text-studio-gold transition-all hover:border-red-300 hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
          {hovering && !pending ? '取消訂閱' : '已是榮譽騎士'}
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => subscribeToCreator(creatorId), true)}
          className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Crown className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
          成為榮譽騎士
        </button>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
