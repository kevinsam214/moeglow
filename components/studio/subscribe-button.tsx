'use client'

import { useEffect, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Crown, Check, Loader2 } from 'lucide-react'
import { unsubscribeFromCreator } from '@/app/studio/actions'
import { UpgradeModal } from '@/components/studio/upgrade-modal'
import type { CreatorSummary } from '@/lib/posts'

/**
 * Subscribe / unsubscribe control on a creator's profile.
 *
 * Subscribing goes through the upgrade modal so the fan sees the price and
 * benefits before committing; unsubscribing gets its own confirmation so a
 * paid relationship is never ended by a single stray click.
 */
export function SubscribeButton({
  creator,
  initialSubscribed,
}: {
  creator: CreatorSummary
  initialSubscribed: boolean
}) {
  const router = useRouter()
  const [subscribed, setSubscribed] = useState(initialSubscribed)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // The modal owns the subscribe call; reflect its result once it closes.
  function handleUpgradeClose() {
    setUpgradeOpen(false)
    router.refresh()
  }

  function handleCancel() {
    setError(null)
    startTransition(async () => {
      const result = await unsubscribeFromCreator(creator.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSubscribed(false)
      setConfirmOpen(false)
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
          onClick={() => setConfirmOpen(true)}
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
          onClick={() => setUpgradeOpen(true)}
          className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
        >
          <Crown className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          成為榮譽騎士
        </button>
      )}

      {subscribed && (
        <p className="text-xs text-studio-subtle">
          每月 NT${creator.price} 供養中
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {upgradeOpen && (
        <UpgradeModal
          creator={creator}
          onClose={handleUpgradeClose}
          onSubscribed={() => setSubscribed(true)}
        />
      )}

      {confirmOpen && (
        <CancelConfirm
          creator={creator}
          pending={pending}
          onDismiss={() => setConfirmOpen(false)}
          onConfirm={handleCancel}
        />
      )}
    </div>
  )
}

function CancelConfirm({
  creator,
  pending,
  onDismiss,
  onConfirm,
}: {
  creator: CreatorSummary
  pending: boolean
  onDismiss: () => void
  onConfirm: () => void
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !pending) onDismiss()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onDismiss, pending])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-studio-ink/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="取消訂閱確認"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onDismiss()
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-studio-surface p-6 text-left shadow-soft">
        <h2 className="font-serif text-lg font-bold text-studio-ink">
          取消對 {creator.name} 的供養？
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-studio-muted">
          取消後將立刻失去這位創作者的榮譽騎士限定內容存取權，之後隨時可以重新訂閱。
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onDismiss}
            disabled={pending}
            className="amber-gloss rounded-full px-4 py-2.5 text-sm font-medium text-studio-gray hover:bg-studio-hover disabled:opacity-50"
          >
            繼續供養
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="flex items-center gap-2 rounded-full bg-red-500 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {pending ? '處理中…' : '確認取消'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
