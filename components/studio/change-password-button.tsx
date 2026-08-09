'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Eye, EyeOff, KeyRound, Loader2, Lock, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

/** Matches the rule the /reset-password flow already enforces. */
const MIN_PASSWORD_LENGTH = 6

/**
 * 修改密碼, from inside the 帳戶 settings tab.
 *
 * Two shapes, decided by how the account signs in:
 *
 *   - Email + password → the current password is required and verified before
 *     anything changes. Supabase would happily accept updateUser({password})
 *     on the strength of the session alone, which means a borrowed laptop is
 *     enough to lock someone out of their own account. Asking for the old
 *     password closes that.
 *   - Third-party only → there is no old password to verify, so this becomes
 *     "set a password for the first time".
 *
 * supabase-js has no verify-only call, so verification is a signInWithPassword
 * against the same account. It re-issues a session for the user who is already
 * signed in, which is harmless; the cost is that a wrong guess counts as a
 * failed sign-in for rate-limiting purposes, which is the correct thing for it
 * to count as.
 */
export function ChangePasswordButton({
  email,
  requiresCurrentPassword,
}: {
  email: string
  /** True for email/password accounts — see the note above. */
  requiresCurrentPassword: boolean
}) {
  const [open, setOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="amber-gloss flex items-center gap-2 rounded-full border border-studio-line px-4 py-2 text-sm font-medium text-studio-gray hover:border-studio-gold/50 hover:bg-studio-hover hover:text-studio-gold"
      >
        <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {requiresCurrentPassword ? '修改密碼' : '設定密碼'}
      </button>

      {open && (
        <ChangePasswordModal
          email={email}
          requiresCurrentPassword={requiresCurrentPassword}
          onClose={() => setOpen(false)}
          onSuccess={(text) => {
            setOpen(false)
            setToast(text)
          }}
        />
      )}

      {toast && <Toast text={toast} onDismiss={() => setToast(null)} />}
    </>
  )
}

function ChangePasswordModal({
  email,
  requiresCurrentPassword,
  onClose,
  onSuccess,
}: {
  email: string
  requiresCurrentPassword: boolean
  onClose: () => void
  onSuccess: (text: string) => void
}) {
  const [supabase] = useState(() => createClient())
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [reveal, setReveal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Escape to dismiss, and no scrolling the page behind the dialog.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, loading])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (requiresCurrentPassword && !current) {
      setError('請輸入目前的密碼。')
      return
    }
    if (next.length < MIN_PASSWORD_LENGTH) {
      setError(`密碼至少需 ${MIN_PASSWORD_LENGTH} 個字元。`)
      return
    }
    if (next !== confirm) {
      setError('兩次輸入的密碼不一致。')
      return
    }
    if (requiresCurrentPassword && next === current) {
      setError('新密碼不能與目前的密碼相同。')
      return
    }

    setLoading(true)
    try {
      // 1) Prove the person at the keyboard knows the existing password.
      if (requiresCurrentPassword) {
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email,
          password: current,
        })
        if (verifyError) {
          // Deliberately not surfacing verifyError.message: it distinguishes
          // "wrong password" from other failures in wording we do not control.
          setError('目前的密碼不正確。')
          return
        }
      }

      // 2) Apply the new one.
      const { error: updateError } = await supabase.auth.updateUser({ password: next })
      if (updateError) {
        setError(updateError.message)
        return
      }

      onSuccess('密碼已更新。下次登入請使用新密碼。')
    } catch (err) {
      console.error('[change-password] failed:', err)
      setError(err instanceof Error ? err.message : '更新密碼時發生未預期的錯誤。')
    } finally {
      setLoading(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-studio-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-studio-surface shadow-soft sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-studio-line px-6 py-4">
          <h2 id="change-password-title" className="font-serif text-lg font-bold text-studio-ink">
            {requiresCurrentPassword ? '修改密碼' : '設定密碼'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="關閉"
            className="amber-gloss flex h-8 w-8 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
          <div className="flex flex-col gap-5 px-6 py-5">
            <p className="text-sm leading-relaxed text-studio-muted">
              {requiresCurrentPassword
                ? '為了確認是你本人操作，請先輸入目前的密碼。'
                : '你目前使用第三方服務登入。設定密碼後，也可以用電子郵件與密碼登入。'}
            </p>

            {requiresCurrentPassword && (
              <PasswordField
                id="current-password"
                label="目前的密碼"
                value={current}
                onChange={setCurrent}
                reveal={reveal}
                autoComplete="current-password"
              />
            )}

            <PasswordField
              id="new-password"
              label="新密碼"
              value={next}
              onChange={setNext}
              reveal={reveal}
              autoComplete="new-password"
              hint={`至少 ${MIN_PASSWORD_LENGTH} 個字元。`}
            />

            <PasswordField
              id="confirm-password"
              label="確認新密碼"
              value={confirm}
              onChange={setConfirm}
              reveal={reveal}
              autoComplete="new-password"
            />

            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-studio-gray">
              <input
                type="checkbox"
                checked={reveal}
                onChange={(e) => setReveal(e.target.checked)}
                className="h-4 w-4 rounded border-studio-line accent-studio-gold"
              />
              {reveal ? (
                <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              顯示密碼
            </label>

            {error && (
              <p role="alert" className="text-sm leading-relaxed text-red-500">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-studio-line px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="amber-gloss rounded-full px-4 py-2.5 text-sm font-medium text-studio-gray hover:bg-studio-hover disabled:opacity-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? '更新中…' : '更新密碼'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  reveal,
  autoComplete,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  reveal: boolean
  autoComplete: 'current-password' | 'new-password'
  hint?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-studio-ink">
        {label}
      </label>
      <div className="group relative">
        <Lock
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id={id}
          type={reveal ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder="••••••••"
          className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-3 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
        />
      </div>
      {hint && <p className="text-xs text-studio-muted">{hint}</p>}
    </div>
  )
}

/**
 * Success notice. Auto-dismisses, but stays long enough to read, and is
 * announced to screen readers via role="status".
 *
 * z-[60] so it clears the dialog layer (z-50) if one is ever open behind it.
 */
function Toast({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000)
    return () => clearTimeout(timer)
  }, [onDismiss])

  return createPortal(
    <div
      role="status"
      className={cn(
        'fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full',
        'bg-studio-ink px-5 py-3 text-sm font-medium text-white shadow-[0_12px_32px_-8px_rgba(45,45,45,0.6)]',
      )}
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
      </span>
      {text}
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
