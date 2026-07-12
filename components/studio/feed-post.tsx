import Image from 'next/image'
import { Heart, MessageCircle, Bookmark } from 'lucide-react'

export type FeedPostData = {
  author: string
  avatar: string
  time: string
  tag: string
  image: string
  title: string
  excerpt: string
  likes: number
  comments: number
}

export function FeedPost({ post }: { post: FeedPostData }) {
  return (
    <article className="card-float overflow-hidden rounded-2xl bg-studio-surface shadow-soft">
      {/* Author row */}
      <header className="flex items-center gap-3 px-5 pt-5 sm:px-6">
        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full">
          <Image
            src={post.avatar}
            alt={post.author}
            fill
            className="object-cover"
            sizes="44px"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-[15px] font-semibold text-studio-ink">
            {post.author}
          </p>
          <p className="text-xs text-studio-subtle">{post.time}</p>
        </div>
        <span className="shrink-0 rounded-full bg-studio-gold/12 px-3 py-1 text-xs font-medium text-studio-gold">
          {post.tag}
        </span>
      </header>

      {/* Cover image */}
      <div className="relative mt-4 aspect-[16/10] w-full overflow-hidden bg-studio-hover">
        <Image
          src={post.image}
          alt={post.title}
          fill
          className="object-cover transition-transform duration-500 hover:scale-[1.03]"
          sizes="(max-width: 768px) 100vw, 672px"
        />
      </div>

      {/* Body */}
      <div className="px-5 py-5 sm:px-6">
        <h2 className="font-serif text-lg font-bold leading-snug text-studio-ink">
          {post.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-studio-gray">{post.excerpt}</p>

        {/* Actions */}
        <div className="mt-5 flex items-center gap-6 text-studio-muted">
          <button
            type="button"
            className="amber-gloss group flex items-center gap-2 text-sm"
            aria-label="喜歡"
          >
            <Heart
              className="h-[18px] w-[18px] transition-colors group-hover:fill-studio-gold/20"
              strokeWidth={1.75}
            />
            <span className="tabular-nums">{post.likes}</span>
          </button>
          <button
            type="button"
            className="amber-gloss flex items-center gap-2 text-sm"
            aria-label="留言"
          >
            <MessageCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className="tabular-nums">{post.comments}</span>
          </button>
          <button
            type="button"
            className="amber-gloss ml-auto"
            aria-label="收藏"
          >
            <Bookmark className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </article>
  )
}
