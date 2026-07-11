import { Navbar } from '@/components/navbar'
import { Hero } from '@/components/hero'
import { CreatorGrid } from '@/components/creator-grid'

export default function Page() {
  return (
    <main className="min-h-screen bg-background">
      <Navbar />
      <Hero />
      <CreatorGrid />
      <footer className="border-t border-border/60 py-10">
        <div className="mx-auto max-w-7xl px-4 text-center text-sm text-tech-gray sm:px-6 lg:px-8">
          <p className="font-mono text-base font-bold text-foreground">
            MoeGlow<span className="text-primary text-glow-cyan">.</span>
          </p>
          <p className="mt-2">用每個月的一杯飲料，點亮你本命的螢光棒。© 2026 MoeGlow 萌爍</p>
        </div>
      </footer>
    </main>
  )
}
