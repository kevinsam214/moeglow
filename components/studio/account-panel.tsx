import type React from 'react'
import {
  AlertTriangle,
  CreditCard,
  Mail,
  PauseCircle,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ChangePasswordButton } from '@/components/studio/change-password-button'
import { ManageIdentitiesButton } from '@/components/studio/manage-identities-button'

/**
 * The 帳戶 tab: email and sign-in, billing, payouts, and the danger zone.
 *
 * Mostly still a frame. 修改密碼 is live; everything that would move money or
 * close an account is rendered disabled and labelled 即將推出, because the
 * systems behind those do not exist yet — there is no payment provider (see
 * subscribeToCreator, which grants access with no charge) and no payout rail.
 *
 * What IS real is shown as real: the bound email and the sign-in methods come
 * from the auth session rather than being mocked, so this page never tells the
 * reader something untrue about their own account.
 */
export function AccountPanel({
  email,
  emailVerified,
  loginProviders,
}: {
  email: string
  emailVerified: boolean
  /** Provider ids from the auth session, e.g. ['email'] or ['email','google']. */
  loginProviders: string[]
}) {
  return (
    <div className="flex flex-col gap-6">
      <EmailAndSignInCard
        email={email}
        emailVerified={emailVerified}
        loginProviders={loginProviders}
      />
      <BillingCard />
      <PayoutCard />
      <DangerZoneCard />
    </div>
  )
}

/* ------------------------------------------------------------------ 1. 登入 -- */

/** Provider ids as Supabase reports them, in the wording a reader expects. */
const PROVIDER_LABELS: Record<string, string> = {
  email: '電子郵件與密碼',
  google: 'Google',
  apple: 'Apple',
  facebook: 'Facebook',
  discord: 'Discord',
  github: 'GitHub',
  twitter: 'X（Twitter）',
  line: 'LINE',
}

