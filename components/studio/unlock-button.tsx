'use client'

import { useState } from 'react'
import { Crown } from 'lucide-react'
import { UpgradeModal } from '@/components/studio/upgrade-modal'
import type { CreatorSummary } from '@/lib/posts'

/**
 * The unlock CTA on a locked post. A thin client island so PostCard itself can
 * stay a server component — it opens the upgrade modal in place rather than
 * navigating to the creator's profile, keeping the fan in the feed.
 */
export function UnlockButton({ creator }: { creator: CreatorSummary }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
      >
        <Crown className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        成為榮譽騎士解鎖
      </button>

      {open && <UpgradeModal creator={creator} onClose={() => setOpen(false)} />}
    </>
  )
}
