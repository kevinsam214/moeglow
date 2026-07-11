import Image from 'next/image'

export interface Creator {
  name: string
  handle: string
  artwork: string
  avatar: string
  work: string
  plan: string
}

export function CreatorCard({ creator }: { creator: Creator }) {
  return (
    <article className="card-neon-hover group mb-6 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-card">
      {/* Artwork */}
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        <Image
          src={creator.artwork}
          alt={`${creator.name} 的本月作品`}
          fill
          sizes="(max-width: 768px) 100vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent" />
      </div>

      {/* Body */}
      <div className="p-4">
        <div className="flex items-center gap-3">
          <span className="relative h-10 w-10 overflow-hidden rounded-full border border-primary/50 shadow-[0_0_12px_rgba(0,240,255,0.3)]">
            <Image
              src={creator.avatar}
              alt={`${creator.name} 的大頭貼`}
              fill
              sizes="40px"
              className="object-cover"
            />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-mono text-sm font-bold text-foreground">{creator.name}</h3>
            <p className="truncate text-xs text-tech-gray">{creator.handle}</p>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-tech-gray">{creator.work}</p>

        <div className="mt-4">
          <span className="inline-flex items-center rounded-lg border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-semibold text-foreground">
            ✦ {creator.plan}
          </span>
        </div>
      </div>
    </article>
  )
}