function EmailAndSignInCard({
  email,
  emailVerified,
  loginProviders,
}: {
  email: string
  emailVerified: boolean
  loginProviders: string[]
}) {
  // An email/password account has an existing password to verify; a
  // third-party-only account is setting one for the first time.
  const hasPassword = loginProviders.includes('email')

  return (
    <SettingsCard
      icon={<Mail className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      title="電子郵件與登入方式"
      description="管理你用來登入 MoeGlow 的帳號憑證。"
    >
      <SettingsRow
        label="目前綁定的電子郵件"
        value={email || '未設定'}
        badge={
          email ? (
            <Badge tone={emailVerified ? 'success' : 'warning'}>
              {emailVerified ? '已驗證' : '尚未驗證'}
            </Badge>
          ) : null
        }
        description="要更換信箱，請到「基本資料」分頁修改；新信箱需點擊確認信後才會生效。"
      />

      <SettingsRow
        label="登入方式"
        value={
          loginProviders.length > 0
            ? loginProviders.map((p) => PROVIDER_LABELS[p] ?? p).join('、')
            : '—'
        }
        description="目前這個帳號可用的登入管道。"
      />

      <SettingsRow
        label="密碼"
        description={
          hasPassword
            ? '定期更換密碼可降低帳號被盜用的風險。'
            : '你目前使用第三方服務登入，尚未設定密碼。'
        }
        action={
          <ChangePasswordButton email={email} requiresCurrentPassword={hasPassword} />
        }
      />

      <SettingsRow
        label="第三方登入"
        description="綁定後可用該服務一鍵登入，也能解除已綁定的服務。"
        action={<ManageIdentitiesButton />}
      />
    </SettingsCard>
  )
}

/* ------------------------------------------------------------------ 2. 付費 -- */

function BillingCard() {
  return (
    <SettingsCard
      icon={<CreditCard className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      title="訂閱與付費資訊"
      description="你正在供養的創作者、扣款金額與付款方式。"
      badge={<Badge tone="muted">即將推出</Badge>}
    >
      {/* Empty state rather than fabricated rows: memberships exist today, but
          they are granted without a charge, so there is no amount or next
          billing date to show until a payment provider is wired in. */}
      <div className="py-6 text-center">
        <p className="text-sm font-medium text-studio-ink">尚無訂閱扣款紀錄</p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-studio-muted">
          串接金流後，這裡會列出你供養中的每一位創作者、每月扣款金額與下次扣款日期。
        </p>
      </div>

      <SettingsRow
        label="付款方式"
        description="綁定或更換扣款用的信用卡。"
        action={
          <PlaceholderAction icon={<CreditCard className="h-4 w-4" />}>綁定信用卡</PlaceholderAction>
        }
      />

      <SettingsRow
        label="消費紀錄"
        description="查詢歷史扣款明細與收據。"
        action={<PlaceholderAction icon={<Receipt className="h-4 w-4" />}>查看紀錄</PlaceholderAction>}
      />
    </SettingsCard>
  )
}

/* ------------------------------------------------------------------ 3. 收款 -- */

function PayoutCard() {
  return (
    <SettingsCard
      icon={<Wallet className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
      title="創作者收款設定"
      description="設定粉絲供養你的金額要匯入哪裡。"
      badge={<Badge tone="muted">即將推出</Badge>}
    >
      <SettingsRow
        label="收款帳戶"
        description="綁定銀行帳戶或金流服務，作為供養收入的入帳目的地。"
        action={<PlaceholderAction icon={<Wallet className="h-4 w-4" />}>綁定帳戶</PlaceholderAction>}
      />

      <SettingsRow
        label="撥款週期與門檻"
        description="設定多久結算一次、以及最低撥款金額。"
        action={<PlaceholderAction>設定</PlaceholderAction>}
      />
    </SettingsCard>
  )
}

/* -------------------------------------------------------------- 4. 危險區域 -- */

function DangerZoneCard() {
  return (
    <section className="rounded-2xl border border-red-200 bg-studio-surface p-6 shadow-soft sm:p-8">
      <header className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-500">
          <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-studio-ink">危險區域</h2>
            <Badge tone="muted">即將推出</Badge>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-studio-muted">
            這些操作會影響整個帳號，部分無法復原。
          </p>
        </div>
      </header>

      <div className="mt-6 divide-y divide-red-100 border-t border-red-100">
        <SettingsRow
          label="暫停使用帳號"
          description="暫時隱藏你的個人頁與所有貼文，隨時可以恢復。供養中的訂閱不會自動取消。"
          action={
            <PlaceholderAction tone="danger" icon={<PauseCircle className="h-4 w-4" />}>
              暫停帳號
            </PlaceholderAction>
          }
        />

        <SettingsRow
          label="刪除帳號"
          description="永久刪除帳號、貼文與媒體檔案。此動作無法復原。"
          action={
            <PlaceholderAction tone="danger" icon={<Trash2 className="h-4 w-4" />}>
              刪除帳號
            </PlaceholderAction>
          }
        />
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 共用元件 -- */

function SettingsCard({
  icon,
  title,
  description,
  badge,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  badge?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-studio-surface p-6 shadow-soft sm:p-8">
      <header className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-studio-gold/12 text-studio-gold">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-studio-ink">{title}</h2>
            {badge}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-studio-muted">{description}</p>
        </div>
      </header>

      <div className="mt-6 divide-y divide-studio-line/70 border-t border-studio-line/70">
        {children}
      </div>
    </section>
  )
}

function SettingsRow({
  label,
  value,
  description,
  badge,
  action,
}: {
  label: string
  value?: string
  description?: string
  badge?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-studio-ink">{label}</p>
          {badge}
        </div>
        {value && (
          // break-all so a long address wraps instead of widening the card.
          <p className="mt-0.5 break-all text-sm text-studio-gray">{value}</p>
        )}
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-studio-muted">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

function Badge({
  tone = 'muted',
  children,
}: {
  tone?: 'muted' | 'success' | 'warning'
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        tone === 'success' && 'bg-emerald-500/10 text-emerald-600',
        tone === 'warning' && 'bg-amber-500/10 text-amber-600',
        tone === 'muted' && 'bg-studio-hover text-studio-muted',
      )}
    >
      {children}
    </span>
  )
}

/**
 * A control that shows what will live here without pretending to work.
 *
 * Disabled rather than absent: the shape of the page is the point of this
 * pass, and a disabled button with a title communicates "not yet" far better
 * than a live button that fails, or an empty space that reads as an oversight.
 */
function PlaceholderAction({
  children,
  icon,
  tone = 'default',
}: {
  children: React.ReactNode
  icon?: React.ReactNode
  tone?: 'default' | 'danger'
}) {
  return (
    <button
      type="button"
      disabled
      title="即將推出"
      className={cn(
        'flex cursor-not-allowed items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium opacity-60',
        tone === 'danger'
          ? 'border-red-200 text-red-500'
          : 'border-studio-line text-studio-gray',
      )}
    >
      {icon}
      {children}
    </button>
  )
}
