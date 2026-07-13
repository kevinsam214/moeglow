'use client'

import type React from 'react'
import { useState } from 'react'
import Link from 'next/link'
import { Sparkles, Mail, Lock, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    // Stop the browser's native GET submit. Without this the form navigates to
    // /login?email=...&password=..., leaking credentials into the URL. As a
    // second line of defense the inputs are controlled and have no `name`, so
    // even a native submit could not serialize the values into the query string.
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      setLoading(false)
      setError(error.message)
      return
    }

    // Full navigation (not router.push) guarantees the server — the proxy and
    // the /studio server component — receives the freshly written auth cookie
    // on the first attempt. This fixes the "must click twice / refresh" bug,
    // which was client-side navigation racing the cookie write.
    window.location.assign('/studio')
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
            登入<span className="text-primary text-glow-cyan">基地</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-tech-gray">
            回到你的應援基地，繼續供養本命神作。
          </p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border bg-card/60 p-8 shadow-[0_0_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {/* Email */}
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className="text-sm font-medium text-foreground">
                電子郵件
              </label>
              <div className="group relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tech-gray transition-colors group-focus-within:text-primary"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="knight@moeglow.gg"
                  className="w-full rounded-lg border border-input bg-secondary/50 py-3 pl-10 pr-3 text-sm text-foreground placeholder:text-tech-gray/60 transition-all focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            {/* Password */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-foreground">
                  密碼
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-tech-gray transition-colors hover:text-primary hover:text-glow-cyan"
                >
                  忘記密碼？
                </Link>
              </div>
              <div className="group relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tech-gray transition-colors group-focus-within:text-primary"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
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

            {/* Remember me */}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-tech-gray">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input bg-secondary/50 accent-primary"
              />
              保持登入狀態
            </label>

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
              className="glow-purple-blue mt-1 rounded-lg bg-gradient-to-r from-accent to-primary py-3 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? '登入中…' : '登入'}
            </button>
          </form>
        </div>

        {/* Footer */}
        <p className="mt-6 text-center text-sm text-tech-gray">
          還不是騎士？{' '}
          <Link
            href="/signup"
            className="font-medium text-primary transition-colors hover:text-glow-cyan"
          >
            成為騎士
          </Link>
        </p>
      </div>
    </main>
  )
}
