import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Search, Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { CreatePost } from '@/components/studio/create-post'
import { PostCard, type StudioPost } from '@/components/studio/post-card'
import { PromoCard } from '@/components/studio/promo-card'

const STACK_AVATARS = ['/avatar-1.png', '/avatar-3.png', '/avatar-2.png']

export default async function StudioPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Defense in depth: the layout already guards /studio, but re-check here.
  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('avatar_url')
    .eq('id', user.id)
    .single()

  const avatarUrl = profile?.avatar_url ?? '/avatar-2.png'

  const { data: posts } = await supabase
    .from('posts')
    .select('id, caption, media_url, media_type, visibility, created_at, author:users(username, avatar_url)')
    .order('created_at', { ascending: false })
    .limit(50)

  const feed = (posts ?? []) as unknown as StudioPost[]

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center gap-4 px-5 sm:px-8">
          <Link
            href="/studio"
            aria-label="MoeGlow 應援基地"
            className="font-serif text-lg font-bold text-studio-ink lg:hidden"
          >
            MoeGlow<span className="text-studio-gold">.</span>
          </Link>

          <div className="relative ml-auto w-full max-w-sm">
            <Search
              className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="搜尋創作者或作品"
              aria-label="搜尋創作者或作品"
              className="h-10 w-full rounded-full border border-transparent bg-studio-surface/80 pl-11 pr-4 text-sm text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
            />
          </div>

          <button
            type="button"
            className="amber-gloss hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-studio-gray hover:bg-studio-hover sm:flex"
            aria-label="通知"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <Link
            href="/studio/settings"
            aria-label="帳號設定"
            className="amber-avatar-ring relative h-10 w-10 shrink-0 overflow-hidden rounded-full"
          >
            <Image src={avatarUrl} alt="我的頭像" fill className="object-cover" sizes="40px" />
          </Link>
        </div>
      </header>

      {/* Feed */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="relative flex -space-x-4">
            {STACK_AVATARS.map((src, i) => (
              <span
                key={src}
                className="relative h-14 w-14 overflow-hidden rounded-2xl border-2 border-studio-surface shadow-sm"
                style={{ transform: `rotate(${(i - 1) * 6}deg)` }}
              >
                <Image src={src} alt="" fill className="object-cover" sizes="56px" />
              </span>
            ))}
          </span>
          <h1 className="font-serif text-2xl font-bold text-studio-ink">最新動態</h1>
          <p className="text-sm text-studio-muted">來自你所供養的創作者，最新的秘密草稿與作品</p>
        </div>

        {/* Publish trigger (desktop button + mobile FAB + modal) */}
        <CreatePost userId={user.id} />

        {feed.length > 0 ? (
          <div className="flex flex-col gap-7">
            {feed.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-studio-surface p-10 text-center shadow-soft">
            <p className="font-serif text-lg font-bold text-studio-ink">還沒有任何貼文</p>
            <p className="mt-2 text-sm text-studio-muted">
              點擊「發布新貼文」，成為第一個分享作品的人吧！
            </p>
          </div>
        )}
      </main>

      <PromoCard />
    </>
  )
}
