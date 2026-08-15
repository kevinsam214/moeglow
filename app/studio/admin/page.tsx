import Image from 'next/image'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ShieldCheck, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isAdmin, loadCreatorRates } from '@/lib/admin'
import { CommissionRateForm } from '@/components/studio/commission-rate-form'

/**
 * Admin: per-creator commission rates.
 *
 * notFound() rather than redirect() for a non-admin. A redirect to /studio
 * would confirm that /studio/admin is a real route worth probing; a 404 says
 * nothing. The page is not the security boundary either way — the rate cannot
 * be written without admin even if someone renders this markup — but there is
 * no reason to volunteer the map.
 */
export default async function AdminPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  if (!(await isAdmin(supabase))) {
    notFound()
  }

  const creators = await loadCreatorRates(supabase)

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center gap-3 px-5 sm:px-8">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-studio-gold/12 text-studio-gold">
            <ShieldCheck className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <h1 className="font-serif text-lg font-bold text-studio-ink">分潤管理</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <section className="rounded-2xl bg-studio-surface p-6 shadow-soft sm:p-8">
          <h2 className="font-serif text-lg font-bold text-studio-ink">創作者抽成比例</h2>
          <p className="mt-1 text-sm leading-relaxed text-studio-muted">
            調整個別創作者的平台抽成。預設為 10%，變更會套用到之後的扣款；已產生的扣款紀錄保留當時的比例，不會被追溯修改。
          </p>

          {creators.length > 0 ? (
            <ul className="mt-6 divide-y divide-studio-line/70 border-t border-studio-line/70">
              {creators.map((creator) => {
                const name = creator.username ?? '創作者'
                return (
                  <li key={creator.id} className="flex flex-col gap-3 py-5">
                    <div className="flex items-center gap-3">
                      <Link href={`/studio/profile/${creator.id}`} className="shrink-0">
                        <span className="relative block h-10 w-10 overflow-hidden rounded-full bg-studio-hover">
                          <Image
                            src={creator.avatar_url || '/avatar-2.png'}
                            alt={name}
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        </span>
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/studio/profile/${creator.id}`}
                          className="truncate text-sm font-semibold text-studio-ink transition-colors hover:text-studio-gold"
                        >
                          {name}
                        </Link>
                        <p className="mt-0.5 flex items-center gap-3 text-xs text-studio-muted">
                          <span>月費 NT${creator.membership_price}</span>
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                            <span className="tabular-nums">{creator.active_members}</span>
                          </span>
                        </p>
                      </div>
                    </div>

                    <CommissionRateForm
                      creatorId={creator.id}
                      creatorName={name}
                      membershipPrice={creator.membership_price}
                      initialRate={creator.commission_rate}
                    />
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-6 text-sm text-studio-muted">目前沒有任何帳號。</p>
          )}
        </section>

        <p className="mt-6 text-xs leading-relaxed text-studio-subtle">
          管理者身分由 public.admins 決定，只能透過 Supabase SQL Editor（service
          role）授予或撤銷 —— 包含管理者本人在內，沒有任何 App 內的路徑可以新增管理者。
        </p>
      </main>
    </>
  )
}
