import { notFound, redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { formatTaipeiDateTime } from '@/lib/utils'
import { DEFAULT_COMMISSION_BPS, loadCreatorCommissions } from '@/lib/commission'
import { CommissionRateForm } from '@/components/studio/commission-rate-form'
import { CreatorCommissionTable } from '@/components/studio/creator-commission-table'

export default async function AdminPage({
  searchParams,
}: {
  // A promise in Next 16 — see the page.md API reference. Reading it opts this
  // route into dynamic rendering, which it already was.
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Defense in depth: the layout already guards /studio, but re-check here —
  // same convention as the explore page.
  if (!user) {
    redirect('/login')
  }

  // users.is_admin has no SELECT grant (0014), so this SECURITY DEFINER helper
  // is the only way to read the flag. RLS on platform_settings enforces the
  // same check on the write itself; this one only decides what to render.
  const { data: isAdmin } = await supabase.rpc('is_admin')

  // notFound() rather than redirect(): a 404 does not confirm to a non-admin
  // that there is an admin area at this path at all.
  if (!isAdmin) {
    notFound()
  }

  const { data: settings, error: settingsError } = await supabase
    .from('platform_settings')
    .select('commission_bps, updated_at')
    .eq('id', true)
    .maybeSingle()

  // `q` can arrive repeated (?q=a&q=b), in which case it is an array — take the
  // first so the value handed to the search is always a plain string.
  const rawQuery = (await searchParams).q
  const search = (Array.isArray(rawQuery) ? rawQuery[0] : rawQuery) ?? ''

  // Fetched even when platform_settings is unreadable: the per-creator overrides
  // are still meaningful, they just have nothing to fall back to on screen.
  const { rows, error: rowsError } = await loadCreatorCommissions(supabase, search)

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center gap-2 px-5 sm:px-8">
          <ShieldCheck
            className="h-5 w-5 text-studio-gold"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="font-serif text-lg font-bold text-studio-ink">管理員專區</h1>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {settings ? (
          // The timestamp is formatted here, not in the form: doing it inside a
          // Client Component means Node and the browser each format with their
          // own timezone, and the two renders disagree (hydration mismatch).
          // Handing over a finished string leaves nothing for the client to
          // recompute.
          <CommissionRateForm
            initialBps={settings.commission_bps}
            updatedAtLabel={
              settings.updated_at ? formatTaipeiDateTime(settings.updated_at) : null
            }
          />
        ) : (
          // The table or its seed row is missing, which means 0015 has not been
          // run yet. Said plainly rather than rendering a form that cannot save.
          <div className="rounded-2xl bg-studio-surface p-8 shadow-soft">
            <p className="font-serif text-lg font-bold text-studio-ink">尚未套用資料庫變更</p>
            <p className="mt-2 text-sm leading-relaxed text-studio-muted">
              讀不到 <code className="text-studio-ink">public.platform_settings</code>{' '}
              的設定列，請先在 Supabase Dashboard → SQL Editor 執行{' '}
              <code className="text-studio-ink">supabase/migrations/0015_platform_settings.sql</code>
              。
            </p>
            {settingsError ? (
              <p className="mt-3 text-xs leading-relaxed text-red-500">
                {settingsError.message}
                {settingsError.code ? `（代碼 ${settingsError.code}）` : ''}
              </p>
            ) : null}
          </div>
        )}

        {/* Falls back to the 0015 default for display only when the global row
            is unreadable — the real resolution happens in Postgres (0016), so a
            wrong label here can never become a wrong payout. */}
        <CreatorCommissionTable
          rows={rows}
          globalBps={settings?.commission_bps ?? DEFAULT_COMMISSION_BPS}
          initialSearch={search}
          loadError={rowsError}
        />
      </main>
    </>
  )
}
