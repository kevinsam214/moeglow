'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Search, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { updateCreatorCommission } from '@/app/studio/admin/actions'
import {
  bpsToPercentText,
  percentTextToBps,
  type CreatorCommissionRow,
} from '@/lib/commission'

export function CreatorCommissionTable({
  rows,
  globalBps,
  initialSearch,
  loadError,
}: {
  rows: CreatorCommissionRow[]
  globalBps: number
  initialSearch: string
  loadError: string | null
}) {
  return (
    <section className="rounded-2xl bg-studio-surface p-6 shadow-soft sm:p-8">
      <h2 className="font-serif text-lg font-bold text-studio-ink">創作者個別抽成</h2>
      <p className="mt-1 text-sm text-studio-muted">
        留空代表沿用全域設定（目前 {bpsToPercentText(globalBps)}%）。設定專屬比例後，該創作者
        不再受全域調整影響。
      </p>

      <CreatorSearch initialSearch={initialSearch} />

      {loadError ? (
        <p role="alert" className="mt-6 text-sm leading-relaxed text-red-500">
          讀取創作者清單失敗：{loadError}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-6 text-sm text-studio-muted">
          {initialSearch ? `找不到符合「${initialSearch}」的創作者。` : '目前沒有任何帳號。'}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col divide-y divide-studio-line border-t border-studio-line">
          {rows.map((row) => (
            <CreatorCommissionRowEditor key={row.id} row={row} globalBps={globalBps} />
          ))}
        </ul>
      )}

      {/* 0016 caps the listing at 100 rows. Said out loud rather than letting a
          truncated list read as "these are all of them". */}
      {rows.length === 100 ? (
        <p className="mt-4 text-xs text-studio-subtle">
          僅顯示前 100 筆，請用搜尋縮小範圍。
        </p>
      ) : null}
    </section>
  )
}

/**
 * Search lives in the URL rather than in local state, so the query is matched
 * server-side (0016) and stays correct beyond the 100-row limit — filtering the
 * loaded rows here would silently only search the first page.
 */
function CreatorSearch({ initialSearch }: { initialSearch: string }) {
  const router = useRouter()
  const [value, setValue] = useState(initialSearch)

  useEffect(() => {
    // Skip while the box still holds what the server rendered, otherwise this
    // fires a redundant navigation on mount.
    if (value === initialSearch) return

    const timer = setTimeout(() => {
      const query = value.trim()
      router.replace(query ? `/studio/admin?q=${encodeURIComponent(query)}` : '/studio/admin')
    }, 300)

    return () => clearTimeout(timer)
  }, [value, initialSearch, router])

  return (
    <div className="group relative mt-5">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="搜尋顯示名稱或電子郵件"
        aria-label="搜尋創作者"
        className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-3 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
      />
    </div>
  )
}

function CreatorCommissionRowEditor({
  row,
  globalBps,
}: {
  row: CreatorCommissionRow
  globalBps: number
}) {
  const router = useRouter()
  // Empty string is the meaningful「no override」state, matching NULL in 0016.
  const [percent, setPercent] = useState(
    row.custom_commission_bps === null ? '' : bpsToPercentText(row.custom_commission_bps),
  )
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  const hasOverride = row.custom_commission_bps !== null
  const name = row.username ?? '未命名帳號'

  async function submit(bps: number | null) {
    setMessage(null)
    setLoading(true)
    try {
      console.log('[admin] → 設定創作者抽成', { id: row.id, name, bps })
      const result = await updateCreatorCommission(row.id, bps)

      if (!result.ok) {
        console.error('[admin] ✖ 設定失敗:', result.error)
        setMessage({ type: 'error', text: result.error })
        return
      }

      console.log('[admin] ✔ 設定成功', { id: row.id, effectiveBps: result.effectiveBps })
      router.refresh()
      setMessage({
        type: 'success',
        text:
          bps === null
            ? `已改回全域設定，實際生效 ${bpsToPercentText(result.effectiveBps)}%。`
            : `已設為專屬 ${bpsToPercentText(result.effectiveBps)}%。`,
      })
    } catch (err) {
      // A Server Action can also fail in transit, which never reaches the
      // action's own error handling.
      console.error('[admin] ✖ 設定時發生未預期的錯誤:', err)
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '設定時發生未預期的錯誤。',
      })
    } finally {
      setLoading(false)
    }
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const bps = percentTextToBps(percent)
    if (bps === null) {
      setMessage({
        type: 'error',
        text: '請輸入 0 到 100 之間的數字，或按「改回全域」清除專屬比例。',
      })
      return
    }
    void submit(bps)
  }

  return (
    <li className="py-4">
      <form onSubmit={handleSave} className="flex flex-wrap items-center gap-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
          <Image
            src={row.avatar_url || '/avatar-2.png'}
            alt=""
            fill
            className="object-cover"
            sizes="40px"
          />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-studio-ink">{name}</p>
          <p className="truncate text-xs text-studio-subtle">
            {row.post_count} 篇貼文 · 月費 NT${row.membership_price} · 目前生效{' '}
            <span className={cn('font-medium', hasOverride ? 'text-studio-gold' : 'text-studio-muted')}>
              {bpsToPercentText(row.effective_bps)}%
              {hasOverride ? '（專屬）' : '（全域）'}
            </span>
          </p>
        </div>

        <div className="group relative w-28 shrink-0">
          <input
            type="number"
            min={0}
            max={100}
            step={0.5}
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            placeholder={bpsToPercentText(globalBps)}
            aria-label={`${name} 的專屬抽成比例`}
            className="w-full rounded-lg border border-studio-line bg-studio-bg py-2 pl-3 pr-7 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-studio-muted">
            %
          </span>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="amber-gloss shrink-0 rounded-full bg-studio-gold px-4 py-2 text-xs font-semibold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? '儲存中…' : '儲存'}
        </button>

        {/* Only offered when there is something to clear, so the button never
            fires a write that would change nothing. */}
        {hasOverride ? (
          <button
            type="button"
            onClick={() => {
              setPercent('')
              void submit(null)
            }}
            disabled={loading}
            className="amber-gloss flex shrink-0 items-center gap-1.5 rounded-full border border-studio-line px-3 py-2 text-xs font-medium text-studio-gray transition-colors hover:bg-studio-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            改回全域
          </button>
        ) : null}
      </form>

      {message ? (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'mt-2 pl-13 text-xs leading-relaxed',
            message.type === 'error' ? 'text-red-500' : 'text-studio-gold',
          )}
        >
          {message.text}
        </p>
      ) : null}
    </li>
  )
}
