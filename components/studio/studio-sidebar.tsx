'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import {
  Home,
  Compass,
  Heart,
  Bookmark,
  Bell,
  Settings,
  ShieldCheck,
  Sparkles,
  LogOut,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { signOut } from '@/app/studio/actions'

type StudioSidebarProps = {
  user: { name: string; email: string; avatarUrl?: string | null }
  /** Renders the 管理員專區 entry. Not access control — see the layout's note. */
  isAdmin?: boolean
}

const NAV_ITEMS = [
  { href: '/studio', label: '最新動態', icon: Home },
  { href: '/studio/explore', label: '探索創作者', icon: Compass },
  { href: '/studio/following', label: '我的供養', icon: Heart },
  { href: '/studio/saved', label: '收藏', icon: Bookmark },
  { href: '/studio/notifications', label: '通知', icon: Bell },
  { href: '/studio/settings', label: '設定', icon: Settings },
]

const ADMIN_NAV_ITEM = { href: '/studio/admin', label: '管理員專區', icon: ShieldCheck }

export function StudioSidebar({ user, isAdmin = false }: StudioSidebarProps) {
  const pathname = usePathname()
  const navItems = isAdmin ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS

  return (
    <div className="flex h-full flex-col px-5 py-7">
      {/* Logo */}
      <Link href="/studio" className="flex items-center gap-2 px-2" aria-label="MoeGlow 應援基地">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-studio-gold/12 text-studio-gold">
          <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="font-serif text-xl font-bold tracking-tight text-studio-ink">
          MoeGlow<span className="text-studio-gold">.</span>
        </span>
      </Link>

      {/* Nav */}
      <nav className="mt-8 flex flex-col gap-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'amber-gloss flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                active
                  ? 'bg-studio-gold/12 text-studio-gold'
                  : 'text-studio-gray hover:bg-studio-hover',
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Upgrade card. Memberships are per creator, so this points at the
          directory rather than offering a global tier to upgrade to. */}
      <div className="mt-6 rounded-2xl bg-studio-hover p-4 shadow-soft">
        <p className="font-serif text-sm font-semibold text-studio-ink">升級為榮譽騎士</p>
        <p className="mt-1 text-xs leading-relaxed text-studio-muted">
          挑選你想供養的創作者，解鎖他們的限定作品與未公開草稿。
        </p>
        <Link
          href="/studio/explore"
          className="amber-gloss mt-3 block w-full rounded-full bg-studio-gold px-4 py-2 text-center text-xs font-semibold text-white transition-all hover:brightness-105 hover:shadow-[0_6px_18px_-6px_rgba(212,175,55,0.7)]"
        >
          探索創作者
        </Link>
      </div>

      {/* Current user */}
      <div className="mt-auto flex items-center gap-2">
        <Link
          href="/studio/settings"
          className="amber-gloss flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 hover:bg-studio-hover"
        >
          <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
            <Image
              src={user.avatarUrl || '/avatar-2.png'}
              alt="我的頭像"
              fill
              className="object-cover"
              sizes="40px"
            />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-studio-ink">{user.name}</p>
            <p className="truncate text-xs text-studio-subtle">{user.email}</p>
          </div>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="amber-gloss flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-studio-gray hover:bg-studio-hover"
            aria-label="登出"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  )
}
