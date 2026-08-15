'use client'

import type React from 'react'
import { useState, useTransition } from 'react'
import { Loader2, Percent } from 'lucide-react'
import { setCommissionRate } from '@/app/studio/admin/actions'
import { splitCharge } from '@/lib/billing'
import { Toast } from '@/components/studio/toast'

/** The stored rate is a fraction; this form talks in percent, as a human would. */
function rateToPercentInput(rate: number): string {
  return String(Number((rate * 100).toFixed(2)))
}

export function CommissionRateForm({
  creatorId,
  creatorName,
  membershipPrice,
  initialRate,
}: {
  creatorId: string
  creatorName: string
  membershipPrice: number
  initialRate: number
}) {
  // Held as a string so the field can be cleared while typing, matching how the
  // membership price field in account-settings behaves.
  const [percent, setPercent] = useState(() => rateToPercentInput(initialRate))
  const [savedRate, setSavedRate] = useState(initialRate)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const parsed = Number(percent)
  const valid = percent.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 100
  const previewRate = valid ? parsed / 100 : savedRate
  const split = splitCharge(membershipPrice, previewRate)
  const dirty = valid && Math.abs(previewRate - savedRate) > 1e-9

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (!valid) {
      setError('抽成比例必須介於 0 與 100 之間。')
      return
    }

    startTransition(async () => {
      const result = await setCommissionRate(creatorId, parsed / 100)
      if (!result.ok) {
        setError(result.error)
        return
      }
      // Show what was actually stored, not what was typed — the column keeps
      // four decimal places and the action snaps to them.
      setSavedRate(result.rate)
      setPercent(rateToPercentInput(result.rate))
      setToast(`已將 ${creatorName} 的抽成調整為 ${rateToPercentInput(result.rate)}%。`)
    })
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3">
        <div className="group relative">
          <label htmlFor={`rate-${creatorId}`} className="sr-only">
            {creatorName} 的抽成比例（百分比）
          </label>
          <input
            id={`rate-${creatorId}`}
            type="number"
            min={0}
            max={100}
            step={0.01}
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            className="w-28 rounded-lg border border-studio-line bg-studio-bg py-2 pl-3 pr-8 text-sm text-studio-ink outline-none transition-colors focus:border-studio-gold/60"
          />
          <Percent
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-studio-subtle"
            strokeWidth={2}
            aria-hidden="true"
          />
        </div>

        <button
          type="submit"
          disabled={pending || !dirty}
          className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-4 py-2 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:bg-studio-line disabled:text-studio-subtle disabled:shadow-none"
        >
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {pending ? '儲存中…' : '儲存'}
        </button>

        {/* Preview of one month's charge at the rate currently in the field. */}
        <p className="text-xs text-studio-muted">
          平台抽成 <span className="font-semibold text-studio-ink">NT${split.platformFee}</span>
          {' · '}
          創作者實收{' '}
          <span className="font-semibold text-studio-ink">NT${split.creatorEarnings}</span>
          {dirty && <span className="ml-1 text-studio-gold">（未儲存）</span>}
        </p>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {toast && <Toast text={toast} onDismiss={() => setToast(null)} />}
    </>
  )
}
