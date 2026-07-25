import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Search, Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { StudioSidebar } from '@/components/studio/studio-sidebar'
import { FeedPost, type FeedPostData } from '@/components/studio/feed-post'
import { PromoCard } from '@/components/studio/promo-card'

const FEED_POSTS: FeedPostData[] = [
  {
    author: 'Lily Flute 長笛姐姐',
    avatar: '/avatar-1.png',
    time: '19 小時前',
    tag: '全新作品',
    image: '/art-1.png',
    title: '間奏猜歌：這次的旋律，你還聽得出來嗎？',
    excerpt: '本月為贊助者獻上一段全新的長笛即興演奏，收錄於幕後練習室的清晨光線之中。',
    likes: 128,
    comments: 24,
  },
  {
    author: 'Maplestar',
    avatar: '/avatar-2.png',
    time: '1 天前',
    tag: '線稿手記',
    image: '/art-2.png',
    title: '新角色設定：她的第一版草稿與情緒筆記',
    excerpt: '從一條線開始，記錄角色從模糊到清晰的過程。這次公開三張未曾發表的細節手稿。',
    likes: 342,
    comments: 58,
  },
  {
    author: '林澄 Lin Cheng',
    avatar: '/avatar-3.png',
    time: '2 天前',
    tag: '工作室日常',
    image: '/art-3.png',
    title: '晨光裡的一次厚塗練習',
    excerpt: '把一個安靜的早晨，用一幅厚塗鋪陳氛圍——對我而言，這是一場安靜的儀式。',
    likes: 219,
    comments: 41,
  },
]

const STACK_AVATARS = ['/avatar-1.png', '/avatar-3.png', '/avatar-2.png']

export default async function StudioPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Defense in depth: the proxy already guards /studio, but never trust it
  // alone — re-check auth here before rendering the dashboard.
  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('username, email')
    .eq('id', user.id)
    .single()

  const currentUser = {
    name: profile?.username ?? user.email?.split('@')[0] ?? '騎士',
    email: profile?.email ?? user.email ?? '',
  }

  return (
    <div className="min-h-screen bg-studio-bg font-sans text-studio-ink">
      <div className="mx-auto flex max-w-[1400px]">
        {/* Sidebar */}
        <div className="sticky top-0 hidden h-screen w-[280px] shrink-0 border-r border-studio-line lg:block">
          <StudioSidebar user={currentUser} />
        </div>

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Frosted top bar */}
          <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
            <div className="flex h-16 items-center gap-4 px-5 sm:px-8">
              <span className="font-serif text-lg font-bold text-studio-ink lg:hidden">
                MoeGlow<span className="text-studio-gold">.</span>
              </span>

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
                <Image
                  src="/avatar-2.png"
                  alt="我的頭像"
                  fill
                  className="object-cover"
                  sizes="40px"
                />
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
              <p className="text-sm text-studio-muted">
                來自你所供養的創作者，最新的秘密草稿與作品
              </p>
            </div>

            <div className="flex flex-col gap-7">
              {FEED_POSTS.map((post) => (
                <FeedPost key={post.title} post={post} />
              ))}
            </div>
          </main>
        </div>
      </div>

      <PromoCard />
    </div>
  )
}
