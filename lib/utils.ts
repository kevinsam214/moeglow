import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 9,999 stays as it is; 12,345 becomes 1.2萬 — a feed row has no room for six digits. */
export function formatCount(count: number): string {
  if (count < 10000) return count.toLocaleString('zh-TW')
  const wan = count / 10000
  return `${wan >= 100 ? Math.round(wan) : wan.toFixed(1).replace(/\.0$/, '')}萬`
}

/**
 * An absolute timestamp for audit lines, pinned to one locale AND one timezone.
 *
 * Both are pinned on purpose. Bare `toLocaleString()` reads the host's own
 * locale and timezone, so the same instant formats one way in Node and another
 * in the browser — a guaranteed hydration mismatch the moment that string is
 * rendered inside a Client Component. Pinning also means every admin reads the
 * same wall clock, which is what an audit line is for.
 *
 * Call this on the server and pass the finished string down. That keeps a
 * single runtime doing the formatting, so the result cannot drift even if Node
 * and the browser ship different ICU versions.
 */
export function formatTaipeiDateTime(iso: string): string {
  const formatted = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))

  return `${formatted}（台北時間）`
}

/**
 * Coarse relative time in 繁中. Lives here rather than in a component because
 * both the post header (server-rendered) and the comment list (client, and
 * appending rows after a fetch) need the same wording.
 */
export function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return '剛剛'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分鐘前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小時前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} 個月前`
  return `${Math.floor(months / 12)} 年前`
}
