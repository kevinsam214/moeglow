import { NextResponse, type NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/**
 * Auth callback for email links (password recovery, email confirmation, etc.).
 *
 * Turns the one-time token from the email into a real session cookie, then
 * redirects to `next`. Supports both flows:
 *  - PKCE `code`  → exchangeCodeForSession (Supabase's default email template)
 *  - `token_hash` → verifyOtp (if you customize the template to send it;
 *                   more robust because it works cross-device)
 *
 * This must be a Route Handler, not a Server Component: only here can the
 * Supabase server client write the session cookie onto the response.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/reset-password'
  // Where to land when the token is bad. Defaults to the password-recovery
  // path this route was written for; identity linking passes the settings page,
  // since dumping someone on 忘記密碼 after a failed Google link makes no sense.
  const errorNext = searchParams.get('error_next') ?? '/forgot-password?error=invalid_link'

  // Only allow relative in-app redirects to avoid an open-redirect.
  const safeNext = next.startsWith('/') ? next : '/reset-password'
  const safeErrorNext = errorNext.startsWith('/')
    ? errorNext
    : '/forgot-password?error=invalid_link'

  const supabase = await createClient()

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash })
    if (!error) return NextResponse.redirect(`${origin}${safeNext}`)
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${safeNext}`)
  }

  // Token missing, invalid, or expired.
  return NextResponse.redirect(`${origin}${safeErrorNext}`)
}
