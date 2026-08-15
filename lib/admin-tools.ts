/**
 * MoeGlow — administrator grant/revoke tools.
 *
 * ⚠️  THIS FILE REQUIRES A service_role SUPABASE CLIENT. READ THIS FIRST. ⚠️
 *
 * Everything here writes public.users.role, and that column is deliberately
 * unreachable from any user session:
 *
 *   - `authenticated` holds UPDATE on (username, avatar_url, bio,
 *     membership_price) and nothing else (0014), so a normal client cannot
 *     write role even on its own row.
 *   - A BEFORE UPDATE trigger (0015) rejects ANY change to role from a session
 *     that has a JWT — including an administrator's own session. Promotion is
 *     not a feature of the app; it happens out here.
 *   - `role` is not in the SELECT grant list either, so clients cannot read it.
 *     The app asks public.is_admin() instead.
 *
 * The service role key bypasses RLS entirely and is the credential that makes
 * this possible. Which means:
 *
 *   - NEVER import this file from a Client Component, and never from anything
 *     that reaches the browser bundle. The guard below throws if it is loaded
 *     in a browser, but do not rely on that as your only defence.
 *   - NEVER name the env var NEXT_PUBLIC_*. Anything with that prefix is
 *     inlined into the client bundle by Next.js and published to the world.
 *   - The key belongs in .env.local (already gitignored) or your host's secret
 *     store. Not in the repo.
 *
 * Run it directly (Node 24 executes TypeScript without a loader):
 *
 *   node --env-file=.env.local lib/admin-tools.ts list
 *   node --env-file=.env.local lib/admin-tools.ts grant  <user_id>
 *   node --env-file=.env.local lib/admin-tools.ts revoke <user_id>
 *
 * Or import it from other server-side code:
 *
 *   import { grantAdmin } from './lib/admin-tools.ts'
 */

import { pathToFileURL } from 'node:url'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// A browser has no business loading this module. Throwing at import time turns
// a silent credential leak into a build/runtime failure you cannot miss.
if (typeof window !== 'undefined') {
  throw new Error(
    'lib/admin-tools.ts is server-only: it uses the Supabase service role key. ' +
      'Do not import it from a Client Component.',
  )
}

export type UserRole = 'user' | 'admin'

export type AdminToolResult =
  | { ok: true; userId: string; username: string | null; role: UserRole }
  | { ok: false; error: string }

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reject anything that is not a uuid before touching the database.
 *
 * Without this, passing a username by mistake matches zero rows and reads as
 * "that account has no admin role" rather than "you passed the wrong thing".
 */
function isUserId(value: string): boolean {
  return UUID_PATTERN.test(value.trim())
}

/**
 * Best-effort check that the key really is a service_role key.
 *
 * Legacy Supabase keys are JWTs whose payload names the role, so the mistake of
 * pasting the anon key is catchable here with a clear message instead of an
 * opaque permission error later. The newer `sb_secret_…` keys are opaque, so
 * they are accepted as-is — an anon key in that scheme is `sb_publishable_…`,
 * which is still rejected.
 */
function assertServiceRoleKey(key: string): void {
  if (key.startsWith('sb_publishable_')) {
    throw new Error(
      'That is a publishable key. Use the secret (service_role) key — Supabase Dashboard → Project Settings → API Keys.',
    )
  }
  if (key.startsWith('sb_secret_')) return

  const parts = key.split('.')
  if (parts.length !== 3) return // Unrecognised format; let the server decide.

  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (payload?.role && payload.role !== 'service_role') {
      throw new Error(
        `That key has role "${payload.role}", not "service_role". The anon key cannot change roles — ` +
          'use the service_role key from Supabase Dashboard → Project Settings → API Keys.',
      )
    }
  } catch (err) {
    // Only re-throw our own diagnosis; a malformed payload is the server's call.
    if (err instanceof Error && err.message.includes('service_role')) throw err
  }
}

