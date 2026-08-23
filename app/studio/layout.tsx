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

  // `email` is deliberately not selected: 0006 revokes that column so profile
  // rows can be readable by other users. The auth session already has it.
  let { data: profile } = await supabase
    .from('users')
    .select('username, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  // Self-heal: accounts created before the signup trigger existed have no
  // profile row. Create it once here (RLS insert policy allows own row only).
  if (!profile) {
    const fallbackName =
      (user.user_metadata?.username as string | undefined) ??
      user.email?.split('@')[0] ??
      null
    const { data: created } = await supabase
      .from('users')
      .insert({ id: user.id, email: user.email ?? '', username: fallbackName })
      .select('username, avatar_url')
      .maybeSingle()
    profile = created ?? { username: fallbackName, avatar_url: null }
  }

  const sidebarUser = {
    name: profile?.username ?? user.email?.split('@')[0] ?? '騎士',
    email: user.email ?? '',
    avatarUrl: profile?.avatar_url ?? null,
  }

  // Decides only whether the 管理員專區 link is rendered. Hiding the link is not
  // the access control — /studio/admin re-checks this and 404s, and RLS (0015)
  // gates the write itself. Via the SECURITY DEFINER helper because 0014 grants
  // no SELECT on users.is_admin.
  const { data: isAdmin } = await supabase.rpc('is_admin')

  return (
    <div className="min-h-screen bg-studio-bg font-sans text-studio-ink">
      <div className="mx-auto flex max-w-[1400px]">
        <div className="sticky top-0 hidden h-screen w-[280px] shrink-0 border-r border-studio-line lg:block">
          <StudioSidebar user={sidebarUser} isAdmin={Boolean(isAdmin)} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  )
}
