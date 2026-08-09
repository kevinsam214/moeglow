'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Link2, Loader2, Mail, ShieldCheck, Unlink, X } from 'lucide-react'
import type { Provider, UserIdentity } from '@supabase/supabase-js'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Toast } from '@/components/studio/toast'

/**
 * The third-party providers this dialog offers.
 *
 * `available` is a claim about the Supabase project, not about the code:
 * linkIdentity works for any provider, but only after that provider has a
 * client id and secret configured in Authentication → Providers. Listing one as
 * available before that is configured buys a button that always errors, so the
 * rest are shown as 尚未開放 until someone turns them on — flip the flag and
 * configure the dashboard, in that order.
 */
const PROVIDERS: { id: Provider; label: string; blurb: string; available: boolean }[] = [
  { id: 'google', label: 'Google', blurb: '用 Google 帳號登入。', available: true },
  { id: 'apple', label: 'Apple', blurb: '用 Apple ID 登入。', available: false },
  { id: 'discord', label: 'Discord', blurb: '用 Discord 帳號登入。', available: false },
]

/** Where the provider sends the browser back to. /auth/confirm exchanges the code. */
const LINK_REDIRECT = '/auth/confirm?next=/studio/settings&error_next=/studio/settings'

export function ManageIdentitiesButton() {
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="amber-gloss flex items-center gap-2 rounded-full border border-studio-line px-4 py-2 text-sm font-medium text-studio-gray hover:border-studio-gold/50 hover:bg-studio-hover hover:text-studio-gold"
      >
        <Link2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        管理綁定
      </button>

      {open && (
        <ManageIdentitiesModal
          onClose={() => setOpen(false)}
          onToast={(text, tone) => setToast({ text, tone })}
        />
      )}

      {toast && (
        <Toast text={toast.text} tone={toast.tone} onDismiss={() => setToast(null)} />
      )}
    </>
  )
}

