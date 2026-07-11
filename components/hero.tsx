import Image from 'next/image'
import { Sparkles } from 'lucide-react'

export function Hero() {
  return (
    <section className="relative flex min-h-[92vh] items-center overflow-hidden">
      {/* Background illustration */}
      <Image
        src="/hero-anime.png"
        alt="霓虹夜色下的動漫繪師插畫"
        fill
        priority
        className="object-cover object-center"
      />
      {/* Dark overlays */}
      <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-background/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/40" />

      {/* Content */}
      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl py-24">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/5 px-4 py-1.5 text-sm text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            深夜霓虹 · 同人金流應援基地
          </div>

          <h1 className="text-balance font-mono text-4xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            應援你的本命畫師，
            <br />
            <span className="text-primary text-glow-cyan">點亮應援螢光棒</span>
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-tech-gray sm:text-lg">
            在 MoeGlow 看見美術生的秘密草稿、厚塗線稿與羞恥語音。用每個月的一杯飲料，供養你的專屬神作。
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <button
              type="button"
              className="glow-purple-blue rounded-xl bg-gradient-to-r from-accent to-primary px-7 py-3.5 text-base font-semibold text-background transition-all duration-300 hover:brightness-110"
            >
              立即點亮螢光棒
            </button>
            <button
              type="button"
              className="rounded-xl border border-border bg-secondary/40 px-7 py-3.5 text-base font-semibold text-foreground backdrop-blur-sm transition-colors hover:border-primary/60 hover:text-primary"
            >
              探索爍星創作者
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
