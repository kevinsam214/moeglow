import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { StudioSidebar } from '@/components/studio/studio-sidebar'

/**
 * Shared shell for all /studio/* routes: the warm background, centered max
 * width, and the persistent sidebar. Pages render only their own top bar and
 * content into {children}. Auth is guarded here for every studio route.
 */
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('username, email, avatar_url')
    .eq('id', user.id)
    .single()

  const sidebarUser = {
    name: profile?.username ?? user.email?.split('@')[0] ?? '騎士',
    email: profile?.email ?? user.email ?? '',
    avatarUrl: profile?.avatar_url ?? null,
  }

  return (
    <div className="min-h-screen bg-studio-bg font-sans text-studio-ink">
      <div className="mx-auto flex max-w-[1400px]">
        <div className="sticky top-0 hidden h-screen w-[280px] shrink-0 border-r border-studio-line lg:block">
          <StudioSidebar user={sidebarUser} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  )
}
