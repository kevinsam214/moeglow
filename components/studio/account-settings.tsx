'use client'

import type React from 'react'
import { useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { User, Mail, Globe, Camera, Crown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { revalidateOwnProfilePaths } from '@/app/studio/actions'
import { AccountPanel } from '@/components/studio/account-panel'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024 // 2 MB — matches the storage bucket limit
const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']

type ProfileInitial = {
  id: string
  displayName: string
  email: string
  country: string
  avatarUrl: string | null
  bio: string
  membershipPrice: number
}

/** Auth-session facts the 帳戶 tab reports, none of which live on the profile row. */
type AccountInitial = {
  email: string
  emailVerified: boolean
  loginProviders: string[]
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

export function AccountSettings({
  initial,
  account,
}: {
  initial: ProfileInitial
  account: AccountInitial
}) {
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

      {tab === 'profile' && <ProfileForm initial={initial} />}

      {tab === 'account' && (
        <AccountPanel
          email={account.email}
          emailVerified={account.emailVerified}
          loginProviders={account.loginProviders}
        />
      )}

      {tab !== 'profile' && tab !== 'account' && (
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

/**
 * Did the request fail in transit, rather than being rejected by the database?
 *
 * supabase-js reports a thrown fetch through the same `error` shape as a real
 * PostgREST rejection, so the two are indistinguishable to the caller unless
 * checked: a transport failure carries no Postgres code, only a JS message like
 * 「TypeError: Failed to fetch」. The distinction matters because retrying a
 * 42501 is pointless, while retrying a dropped connection usually succeeds.
 */
function isNetworkError(error: { code?: string; message: string }): boolean {
  return !error.code && /failed to fetch|networkerror|err_|load failed/i.test(error.message)
}

/**
 * Turn a PostgREST failure on the profile write into something actionable.
 *
 * The raw `message` alone is misleading for the two failures this form actually
 * hits: a username collision reads as「duplicate key value violates unique
 * constraint」, and a missing column GRANT (see 0014) reads as a bare
 * permission error that says nothing about which column or why.
 */
function describeProfileError(error: { code?: string; message: string }): string {
  if (isNetworkError(error)) {
    return '連線在送出時被中斷，資料並未寫入。請再按一次「儲存變更」。'
  }

  switch (error.code) {
    case '23505':
      // public.users.username is UNIQUE (0001).
      return '這個顯示名稱已經有人使用了，請換一個。'
    case '42501':
      // Column-level UPDATE GRANT from 0014 does not cover a column being written.
      return '資料庫拒絕寫入（權限不足）。請確認 0014 的 grant update 欄位清單涵蓋此表單寫入的所有欄位。'
    case '23514':
      // users_membership_price_nonnegative (0008).
      return '月費未通過資料庫檢查，必須是 0 或正整數。'
    default:
      return `${error.message}${error.code ? `（代碼 ${error.code}）` : ''}`
  }
}

function ProfileForm({ initial }: { initial: ProfileInitial }) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState(initial.displayName)
  const [bio, setBio] = useState(initial.bio)
  // Held as a string so the field can be cleared while typing; parsed on save.
  const [membershipPrice, setMembershipPrice] = useState(String(initial.membershipPrice))
  const [email, setEmail] = useState(initial.email)
  const [country, setCountry] = useState(initial.country)
  const [previewUrl, setPreviewUrl] = useState<string | null>(initial.avatarUrl)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  )

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setMessage({ type: 'error', text: '頭像僅支援 PNG、JPEG 或 WebP 格式。' })
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setMessage({ type: 'error', text: '頭像檔案不可超過 2 MB。' })
      return
    }

    setMessage(null)
    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  async function handleSubmit(e?: React.FormEvent<HTMLFormElement>) {
    // May be called from the form's onSubmit (Enter key) or the button onClick.
    e?.preventDefault()
    setMessage(null)

    const price = Number(membershipPrice)
    if (!Number.isInteger(price) || price < 0) {
      setMessage({ type: 'error', text: '榮譽騎士月費必須是 0 或正整數。' })
      return
    }

    setLoading(true)

    try {
      const supabase = createClient()
      let avatarUrl = initial.avatarUrl

      // 1) If a new avatar was picked, upload it to Storage first. Path is namespaced
      //    by user id so the storage RLS policy ("own folder only") allows the write.
      if (selectedFile) {
        const path = `${initial.id}/avatar`
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(path, selectedFile, { upsert: true, contentType: selectedFile.type })

        if (uploadError) {
          console.error('[settings] ✖ 頭像上傳失敗', uploadError)
          setMessage({ type: 'error', text: `頭像上傳失敗：${uploadError.message}` })
          return
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from('avatars').getPublicUrl(path)
        // Cache-bust so the CDN-cached old image is replaced everywhere immediately.
        avatarUrl = `${publicUrl}?v=${Date.now()}`
      }

      // 2) Display name, avatar URL and the 榮譽騎士 price all live on the
      //    public.users profile row (RLS: own row). NOT on public.creators —
      //    that is a read-only view (0009) that reads membership_price back out
      //    of this table, so this row is the single place the price is stored.
      //
      //    Every column here must also appear in 0014's `grant update (...)`
      //    list, or PostgREST rejects the whole statement with 42501.
      const payload = {
        username: displayName.trim(),
        avatar_url: avatarUrl,
        bio: bio.trim() || null,
        membership_price: price,
      }
      console.log('[settings] → 寫入 public.users', { id: initial.id, ...payload })

      //    membership_price is read back rather than just id: it confirms what
      //    the database actually stored, instead of only that a row was hit.
      const runUpdate = () =>
        supabase.from('users').update(payload).eq('id', initial.id).select('id, membership_price')

      //    Retried once on a transport failure. The avatar upload above hits the
      //    same *.supabase.co origin moments earlier, so Chrome may reuse a
      //    pooled HTTP/2 connection the server has already closed — the PATCH
      //    then dies as ERR_CONNECTION_CLOSED without ever reaching PostgREST.
      //    Safe to repeat because the update is idempotent: same payload, same
      //    row, no counters or appends, so a retry cannot double-apply.
      let result = await runUpdate()
      if (result.error && isNetworkError(result.error)) {
        console.warn('[settings] ⚠ 連線中斷，重試寫入一次…', result.error.message)
        await new Promise((resolve) => setTimeout(resolve, 400))
        result = await runUpdate()
      }

      const { data: updated, error: profileError } = result

      if (profileError) {
        // code/details/hint are what actually identify the failure; the old
        // code discarded all three and showed only `message`.
        console.error('[settings] ✖ 寫入 public.users 失敗', {
          code: profileError.code,
          message: profileError.message,
          details: profileError.details,
          hint: profileError.hint,
        })
        setMessage({ type: 'error', text: describeProfileError(profileError) })
        return
      }
      if (!updated || updated.length === 0) {
        // No error but no row: RLS matched nothing, so the row does not exist
        // (an account predating the signup trigger) or the id is not yours.
        console.error('[settings] ✖ 寫入影響 0 列 — RLS 未匹配任何資料列', {
          id: initial.id,
        })
        setMessage({
          type: 'error',
          text: '找不到你的個人資料列，無法儲存（請確認 public.users 是否有你的資料）。',
        })
        return
      }

      console.log('[settings] ✔ 寫入成功，資料庫回傳', updated[0])

      // 3) Country goes into auth user_metadata (no schema change needed); email
      //    change is applied only when it actually changed (triggers a confirm mail).
      const emailChanged = email.trim() !== initial.email
      const { error: authError } = await supabase.auth.updateUser({
        data: { country },
        ...(emailChanged ? { email: email.trim() } : {}),
      })

      if (authError) {
        // The profile row above is already committed at this point — only the
        // country/email half failed, which is why this is a distinct message.
        console.error('[settings] ✖ auth.updateUser 失敗（個人資料列已儲存）', authError)
        setMessage({ type: 'error', text: authError.message })
        return
      }

      setSelectedFile(null)

      // Two steps, because they clear different caches. refresh() only covers
      // the current route (/studio/settings); the 月費 is also read back on
      // /studio/explore (via public.creators) and the profile page, whose
      // cached payloads only this Server Action can expire.
      const revalidated = await revalidateOwnProfilePaths()
      if (!revalidated.ok) {
        console.warn('[settings] ⚠ 快取失效失敗，其他頁面可能仍顯示舊資料', revalidated.error)
      }

      // Re-render server components (layout sidebar + studio header) with new data.
      router.refresh()

      setMessage({
        type: 'success',
        text: emailChanged
          ? '已儲存。變更電子郵件需至新信箱點擊確認信後才會生效。'
          : '變更已儲存。',
      })
    } catch (err) {
      // Surface anything that would otherwise become a silent unhandled rejection.
      console.error('[settings] save failed:', err)
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '儲存時發生未預期的錯誤。',
      })
    } finally {
      setLoading(false)
    }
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
            點擊相機圖示選擇圖片，按「儲存變更」後上傳。PNG／JPEG／WebP，上限 2 MB。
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

      {/* Bio */}
      <div className="mt-5 flex flex-col gap-2">
        <label htmlFor="bio" className="text-sm font-medium text-studio-ink">
          簡介
        </label>
        <textarea
          id="bio"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="向粉絲介紹你自己與你的創作…"
          className="w-full resize-none rounded-lg border border-studio-line bg-studio-bg px-3 py-2.5 text-sm leading-relaxed text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
        />
      </div>

      {/* Membership price */}
      <div className="mt-5 flex flex-col gap-2">
        <label htmlFor="membershipPrice" className="text-sm font-medium text-studio-ink">
          榮譽騎士月費
        </label>
        <div className="group relative">
          <Crown
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle transition-colors group-focus-within:text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 text-sm text-studio-muted">
            NT$
          </span>
          <input
            id="membershipPrice"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={membershipPrice}
            onChange={(e) => setMembershipPrice(e.target.value)}
            className="w-full rounded-lg border border-studio-line bg-studio-bg py-2.5 pl-[4.5rem] pr-14 text-sm text-studio-ink outline-none transition-colors focus:border-studio-gold/60"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-studio-muted">
            ／月
          </span>
        </div>
        <p className="text-xs leading-relaxed text-studio-muted">
          粉絲點擊「成為榮譽騎士」時會看到這個金額，解鎖你所有限定貼文。
        </p>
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
          type="button"
          onClick={() => handleSubmit()}
          disabled={loading}
          className="amber-gloss shrink-0 rounded-full bg-studio-gold px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? '儲存中…' : '儲存變更'}
        </button>
      </div>
    </form>
  )
}
