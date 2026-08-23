'use client'

import type React from 'react'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Percent } from 'lucide-react'
import { cn } from '@/lib/utils'
import { updateCommissionBps } from '@/app/studio/admin/actions'
import { bpsToPercentText, percentTextToBps, splitAmount } from '@/lib/commission'

/** The gross amount the live preview splits, so the rate reads as real money. */
const PREVIEW_GROSS = 100

export function CommissionRateForm({
  initialBps,
  updatedAtLabel,
}: {
  initialBps: number
  /**
   * Already formatted by the page. Deliberately a finished string rather than
   * an ISO timestamp: formatting a date in here would run once in Node and once
   * in the browser, each with its own timezone, and the mismatch breaks
   * hydration. Everything this component renders must be a pure function of its
   * props and state — no Date, no Date.now(), no Math.random().
   */
  updatedAtLabel: string | null
}) {
  const router = useRouter()
  // Held as a string so the field can be cleared while typing, matching the
  // 榮譽騎士月費 field in account-settings; parsed on save.
  const [percent, setPercent] = useState(bpsToPercentText(initialBps))
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  // Previewed from whatever is typed right now, falling back to the saved rate
  // while the field is mid-edit or invalid.
  const previewBps = percentTextToBps(percent) ?? initialBps
  const preview = splitAmount(PREVIEW_GROSS, previewBps)

  async function handleSubmit(e?: React.FormEvent<HTMLFormElement>) {
    e?.preventDefault()
    setMessage(null)

    const bps = percentTextToBps(percent)
    if (bps === null) {
      setMessage({ type: 'error', text: '抽成比例必須是 0 到 100 之間的數字。' })
      return
    }

    setLoading(true)
    try {
      console.log('[admin] → 更新平台抽成', { 輸入: percent, bps })
      const result = await updateCommissionBps(bps)

      if (!result.ok) {
        console.error('[admin] ✖ 更新失敗:', result.error)
        setMessage({ type: 'error', text: result.error })
        return
      }

      console.log('[admin] ✔ 更新成功', { bps, percent: bpsToPercentText(bps) })
      // The action revalidates /studio/admin; this pulls the new server render
      // (including the 最後更新 line) into the current view.
      router.refresh()
      setMessage({ type: 'success', text: `已將平台抽成設為 ${bpsToPercentText(bps)}%。` })
    } catch (err) {
      // A Server Action can also fail in transit, which never reaches the
      // action's own error handling.
      console.error('[admin] ✖ 更新時發生未預期的錯誤:', err)
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '更新時發生未預期的錯誤。',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl bg-studio-surface p-6 shadow-soft sm:p-8">
      <h2 className="font-serif text-lg font-bold text-studio-ink">平台抽成比例</h2>
      <p className="mt-1 text-sm text-studio-muted">
        套用於全站所有創作者的供養金額。這是全域設定，不分創作者。
      </p>

      <div className="mt-6 flex flex-col gap-2">
        <label htmlFor="commissionRate" className="text-sm font-medium text-studio-ink">
          抽成比例
        </label>
        <div className="group relative">
          <Percent
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="commissionRate"
            type="number"
            min={0}
            max={100}
            step={0.5}
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-10 text-sm text-studio-ink outline-none transition-colors focus:border-studio-gold/60"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-studio-muted">
            %
          </span>
        </div>
        <p className="text-xs leading-relaxed text-studio-muted">
          可輸入小數，例如 12.5。儲存時會換算為基點（12.5% = 1250 bps）。
        </p>
      </div>

      {/* Live split, so the rate reads as money rather than an abstract number. */}
      <div className="mt-6 rounded-xl bg-studio-hover p-4">
        <p className="text-xs font-medium text-studio-ink">試算</p>
        <p className="mt-2 text-sm leading-relaxed text-studio-muted">
          粉絲供養 <span className="font-semibold text-studio-ink">NT${PREVIEW_GROSS}</span> 時，
          平台收取 <span className="font-semibold text-studio-gold">NT${preview.platform}</span>，
          創作者實得 <span className="font-semibold text-studio-ink">NT${preview.creator}</span>。
        </p>
      </div>

      <div className="mt-8 flex items-center justify-between gap-4 border-t border-studio-line pt-6">
        {message ? (
          <p
            role={message.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'text-sm leading-relaxed',
              message.type === 'error' ? 'text-red-500' : 'text-studio-gold',
            )}
          >
            {message.text}
          </p>
        ) : updatedAtLabel ? (
          <p className="text-xs text-studio-subtle">最後更新：{updatedAtLabel}</p>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={loading}
          className="amber-gloss shrink-0 rounded-full bg-studio-gold px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? '儲存中…' : '儲存抽成比例'}
        </button>
      </div>
    </form>
  )
}