function ManageIdentitiesModal({
  onClose,
  onToast,
}: {
  onClose: () => void
  onToast: (text: string, tone: 'success' | 'error') => void
}) {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [identities, setIdentities] = useState<UserIdentity[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  /** Provider currently being linked or unlinked, so only its row spins. */
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const { data, error: fetchError } = await supabase.auth.getUserIdentities()
    if (fetchError) {
      setLoadError('無法讀取綁定狀態，請稍後再試。')
      return null
    }
    const list = data?.identities ?? []
    setIdentities(list)
    return list
  }, [supabase])

  useEffect(() => {
    let active = true
    supabase.auth.getUserIdentities().then(({ data, error: fetchError }) => {
      if (!active) return
      if (fetchError) {
        console.error('[identities] load failed:', fetchError.message)
        setLoadError('無法讀取綁定狀態，請稍後再試。')
        return
      }
      setIdentities(data?.identities ?? [])
    })
    return () => {
      active = false
    }
  }, [supabase])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, busy])

  async function handleLink(provider: Provider) {
    setError(null)
    setBusy(provider)

    const { error: linkError } = await supabase.auth.linkIdentity({
      provider,
      options: { redirectTo: `${window.location.origin}${LINK_REDIRECT}` },
    })

    if (linkError) {
      setBusy(null)
      // Worth translating: this one means a project setting is off, not that
      // the user did anything wrong, and the raw message does not say where to
      // go and fix it.
      setError(
        /manual linking/i.test(linkError.message)
          ? '這個 Supabase 專案尚未開啟手動綁定（Authentication → Settings → Allow manual linking）。'
          : linkError.message,
      )
      return
    }

    // On success the browser is already navigating to the provider; leave the
    // spinner on rather than flashing the row back to idle mid-redirect.
  }

  async function handleUnlink(identity: UserIdentity, label: string) {
    setError(null)
    setBusy(identity.provider)

    const { error: unlinkError } = await supabase.auth.unlinkIdentity(identity)
    if (unlinkError) {
      setBusy(null)
      setError(unlinkError.message)
      onToast(`解除綁定 ${label} 失敗。`, 'error')
      return
    }

    await refresh()
    setBusy(null)
    onToast(`已解除綁定 ${label}。`, 'success')
    // The panel behind this dialog lists 登入方式 from the server session.
    router.refresh()
  }

  const emailIdentity = identities?.find((i) => i.provider === 'email')
  // Supabase refuses to remove the last identity, and it is right to: an
  // account with none has no way back in. Reflect that in the UI instead of
  // letting the reader discover it as an error.
  const isLastIdentity = (identities?.length ?? 0) <= 1

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-studio-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-identities-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-studio-surface shadow-soft sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-studio-line px-6 py-4">
          <h2 id="manage-identities-title" className="font-serif text-lg font-bold text-studio-ink">
            第三方登入
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label="關閉"
            className="amber-gloss flex h-8 w-8 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="text-sm leading-relaxed text-studio-muted">
            綁定後可用該服務一鍵登入。至少要保留一種登入方式。
          </p>

          {loadError && (
            <p role="alert" className="mt-4 text-sm text-red-500">
              {loadError}
            </p>
          )}

          {identities === null && !loadError && (
            <p className="mt-4 flex items-center gap-2 text-sm text-studio-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              讀取綁定狀態中…
            </p>
          )}

          {identities !== null && (
            <ul className="mt-4 divide-y divide-studio-line/70 border-y border-studio-line/70">
              {/* The email credential is shown for context but not managed here:
                  this dialog is for third-party providers, and removing the
                  password login is not something to offer behind a row button. */}
              {emailIdentity && (
                <li className="flex items-center gap-3 py-4">
                  <ProviderMark>
                    <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </ProviderMark>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-studio-ink">電子郵件與密碼</p>
                    <p className="mt-0.5 text-xs text-studio-muted">
                      主要登入方式，無法在此解除。
                    </p>
                  </div>
                  <BoundBadge />
                </li>
              )}

              {PROVIDERS.map((provider) => {
                const identity = identities.find((i) => i.provider === provider.id)
                const isBusy = busy === provider.id

                return (
                  <li key={provider.id} className="flex items-center gap-3 py-4">
                    <ProviderMark>
                      <span className="text-xs font-bold">{provider.label.charAt(0)}</span>
                    </ProviderMark>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-studio-ink">{provider.label}</p>
                      <p className="mt-0.5 break-all text-xs text-studio-muted">
                        {identity
                          ? (identity.identity_data?.email as string | undefined) ?? '已連結'
                          : provider.available
                            ? provider.blurb
                            : '尚未開放'}
                      </p>
                    </div>

                    {identity ? (
                      <button
                        type="button"
                        onClick={() => handleUnlink(identity, provider.label)}
                        disabled={isBusy || isLastIdentity}
                        title={
                          isLastIdentity ? '這是你唯一的登入方式，無法解除。' : undefined
                        }
                        className="amber-gloss flex shrink-0 items-center gap-1.5 rounded-full border border-studio-line px-3 py-1.5 text-xs font-medium text-studio-gray hover:border-red-200 hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-studio-line disabled:hover:bg-transparent disabled:hover:text-studio-gray"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Unlink className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        )}
                        解除綁定
                      </button>
                    ) : provider.available ? (
                      <button
                        type="button"
                        onClick={() => handleLink(provider.id)}
                        disabled={isBusy}
                        className="amber-gloss flex shrink-0 items-center gap-1.5 rounded-full bg-studio-gold px-3.5 py-1.5 text-xs font-semibold text-white shadow-soft transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        )}
                        綁定
                      </button>
                    ) : (
                      <span className="shrink-0 rounded-full bg-studio-hover px-2.5 py-1 text-xs font-medium text-studio-muted">
                        尚未開放
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm leading-relaxed text-red-500">
              {error}
            </p>
          )}

          <p className="mt-4 text-xs leading-relaxed text-studio-subtle">
            綁定時會離開本頁前往該服務授權，完成後自動返回設定頁。
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ProviderMark({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-studio-hover text-studio-gray">
      {children}
    </span>
  )
}

function BoundBadge() {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600">
      <ShieldCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
      已綁定
    </span>
  )
}
