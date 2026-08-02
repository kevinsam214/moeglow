'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { X, Crown, Check, Loader2, Sparkles, ShieldCheck } from 'lucide-react'
import { subscribeToCreator } from '@/app/studio/actions'
import type { CreatorSummary } from '@/lib/posts'

/** What a 榮譽騎士 gets. Deliberately concrete — this is the sales pitch. */
const BENEFITS = [
  '解鎖這位創作者所有「榮譽騎士限定」貼文與未公開草稿',
  '新作品搶先看，不必等公開釋出',
  '留言區顯示專屬騎士徽章',
  '隨時可取消，不綁約',
]

const STEPS = [
  { title: '確認方案', detail: '看清楚每月金額與解鎖範圍。' },
  { title: '完成訂閱', detail: '確認後立即成立，不需等待審核。' },
  { title: '立即解鎖', detail: '回到動態牆，限定內容當場開啟。' },
]

/**
 * The upgrade prompt shown when a fan taps an unlock / upgrade CTA.
 *
 * Subscription is per creator (Patreon-style), so this is always scoped to one
 * `creator` and never offers a global tier.
 */
export function UpgradeModal({
  creator,
  onClose,
  onSubscribed,
}: {
  creator: CreatorSummary
  onClose: () => void
  /** Fired once the membership exists, so a caller holding its own
      subscribed state can update it — router.refresh() alone would not, since
      client state survives a soft refresh. */
  onSubscribed?: () => void
}) {
  const router = useRouter()
  const [status, setStatus] = useState<'idle' | 'pending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  // Escape to dismiss + body scroll lock, matching the compose modal.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && status !== 'pending') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, status])

  async function handleConfirm() {
    setStatus('pending')
    setError(null)

    const result = await subscribeToCreator(creator.id)
    if (!result.ok) {
      setError(result.error)
      setStatus('idle')
      return
    }

    setStatus('done')
    onSubscribed?.()
    // Re-render the server components so locked posts unlock behind the modal.
    router.refresh()
  }

  function handleFinish() {
    onClose()
    router.refresh()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-studio-ink/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`成為 ${creator.name} 的榮譽騎士`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && status !== 'pending') onClose()
      }}
    >
      <div className="card-float relative my-auto w-full max-w-md overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
        {/* Ambient gold wash */}
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-studio-gold/15 blur-3xl"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          disabled={status === 'pending'}
          className="amber-gloss absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover disabled:opacity-40"
          aria-label="關閉"
        >
          <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>

        {status === 'done' ? (
          <SuccessPanel creator={creator} onFinish={handleFinish} />
        ) : (
          <div className="relative px-6 pb-6 pt-8 sm:px-7">
            {/* Creator identity */}
            <div className="flex flex-col items-center text-center">
              <span className="amber-avatar-ring relative h-20 w-20 overflow-hidden rounded-full bg-studio-hover">
                <Image
                  src={creator.avatarUrl || '/avatar-2.png'}
                  alt={creator.name}
                  fill
                  className="object-cover"
                  sizes="80px"
                />
              </span>
              <h2 className="mt-4 font-serif text-xl font-bold text-studio-ink">
                成為 {creator.name} 的榮譽騎士
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-studio-muted">
                以每月供養支持這位創作者，換取只有騎士看得到的內容。
              </p>
            </div>

            {/* Price */}
            <div className="mt-6 flex items-baseline justify-center gap-1.5 rounded-xl bg-studio-gold/8 py-4">
              <span className="text-sm font-medium text-studio-gold">NT$</span>
              <span className="font-serif text-4xl font-bold text-studio-gold">
                {creator.price}
              </span>
              <span className="text-sm font-medium text-studio-muted">／月</span>
            </div>

            {/* Benefits */}
            <div className="mt-6">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-studio-ink">
                <Sparkles className="h-4 w-4 text-studio-gold" strokeWidth={1.75} aria-hidden="true" />
                騎士福利
              </p>
              <ul className="mt-3 flex flex-col gap-2.5">
                {BENEFITS.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-studio-gold/15 text-studio-gold">
                      <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                    <span className="text-sm leading-relaxed text-studio-muted">{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Flow */}
            <div className="mt-6 border-t border-studio-line pt-5">
              <p className="text-sm font-semibold text-studio-ink">解鎖流程</p>
              <ol className="mt-3 flex flex-col gap-3">
                {STEPS.map((step, i) => (
                  <li key={step.title} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-studio-hover font-serif text-xs font-bold text-studio-gold">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-studio-ink">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-studio-muted">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Honest about the state of billing — this build grants access
                without charging, and hiding that would be worse than saying it. */}
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-studio-hover px-3.5 py-3 text-xs leading-relaxed text-studio-muted">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-studio-gold"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              第一版尚未接上金流，確認後將以體驗模式直接解鎖，暫時不會實際扣款。
            </p>

            {error && (
              <p role="alert" className="mt-4 text-sm leading-relaxed text-red-500">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleConfirm}
              disabled={status === 'pending'}
              className="amber-gloss mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-studio-gold px-5 py-3 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status === 'pending' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Crown className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              )}
              {status === 'pending' ? '處理中…' : '確認成為榮譽騎士'}
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={status === 'pending'}
              className="amber-gloss mt-2 w-full rounded-full px-5 py-2.5 text-sm font-medium text-studio-gray hover:bg-studio-hover disabled:opacity-50"
            >
              再想想
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

function SuccessPanel({
  creator,
  onFinish,
}: {
  creator: CreatorSummary
  onFinish: () => void
}) {
  return (
    <div className="relative flex flex-col items-center px-6 pb-7 pt-10 text-center sm:px-7">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-studio-gold/15 text-studio-gold">
        <Crown className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
      </span>

      <h2 className="mt-5 font-serif text-xl font-bold text-studio-ink">
        你已成為 {creator.name} 的榮譽騎士
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-studio-muted">
        這位創作者的限定內容已全部解鎖。感謝你的供養，這份支持會直接回到創作上。
      </p>

      <button
        type="button"
        onClick={onFinish}
        className="amber-gloss mt-6 w-full rounded-full bg-studio-gold px-5 py-3 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
      >
        開始瀏覽限定內容
      </button>
    </div>
  )
}
