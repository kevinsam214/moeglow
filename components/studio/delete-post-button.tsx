'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Trash2, Loader2 } from 'lucide-react'
import { deletePost } from '@/app/studio/actions'

export function DeletePostButton({ postId }: { postId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !deleting) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, deleting])

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      // The row and its media are removed server-side; the client has no
      // storage path to work from now that post-media is a private bucket.
      const result = await deletePost(postId)
      if (!result.ok) {
        setError(result.error)
        return
      }

      router.refresh()
      setOpen(false)
    } catch (err) {
      console.error('[delete-post] failed:', err)
      setError(err instanceof Error ? err.message : '刪除時發生未預期的錯誤。')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="刪除貼文"
        className="amber-gloss flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-studio-subtle hover:bg-studio-hover hover:text-red-500"
      >
        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-studio-ink/40 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="刪除貼文確認"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !deleting) setOpen(false)
            }}
          >
          <div className="w-full max-w-sm rounded-2xl bg-studio-surface p-6 shadow-soft">
            <h2 className="font-serif text-lg font-bold text-studio-ink">刪除這則貼文？</h2>
            <p className="mt-2 text-sm leading-relaxed text-studio-muted">
              此動作無法復原，貼文內容與媒體檔案都會被永久刪除。
            </p>

            {error && (
              <p role="alert" className="mt-3 text-sm leading-relaxed text-red-500">
                {error}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={deleting}
                className="amber-gloss rounded-full px-4 py-2.5 text-sm font-medium text-studio-gray hover:bg-studio-hover disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="flex items-center gap-2 rounded-full bg-red-500 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {deleting ? '刪除中…' : '確認刪除'}
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  )
}
