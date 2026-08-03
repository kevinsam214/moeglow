import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Crown, Compass } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { loadMyMemberships, isActiveMembership } from '@/lib/creators'
import { FollowingCreatorRow } from '@/components/studio/following-creator-row'

export default async function FollowingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Defense in depth: the layout already guards /studio, but re-check here.
  if (!user) {
    redirect('/login')
  }

  const memberships = await loadMyMemberships(supabase)
  const active = memberships.filter(isActiveMembership)
  const past = memberships.filter((m) => !isActiveMembership(m))
  const monthlyTotal = active.reduce((sum, m) => sum + m.membership_price, 0)

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center px-5 sm:px-8">
          <h1 className="font-serif text-lg font-bold text-studio-ink">我的供養</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        {active.length > 0 ? (
          <>
            {/* Summary */}
            <section className="card-float relative overflow-hidden rounded-2xl bg-studio-surface p-6 shadow-soft">
              <div
                className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-studio-gold/12 blur-3xl"
                aria-hidden="true"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-studio-gold/15 text-studio-gold">
                    <Crown className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-serif text-lg font-bold text-studio-ink">
                      你正在供養 {active.length} 位創作者
                    </p>
                    <p className="mt-0.5 text-sm text-studio-muted">
                      感謝你讓他們能繼續創作。
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs text-studio-muted">每月合計</p>
                  <p className="font-serif text-2xl font-bold text-studio-gold">
                    NT${monthlyTotal}
                  </p>
                </div>
              </div>
            </section>

            <div className="mt-6 flex flex-col gap-4">
              {active.map((membership) => (
                <FollowingCreatorRow key={membership.id} membership={membership} active />
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-2xl bg-studio-surface p-10 text-center shadow-soft">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-studio-gold/15 text-studio-gold">
              <Crown className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="mt-4 font-serif text-lg font-bold text-studio-ink">
              你還沒有供養任何創作者
            </p>
            <p className="mt-2 text-sm leading-relaxed text-studio-muted">
              成為榮譽騎士，解鎖限定作品，也讓創作者能專心創作。
            </p>
            <Link
              href="/studio/explore"
              className="amber-gloss mt-6 inline-flex items-center gap-2 rounded-full bg-studio-gold px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
            >
              <Compass className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              探索創作者
            </Link>
          </div>
        )}

        {/* Cancelled memberships are kept rather than deleted, so they are
            offered back here as one-tap re-subscribes. */}
        {past.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 font-serif text-base font-bold text-studio-ink">
              曾經供養過
            </h2>
            <div className="flex flex-col gap-4">
              {past.map((membership) => (
                <FollowingCreatorRow
                  key={membership.id}
                  membership={membership}
                  active={false}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  )
}
