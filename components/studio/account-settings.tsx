'use client'

import type React from 'react'
import { useRef, useState } from 'react'
import Image from 'next/image'
import { User, Mail, Globe, Camera } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

type ProfileInitial = {
  id: string
  displayName: string
  email: string
  country: string
  avatarUrl: string | null
}

const TABS = [
  { id: 'profile', label: '基本資料' },
  { id: 'account', label: '帳戶' },
  { id: 'privacy', label: '隱私' },
  { id: 'notifications', label: '通知' },
] as const

type TabId = (typeof TABS)[number]['id']

const COUNTRIES = [
  { code: 'TW', name: '台灣' },
  { code: 'HK', name: '香港' },
  { code: 'MO', name: '澳門' },
  { code: 'CN', name: '中國大陸' },
  { code: 'JP', name: '日本' },
  { code: 'KR', name: '南韓' },
  { code: 'SG', name: '新加坡' },
  { code: 'MY', name: '馬來西亞' },
  { code: 'US', name: '美國' },
  { code: 'CA', name: '加拿大' },
  { code: 'GB', name: '英國' },
  { code: 'AU', name: '澳洲' },
  { code: 'OTHER', name: '其他' },
]

export function AccountSettings({ initial }: { initial: ProfileInitial }) {
  const [tab, setTab] = useState<TabId>('profile')

  return (
    <div className="flex flex-col gap-6">
      {/* Tab navigation */}
      <div className="border-b border-studio-line">
        <nav className="-mb-px flex gap-6" aria-label="設定分頁">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={cn(
                'amber-gloss border-b-2 px-1 pb-3 text-sm font-medium',
                tab === t.id
                  ? 'border-studio-gold text-studio-ink'
                  : 'border-transparent text-studio-muted hover:text-studio-ink',
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'profile' ? (
        <ProfileForm initial={initial} />
      ) : (
        <div className="rounded-2xl bg-studio-surface p-8 text-center shadow-soft">
          <p className="font-serif text-lg font-bold text-studio-ink">即將推出</p>
          <p className="mt-2 text-sm text-studio-muted">
            「{TABS.find((t) => t.id === tab)?.label}」設定正在打造中。
          </p>
        </div>
      )}
    </div>
  )
}

function ProfileForm({ initial }: { initial: ProfileInitial }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState(initial.displayName)
  const [email, setEmail] = useState(initial.email)
  const [country, setCountry] = useState(initial.country)
  const [previewUrl, setPreviewUrl] = useState<string | null>(initial.avatarUrl)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  )

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) setPreviewUrl(URL.createObjectURL(file))
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMessage(null)
    setLoading(true)

    const supabase = createClient()

    // 1) Display name lives on the public.users profile row (RLS: own row only).
    const { error: profileError } = await supabase
      .from('users')
      .update({ username: displayName.trim() })
      .eq('id', initial.id)

    if (profileError) {
      setLoading(false)
      setMessage({ type: 'error', text: profileError.message })
      return
    }

    // 2) Country goes into auth user_metadata (no schema change needed); email
    //    change is applied only when it actually changed (triggers a confirm mail).
    const emailChanged = email.trim() !== initial.email
    const { error: authError } = await supabase.auth.updateUser({
      data: { country },
      ...(emailChanged ? { email: email.trim() } : {}),
    })

    setLoading(false)

    if (authError) {
      setMessage({ type: 'error', text: authError.message })
      return
    }

    setMessage({
      type: 'success',
      text: emailChanged
        ? '已儲存。變更電子郵件需至新信箱點擊確認信後才會生效。'
        : '變更已儲存。',
    })
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl bg-studio-surface p-6 shadow-soft sm:p-8">
      <h2 className="font-serif text-lg font-bold text-studio-ink">個人資料</h2>
      <p className="mt-1 text-sm text-studio-muted">這些資訊會顯示在你的應援基地。</p>

      {/* Avatar */}
      <div className="mt-6 flex items-center gap-5">
        <div className="relative">
          <span className="amber-avatar-ring relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-studio-hover">
            {previewUrl ? (
              <Image src={previewUrl} alt="頭像預覽" fill className="object-cover" sizes="80px" />
            ) : (
              <User className="h-8 w-8 text-studio-subtle" strokeWidth={1.5} aria-hidden="true" />
            )}
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="amber-gloss absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-studio-gold text-white shadow-soft transition-all hover:brightness-105"
            aria-label="更換頭像"
          >
            <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            className="hidden"
          />
        </div>
        <div>
          <p className="text-sm font-medium text-studio-ink">大頭貼</p>
          <p className="mt-0.5 text-xs text-studio-muted">
            點擊相機圖示選擇新圖片預覽（儲存至雲端功能即將推出）。
          </p>
        </div>
      </div>

      {/* Display name */}
      <div className="mt-6 flex flex-col gap-2">
        <label htmlFor="displayName" className="text-sm font-medium text-studio-ink">
          顯示名稱
        </label>
        <div className="group relative">
          <User
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="你的顯示名稱"
            className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-3 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
          />
        </div>
      </div>

      {/* Email */}
      <div className="mt-5 flex flex-col gap-2">
        <label htmlFor="email" className="text-sm font-medium text-studio-ink">
          電子郵件
        </label>
        <div className="group relative">
          <Mail
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@moeglow.gg"
            className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-3 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
          />
        </div>
      </div>

      {/* Country / Region */}
      <div className="mt-5 flex flex-col gap-2">
        <label htmlFor="country" className="text-sm font-medium text-studio-ink">
          居住國家 / 地區
        </label>
        <div className="group relative">
          <Globe
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <select
            id="country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full appearance-none rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-10 pr-8 text-sm text-studio-ink outline-none transition-colors focus:border-studio-gold/60"
          >
            <option value="">請選擇…</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          <span
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-studio-subtle"
            aria-hidden="true"
          >
            ▾
          </span>
        </div>
      </div>

      {/* Status + Save */}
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
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={loading}
          className="amber-gloss shrink-0 rounded-full bg-studio-gold px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? '儲存中…' : '儲存變更'}
        </button>
      </div>
    </form>
  )
}
