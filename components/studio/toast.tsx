'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A transient notice for an action that has already finished.
 *
 * Deliberately not a global toast system with a provider and a queue: the two
 * callers each raise one at a time, and a queue nobody enqueues into is just
 * indirection. Give it its own state where it is used.
 *
 * z-[60] so it clears the dialog layer (z-50) when one is open behind it.
 */
export function Toast({
  text,
  tone = 'success',
  onDismiss,
  duration = 5000,
}: {
  text: string
  tone?: 'success' | 'error'
  onDismiss: () => void
  duration?: number
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, duration)
    return () => clearTimeout(timer)
  }, [onDismiss, duration])

  return createPortal(
    <div
      // Errors are assertive: the reader may already be looking elsewhere.
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'fixed bottom-6 left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3',
        'rounded-full bg-studio-ink px-5 py-3 text-sm font-medium text-white',
        'shadow-[0_12px_32px_-8px_rgba(45,45,45,0.6)]',
      )}
    >
      <span
        className={cn(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
          tone === 'error'
            ? 'bg-red-400/20 text-red-300'
            : 'bg-emerald-400/20 text-emerald-300',
        )}
      >
        {tone === 'error' ? (
          <AlertTriangle className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0">{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="關閉提示"
        className="ml-1 shrink-0 text-white/50 transition-colors hover:text-white"
      >
        <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  )
}
