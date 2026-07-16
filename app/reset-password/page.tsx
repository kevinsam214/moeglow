'use client'

import type React from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Sparkles, Lock, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const [supabase] = useState(() => createClient())
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid'>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The /auth/confirm route establishes a recovery session before redirecting
  // here. If there's no session (link expired, opened directly, or wrong
  // device for the PKCE flow), there's nothing to update — show a clear path.
  useEffect(() => {
    let active = true
    supabase.auth.getUser().then(({ data }) => {
      if (active) setStatus(data.user ? 'ready' : 'invalid')
    })
    return () => {
      active = false
    }
  }, [supabase])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (password.length < 6) {
      setError('密碼至少需 6 個字元。')
      return
    }
    if (password !== confirm) {
      setError('兩次輸入的密碼不一致。')
      return
    }

    setLoading(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })

    if (updateError) {
      setLoading(false)
      setError(updateError.message)
      return
    }

    // Drop the temporary recovery session so the user logs in fresh with the
    // new password.
    await supabase.auth.signOut()
    setLoading(false)
    setDone(true)
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-16">
      {/* Ambient neon glows */}
      <div
        className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-accent/20 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-primary/20 blur-[120px]"
        aria-hidden="true"
      />

      {/* Grid texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="flex items-center gap-2" aria-label="MoeGlow 首頁">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/50 bg-primary/10 text-primary shadow-[0_0_16px_rgba(0,240,255,0.35)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-mono text-2xl font-bold tracking-tight text-foreground">
              MoeGlow<span className="text-primary text-glow-cyan">.</span>
            </span>
          </Link>
          <p className="mt-4 font-mono text-2xl font-extrabold tracking-tight text-foreground">
            設定<span className="text-primary text-glow-cyan">新密碼</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-tech-gray">
            為你的應援基地設定一組全新的密碼。
          </p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border bg-card/60 p-8 shadow-[0_0_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
          {status === 'checking' && (
            <p className="text-center text-sm text-tech-gray">驗證連結中…</p>
          )}

          {status === 'invalid' && (
            <div className="flex flex-col gap-4 text-center">
              <p className="text-sm leading-relaxed text-red-400" role="alert">
                這個重設連結無效或已過期。請重新申請一次。
              </p>
              <Link
                href="/forgot-password"
                className="glow-purple-blue mx-auto rounded-lg bg-gradient-to-r from-accent to-primary px-8 py-3 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110"
              >
                重新申請連結
              </Link>
            </div>
          )}

          {status === 'ready' && done && (
            <div className="flex flex-col gap-4 text-center">
              <p className="text-sm leading-relaxed text-primary text-glow-cyan" role="status">
                密碼已更新！請使用新密碼重新登入。
              </p>
              <Link
                href="/login"
                className="glow-purple-blue mx-auto rounded-lg bg-gradient-to-r from-accent to-primary px-10 py-3 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110"
              >
                前往登入
              </Link>
            </div>
          )}

          {status === 'ready' && !done && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              {/* New password */}
              <div className="flex flex-col gap-2">
                <label htmlFor="password" className="text-sm font-medium text-foreground">
                  新密碼
                </label>
                <div className="group relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tech-gray transition-colors group-focus-within:text-primary"
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-input bg-secondary/50 py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-tech-gray/60 transition-all focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-tech-gray transition-colors hover:text-foreground"
                    aria-label={showPassword ? '隱藏密碼' : '顯示密碼'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm password */}
              <div className="flex flex-col gap-2">
                <label htmlFor="confirm" className="text-sm font-medium text-foreground">
                  確認新密碼
                </label>
                <div className="group relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tech-gray transition-colors group-focus-within:text-primary"
                    aria-hidden="true"
                  />
                  <input
                    id="confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-input bg-secondary/50 py-3 pl-10 pr-3 text-sm text-foreground placeholder:text-tech-gray/60 transition-all focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              {/* Error message */}
              {error && (
                <p role="alert" className="text-sm leading-relaxed text-red-400">
                  {error}
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="glow-purple-blue mt-1 self-center rounded-lg bg-gradient-to-r from-accent to-primary px-12 py-3 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? '更新中…' : '更新密碼'}
              </button>
            </form>
          )}
        </div>

        {/* Footer */}
        <p className="mt-6 text-center text-sm text-tech-gray">
          想起密碼了？{' '}
          <Link
            href="/login"
            className="font-medium text-primary transition-colors hover:text-glow-cyan"
          >
            返回登入
          </Link>
        </p>
      </div>
    </main>
  )
}
