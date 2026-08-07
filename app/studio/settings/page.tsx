import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AccountSettings } from '@/components/studio/account-settings'

export default async function SettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // `email` comes from the auth session, not this row — 0006 revokes the
  // column so profiles can be readable by other users.
  const { data: profile } = await supabase
    .from('users')
    .select('username, avatar_url, bio, membership_price')
    .eq('id', user.id)
    .single()

  const displayName = profile?.username ?? user.email?.split('@')[0] ?? ''
  const email = user.email ?? ''
  const country = (user.user_metadata?.country as string | undefined) ?? ''
  const avatarUrl = profile?.avatar_url ?? null
  const bio = profile?.bio ?? ''
  const membershipPrice = profile?.membership_price ?? 50

  // Sign-in methods come from the session, not the profile row. app_metadata
  // names the provider the account was created with; identities lists every
  // one currently linked, so the union covers both an email-only account and
  // one that has since linked an OAuth provider.
  const loginProviders = Array.from(
    new Set(
      [
        user.app_metadata?.provider as string | undefined,
        ...(user.identities ?? []).map((identity) => identity.provider),
      ].filter((p): p is string => Boolean(p)),
    ),
  )

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center px-5 sm:px-8">
          <h1 className="font-serif text-lg font-bold text-studio-ink">帳號設定</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <AccountSettings
          initial={{ id: user.id, displayName, email, country, avatarUrl, bio, membershipPrice }}
          account={{
            email,
            emailVerified: Boolean(user.email_confirmed_at),
            loginProviders,
          }}
        />
      </main>
    </>
  )
}
