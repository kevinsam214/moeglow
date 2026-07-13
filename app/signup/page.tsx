'use client'

import type React from 'react'
import { useState } from 'react'
import Link from 'next/link'
import { Sparkles, Mail, Lock, User, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  )

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    // Stop the browser's native GET submit so credentials never land in the
    // URL. The inputs are controlled and have no `name`, so even a native
    // submit could not serialize them into the query string.
    e.preventDefault()
    setMessage(null)
    setLoading(true)

    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { username: username.trim() },
        emailRedirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
      },
    })

    setLoading(false)

    if (error) {
      setMessage({ type: 'error', text: error.message })
      return
    }

    // When email confirmation is enabled, no session is returned yet.
    if (data.user && data.session === null) {
      setMessage({
        type: 'success',
        text: '註冊成功！我們已寄出確認信，請至信箱點擊連結以啟用帳號。',
      })
    } else {
      setMessage({ type: 'success', text: '註冊成功，歡迎成為騎士！' })
    }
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
            成為<span className="text-primary text-glow-cyan">騎士</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-tech-gray">
            建立你的應援基地，開始供養本命神作。
          </p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border bg-card/60 p-8 shadow-[0_0_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {/* Username */}
            <div className="flex flex-col gap-2">
              <label htmlFor="username" className="text-sm font-medium text-foreground">
                使用者名稱
              </label>
              <div className="group relative">
                <User
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tech-gray transition-colors group-focus-within:text-primary"
                  aria-hidden="true"
                />
                <input
                  id="username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="knight_001"
                  className="w-full rounded-lg border border-input bg-secondary/50 py-3 pl-10 pr-3 text-sm text-foreground placeholder:text-tech-gray/60 transition-all focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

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
              <label htmlFor="password" className="text-sm font-medium text-foreground">
                密碼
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

            {/* Status message */}
            {message && (
              <p
                role={message.type === 'error' ? 'alert' : 'status'}
                className={`text-sm leading-relaxed ${
                  message.type === 'error' ? 'text-red-400' : 'text-primary text-glow-cyan'
                }`}
              >
                {message.text}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="glow-purple-blue mt-1 self-center rounded-lg bg-gradient-to-r from-accent to-primary px-12 py-3 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? '註冊中…' : '註冊成為騎士'}
            </button>
          </form>
        </div>

        {/* Footer */}
        <p className="mt-6 text-center text-sm text-tech-gray">
          已有帳號？{' '}
          <Link
            href="/login"
            className="font-medium text-primary transition-colors hover:text-glow-cyan"
          >
            立即登入
          </Link>
        </p>
      </div>
    </main>
  )
}
