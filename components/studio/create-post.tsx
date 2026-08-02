'use client'

import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, X, ImagePlus, Globe, Lock, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

const MAX_MEDIA_BYTES = 50 * 1024 * 1024 // 50 MB — matches the storage bucket limit
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/webm']

type Visibility = 'public' | 'members'

export function CreatePost({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* Desktop trigger — above the feed */}
      <div className="mb-6 hidden justify-end sm:flex">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-5 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)]"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          發布新貼文
        </button>
      </div>

      {/* Mobile floating action button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="發布新貼文"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-studio-gold text-white shadow-[0_10px_30px_-8px_rgba(212,175,55,0.8)] transition-all hover:brightness-105 active:scale-95 sm:hidden"
      >
        <Plus className="h-6 w-6" strokeWidth={2.25} aria-hidden="true" />
      </button>

      {open && <ComposeModal userId={userId} onClose={() => setOpen(false)} />}
    </>
  )
}

function ComposeModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null)
  const [caption, setCaption] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Close on Escape and lock body scroll while the modal is open.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) onClose()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [onClose, loading])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0]
    if (!picked) return

    const isImage = IMAGE_TYPES.includes(picked.type)
    const isVideo = VIDEO_TYPES.includes(picked.type)
    if (!isImage && !isVideo) {
      setError('僅支援圖片（JPG／PNG／WebP）或影片（MP4／WebM）。')
      return
    }
    if (picked.size > MAX_MEDIA_BYTES) {
      setError('檔案不可超過 50 MB。')
      return
    }

    setError(null)
    setFile(picked)
    setMediaKind(isImage ? 'image' : 'video')
    setPreviewUrl(URL.createObjectURL(picked))
  }

  async function handlePublish() {
    setError(null)

    if (!file && !caption.trim()) {
      setError('請上傳媒體或輸入內容。')
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()
      let mediaPath: string | null = null
      let mediaType: 'image' | 'video' | null = null

      if (file && mediaKind) {
        const ext = file.name.split('.').pop()?.toLowerCase() || (mediaKind === 'image' ? 'jpg' : 'mp4')
        const path = `${userId}/${crypto.randomUUID()}.${ext}`
        const { error: uploadError } = await supabase.storage
          .from('post-media')
          .upload(path, file, { contentType: file.type })

        if (uploadError) {
          setError(`媒體上傳失敗：${uploadError.message}`)
          return
        }

        // The in-bucket path, not a URL: post-media is private, so readers get
        // a short-lived signed URL minted server-side at render time instead.
        mediaPath = path
        mediaType = mediaKind
      }

      const { error: insertError } = await supabase.from('posts').insert({
        author_id: userId,
        caption: caption.trim() || null,
        media_path: mediaPath,
        media_type: mediaType,
        visibility,
      })

      if (insertError) {
        setError(insertError.message)
        return
      }

      // Refresh the server-rendered feed so the new post shows immediately.
      router.refresh()
      onClose()
    } catch (err) {
      console.error('[create-post] publish failed:', err)
      setError(err instanceof Error ? err.message : '發布時發生未預期的錯誤。')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-studio-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="發布新貼文"
      onMouseDown={(e) => {
        // Backdrop click closes (ignore clicks that originate inside the panel).
        if (e.target === e.currentTarget && !loading) onClose()
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-studio-surface shadow-soft sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-studio-line px-6 py-4">
          <h2 className="font-serif text-lg font-bold text-studio-ink">發布新貼文</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="amber-gloss flex h-8 w-8 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover disabled:opacity-50"
            aria-label="關閉"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Body (scrollable) */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Media upload / preview */}
          {previewUrl ? (
            <div className="relative overflow-hidden rounded-xl bg-studio-hover">
              {mediaKind === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl} alt="預覽" className="max-h-72 w-full object-contain" />
              ) : (
                <video src={previewUrl} controls className="max-h-72 w-full bg-black" />
              )}
              <button
                type="button"
                onClick={() => {
                  setFile(null)
                  setPreviewUrl(null)
                  setMediaKind(null)
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-studio-ink/60 text-white transition-all hover:bg-studio-ink/80"
                aria-label="移除媒體"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="amber-gloss flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-studio-line bg-studio-bg py-10 text-studio-muted hover:border-studio-gold/50 hover:text-studio-gold"
            >
              <ImagePlus className="h-7 w-7" strokeWidth={1.5} aria-hidden="true" />
              <span className="text-sm font-medium">上傳圖片或影片</span>
              <span className="text-xs text-studio-subtle">JPG／PNG／WebP／MP4／WebM，上限 50 MB</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Caption */}
          <div className="mt-5">
            <label htmlFor="caption" className="mb-2 block text-sm font-medium text-studio-ink">
              內容
            </label>
            <textarea
              id="caption"
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="寫下你的創作心情或理念…"
              className="w-full resize-none rounded-lg border border-studio-line bg-studio-bg px-3 py-2.5 text-sm leading-relaxed text-studio-ink placeholder:text-studio-subtle outline-none transition-colors focus:border-studio-gold/60"
            />
          </div>

          {/* Visibility */}
          <div className="mt-5">
            <span className="mb-2 block text-sm font-medium text-studio-ink">誰能看到這則貼文</span>
            <div className="grid grid-cols-2 gap-3">
              <VisibilityOption
                selected={visibility === 'public'}
                onSelect={() => setVisibility('public')}
                icon={<Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                title="公開免費"
                subtitle="所有人可見"
                accent="emerald"
              />
              <VisibilityOption
                selected={visibility === 'members'}
                onSelect={() => setVisibility('members')}
                icon={<Lock className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                title="榮譽騎士限定"
                subtitle="僅訂閱者可見"
                accent="gold"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-4 text-sm leading-relaxed text-red-500">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-studio-line px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="amber-gloss rounded-full px-4 py-2.5 text-sm font-medium text-studio-gray hover:bg-studio-hover disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={loading}
            className="amber-gloss flex items-center gap-2 rounded-full bg-studio-gold px-6 py-2.5 text-sm font-semibold text-white shadow-soft transition-all hover:brightness-105 hover:shadow-[0_8px_20px_-6px_rgba(212,175,55,0.7)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {loading ? '發布中…' : '發布'}
          </button>
        </div>
      </div>
    </div>
  )
}

function VisibilityOption({
  selected,
  onSelect,
  icon,
  title,
  subtitle,
  accent,
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  title: string
  subtitle: string
  accent: 'emerald' | 'gold'
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'flex flex-col gap-1 rounded-xl border p-3 text-left transition-all',
        selected
          ? accent === 'gold'
            ? 'border-studio-gold bg-studio-gold/10'
            : 'border-emerald-500 bg-emerald-500/10'
          : 'border-studio-line bg-studio-bg hover:border-studio-gold/40',
      )}
    >
      <span
        className={cn(
          'flex items-center gap-1.5 text-sm font-semibold',
          selected
            ? accent === 'gold'
              ? 'text-studio-gold'
              : 'text-emerald-600'
            : 'text-studio-ink',
        )}
      >
        {icon}
        {title}
      </span>
      <span className="text-xs text-studio-muted">{subtitle}</span>
    </button>
  )
}
