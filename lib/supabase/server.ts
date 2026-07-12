import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * Supabase client for use in Server Components, Route Handlers, and Server Actions.
 *
 * `cookies()` is async in Next.js 16, so this factory is async too. The
 * getAll/setAll cookie adapter lets @supabase/ssr refresh auth sessions.
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // The `setAll` method was called from a Server Component, where
            // outgoing cookies cannot be written. Safe to ignore when session
            // refresh is handled elsewhere (e.g. middleware or a Route Handler).
          }
        },
      },
    },
  )
}
