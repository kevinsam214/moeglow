import Image from 'next/image'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { loadFeed, isMemberOf } from '@/lib/posts'
import { PostCard } from '@/components/studio/post-card'
import { SubscribeButton } from '@/components/studio/subscribe-button'

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('id, username, avatar_url, bio, membership_price')
    .eq('id', id)
    .maybeSingle()

  if (!profile) {
    notFound()
  }

  const isSelf = user.id === profile.id
  const [feed, subscribed] = await Promise.all([
    loadFeed(supabase, { authorId: id }),
    isSelf ? Promise.resolve(false) : isMemberOf(supabase, id),
  ])
  const name = profile.username ?? '創作者'

  return (
    <>
      {/* Frosted top bar */}
      <header className="sticky top-0 z-30 border-b border-studio-line/70 bg-studio-bg/70 backdrop-blur-xl">
        <div className="flex h-16 items-center gap-3 px-5 sm:px-8">
          <Link
            href="/studio"
            aria-label="返回動態牆"
            className="amber-gloss flex h-9 w-9 items-center justify-center rounded-full text-studio-gray hover:bg-studio-hover"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <h1 className="truncate font-serif text-lg font-bold text-studio-ink">{name}</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-10 sm:px-6">
        {/* Profile header */}
        <section className="overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
          {/* Background banner */}
          <div className="h-32 w-full bg-gradient-to-br from-studio-gold/30 via-studio-hover to-studio-bg sm:h-40" />

          <div className="px-6 pb-6">
            <div className="-mt-12 flex items-end gap-4">
              <span className="amber-avatar-ring relative h-24 w-24 shrink-0 overflow-hidden rounded-full bg-studio-hover">
                <Image
                  src={profile.avatar_url || '/avatar-2.png'}
                  alt={name}
                  fill
                  className="object-cover"
                  sizes="96px"
                />
              </span>
              {!isSelf && (
                <div className="ml-auto pb-1">
                  <SubscribeButton
                    creator={{
                      id: profile.id,
                      name,
                      avatarUrl: profile.avatar_url,
                      price: profile.membership_price,
                    }}
                    initialSubscribed={subscribed}
                  />
                </div>
              )}
            </div>

            <h2 className="mt-4 font-serif text-2xl font-bold text-studio-ink">{name}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-studio-muted">
              {profile.bio?.trim() || '這位創作者還沒有填寫簡介。'}
            </p>
          </div>
        </section>

        {/* Posts */}
        <h3 className="mb-4 mt-8 font-serif text-lg font-bold text-studio-ink">作品與貼文</h3>
        {feed.length > 0 ? (
          <div className="flex flex-col gap-7">
            {feed.map((post) => (
              <PostCard key={post.id} post={post} currentUserId={user.id} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-studio-surface p-10 text-center shadow-soft">
            <p className="text-sm text-studio-muted">這位創作者還沒有發布任何貼文。</p>
          </div>
        )}
      </main>
    </>
  )
}
