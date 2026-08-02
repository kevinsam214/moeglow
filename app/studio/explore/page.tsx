import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadCreators } from '@/lib/creators'
import { ExploreCreatorCard } from '@/components/studio/explore-creator-card'

export default async function ExplorePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Defense in depth: the layout already guards /studio, but re-check here.
  if (!user) {
    redirect('/login')
  }

  const creators = await loadCreators(supabase, { excludeId: user.id })

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center px-5 sm:px-8">
          <h1 className="font-serif text-lg font-bold text-studio-ink">探索創作者</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="font-serif text-2xl font-bold text-studio-ink">
            尋找你的下一位本命
          </h2>
          <p className="mt-2 text-sm text-studio-muted">
            成為榮譽騎士，解鎖創作者的限定作品與未公開草稿。
          </p>
        </div>

        {creators.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2">
            {creators.map((creator) => (
              <ExploreCreatorCard key={creator.id} creator={creator} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-studio-surface p-10 text-center shadow-soft">
            <p className="font-serif text-lg font-bold text-studio-ink">還沒有其他創作者</p>
            <p className="mt-2 text-sm text-studio-muted">
              等有人發布第一則作品後，就會出現在這裡。
            </p>
          </div>
        )}
      </main>
    </>
  )
}
