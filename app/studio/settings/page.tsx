import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { StudioSidebar } from '@/components/studio/studio-sidebar'
import { AccountSettings } from '@/components/studio/account-settings'

export default async function SettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('username, email')
    .eq('id', user.id)
    .single()

  const displayName = profile?.username ?? user.email?.split('@')[0] ?? ''
  const email = profile?.email ?? user.email ?? ''
  const country = (user.user_metadata?.country as string | undefined) ?? ''
  const avatarUrl = (user.user_metadata?.avatar_url as string | undefined) ?? null

  const sidebarUser = { name: displayName || '騎士', email }

  return (
    <div className="min-h-screen bg-studio-bg font-sans text-studio-ink">
      <div className="mx-auto flex max-w-[1400px]">
        {/* Sidebar */}
        <div className="sticky top-0 hidden h-screen w-[280px] shrink-0 border-r border-studio-line lg:block">
          <StudioSidebar user={sidebarUser} />
        </div>

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Frosted top bar */}
          <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
            <div className="flex h-16 items-center px-5 sm:px-8">
              <h1 className="font-serif text-lg font-bold text-studio-ink">帳號設定</h1>
            </div>
          </header>

          <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
            <AccountSettings
              initial={{ id: user.id, displayName, email, country, avatarUrl }}
            />
          </main>
        </div>
      </div>
    </div>
  )
}