/**
 * A Supabase client holding the service role key.
 *
 * Session persistence is off: this is a one-shot administrative credential, not
 * a signed-in user, and there is no session worth storing or refreshing.
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set.')
  }
  if (!key) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set. Add it to .env.local (NOT prefixed with ' +
        'NEXT_PUBLIC_, which would publish it to the browser) and re-run with ' +
        '`node --env-file=.env.local`.',
    )
  }

  assertServiceRoleKey(key)

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

/** Shared write path, so grant and revoke cannot drift apart. */
async function setRole(
  userId: string,
  role: UserRole,
  client?: SupabaseClient,
): Promise<AdminToolResult> {
  if (!isUserId(userId)) {
    return { ok: false, error: `"${userId}" 不是有效的 user_id（需為 UUID）。` }
  }

  const supabase = client ?? createAdminClient()

  const { data, error } = await supabase
    .from('users')
    .update({ role })
    // .select() so a no-op is distinguishable from a success: RLS is bypassed
    // here, but a wrong id still matches nothing and would otherwise look fine.
    .eq('id', userId.trim())
    .select('id, username, role')
    .maybeSingle()

  if (error) {
    return { ok: false, error: error.message }
  }
  if (!data) {
    return { ok: false, error: `找不到 user_id 為 ${userId} 的帳號。` }
  }

  return {
    ok: true,
    userId: data.id as string,
    username: (data.username as string | null) ?? null,
    role: data.role as UserRole,
  }
}

/** Make one account an administrator. */
export async function grantAdmin(
  userId: string,
  client?: SupabaseClient,
): Promise<AdminToolResult> {
  return setRole(userId, 'admin', client)
}

/**
 * Take administrator away, returning the account to a normal user.
 *
 * Sets 'user' rather than clearing the column: role is NOT NULL with a CHECK
 * constraint (0015), and "no role" and "ordinary user" being the same value
 * means no code has to handle a null case that means the same thing.
 */
export async function revokeAdmin(
  userId: string,
  client?: SupabaseClient,
): Promise<AdminToolResult> {
  return setRole(userId, 'user', client)
}

/** Everyone currently holding admin — for confirming a change took effect. */
export async function listAdmins(
  client?: SupabaseClient,
): Promise<{ id: string; username: string | null }[]> {
  const supabase = client ?? createAdminClient()

  const { data, error } = await supabase
    .from('users')
    .select('id, username')
    .eq('role', 'admin')
    .order('username', { ascending: true })

  if (error) {
    throw new Error(`無法讀取管理者清單：${error.message}`)
  }

  return (data ?? []) as { id: string; username: string | null }[]
}

/* ------------------------------------------------------------------- CLI -- */

async function main(argv: string[]): Promise<number> {
  const [command, target] = argv

  if (command === 'list') {
    const admins = await listAdmins()
    if (admins.length === 0) {
      console.log('目前沒有任何管理者。')
      return 0
    }
    console.log(`管理者（${admins.length}）：`)
    for (const admin of admins) {
      console.log(`  ${admin.id}  ${admin.username ?? '(未設定名稱)'}`)
    }
    return 0
  }

  if (command === 'grant' || command === 'revoke') {
    if (!target) {
      console.error(`用法：node --env-file=.env.local lib/admin-tools.ts ${command} <user_id>`)
      return 1
    }

    const result = command === 'grant' ? await grantAdmin(target) : await revokeAdmin(target)

    if (!result.ok) {
      console.error(`失敗：${result.error}`)
      return 1
    }

    const label = result.username ?? result.userId
    console.log(
      command === 'grant'
        ? `已將 ${label} 設為管理者（role = ${result.role}）。`
        : `已撤除 ${label} 的管理者權限（role = ${result.role}）。`,
    )
    return 0
  }

  console.error(
    [
      '用法：node --env-file=.env.local lib/admin-tools.ts <command>',
      '',
      '  list                 列出目前所有管理者',
      '  grant  <user_id>     將該帳號設為管理者',
      '  revoke <user_id>     撤除該帳號的管理者權限',
    ].join('\n'),
  )
  return 1
}

// Only run the CLI when this file is the entry point, so importing it from
// other server code has no side effects. pathToFileURL rather than string
// comparison: on Windows argv[1] is a backslash path and import.meta.url is a
// file:// URL, and they never match textually.
const invokedDirectly =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err)
      process.exit(1)
    })
}
