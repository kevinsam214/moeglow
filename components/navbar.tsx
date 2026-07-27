import Link from 'next/link'
import { Sparkles } from 'lucide-react'

export function Navbar() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="group flex items-center gap-2" aria-label="MoeGlow 首頁">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/50 bg-primary/10 text-primary shadow-[0_0_16px_rgba(0,240,255,0.35)]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-mono text-xl font-bold tracking-tight text-foreground">
            MoeGlow<span className="text-primary text-glow-cyan">.</span>
          </span>
        </Link>

        {/* Actions */}
        <div className="flex items-center gap-3 sm:gap-4">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-tech-gray transition-colors hover:text-foreground"
          >
            登入基地
          </Link>
          <Link
            href="/signup"
            className="glow-purple-blue rounded-lg bg-gradient-to-r from-accent to-primary px-4 py-2 text-sm font-semibold text-background transition-all duration-300 hover:brightness-110 sm:px-5"
          >
            成為騎士
          </Link>
        </div>
      </nav>
    </header>
  )
}
