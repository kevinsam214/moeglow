'use client'

import { useState } from 'react'
import { X, Smartphone } from 'lucide-react'

export function PromoCard() {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  return (
    <div className="fixed bottom-5 right-5 z-40 hidden w-[320px] sm:block">
      <div className="card-float relative overflow-hidden rounded-2xl bg-studio-surface p-5 shadow-soft">
        {/* Ambient gold wash */}
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-studio-gold/10 blur-2xl"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="amber-gloss absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover"
          aria-label="關閉推廣"
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>

        <div className="relative flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-studio-gold/12 text-studio-gold">
            <Smartphone className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0 pr-4">
            <p className="font-serif text-sm font-bold text-studio-ink">下載 MoeGlow App</p>
            <p className="mt-1 text-xs leading-relaxed text-studio-muted">
              隨時收到本命創作者的秘密草稿推播，不錯過任何一次更新。
            </p>
          </div>
        </div>

        <button
          type="button"
          className="amber-gloss mt-4 w-full rounded-full bg-studio-gold px-4 py-2.5 text-xs font-semibold text-white transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
        >
          前往下載
        </button>
      </div>
    </div>
  )
}
