/**
 * MoeGlow — 管理員工具 (admin CLI)
 *
 *   node --env-file=.env.local lib/admin-tools.ts grant  <user_id>
 *   node --env-file=.env.local lib/admin-tools.ts revoke <user_id>
 *   node --env-file=.env.local lib/admin-tools.ts list
 *
 * Run straight from source: Node ≥ 22.18 strips the type annotations itself, so
 * there is no build step and no ts-node. `--env-file` is what loads the keys —
 * without it the script has no credentials and exits before touching anything.
 *
 * This talks to Supabase with SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS
 * *and* the column GRANTs from 0014 — that is the whole point, because is_admin
 * is writable by nobody else. Keep it on your machine; never import this file
 * from anything under app/ or components/, or the key ends up in a bundle.
 */
import { createClient } from '@supabase/supabase-js'

const USAGE = `用法：
  node --env-file=.env.local lib/admin-tools.ts grant  <user_id>   將使用者升格為管理員
  node --env-file=.env.local lib/admin-tools.ts revoke <user_id>   收回管理員權限
  node --env-file=.env.local lib/admin-tools.ts list               列出所有管理員`

/** public.users.id is the auth.users UUID, so a mistyped arg is caught here. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Thrown by fail(), caught once in main(). Deliberately not process.exit():
 * exiting while a Supabase request is still in flight aborts libuv mid-teardown
 * on Windows (a raw `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`
 * instead of the error message). Unwinding and setting process.exitCode lets
 * Node drain its handles and exit 1 on its own.
 */
class CliError extends Error {}

function fail(message: string): never {
  throw new CliError(message)
}

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    fail(
      '缺少 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。\n' +
        '  請確認 .env.local 有這兩個值，並記得加上 --env-file=.env.local。',
    )
  }

  // No session to persist or refresh: this process makes a couple of requests
  // as the service role and exits.
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/**
 * Flip is_admin on one profile row.
 *
 * Reads the row first rather than blind-writing: it turns "找不到" and "本來就是
 * 管理員" into distinct messages, and echoes the email so you can see whose
 * account you are about to change before it happens.
 */
async function setAdmin(userId: string, isAdmin: boolean) {
  if (!UUID_RE.test(userId)) {
    fail(`user_id 必須是 UUID，收到的是：${userId}`)
  }

  const supabase = createServiceClient()
  const action = isAdmin ? '升格' : '收回'

  const { data: existing, error: readError } = await supabase
    .from('users')
    .select('id, email, username, is_admin')
    .eq('id', userId)
    .maybeSingle()

  if (readError) {
    fail(`讀取使用者失敗：${readError.message}`)
  }
  if (!existing) {
    fail(`找不到 public.users 中 id = ${userId} 的使用者。`)
  }
  if (existing.is_admin === isAdmin) {
    console.log(
      `• ${existing.email} (${existing.username ?? '未設定名稱'}) ` +
        `已經是${isAdmin ? '管理員' : '一般使用者'}，無需${action}。`,
    )
    return
  }

  // .select() so a silently-matched-nothing write cannot pass as success.
  const { data: updated, error: writeError } = await supabase
    .from('users')
    .update({ is_admin: isAdmin })
    .eq('id', userId)
    .select('id, email, username, is_admin')
    .maybeSingle()

  if (writeError) {
    fail(`${action}失敗：${writeError.message}`)
  }
  if (!updated) {
    fail(`${action}失敗：沒有任何資料列被更新（id = ${userId}）。`)
  }

  console.log(
    `✔ 已${action}：${updated.email} (${updated.username ?? '未設定名稱'}) ` +
      `is_admin = ${updated.is_admin}`,
  )
}

async function listAdmins() {
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('users')
    .select('id, email, username, created_at')
    .eq('is_admin', true)
    .order('created_at', { ascending: true })

  if (error) {
    fail(`查詢管理員清單失敗：${error.message}`)
  }
  if (!data || data.length === 0) {
    console.log('• 目前沒有任何管理員。')
    return
  }

  console.log(`管理員共 ${data.length} 位：`)
  for (const admin of data) {
    console.log(`  ${admin.id}  ${admin.email}  ${admin.username ?? '未設定名稱'}`)
  }
}

/**
 * Wrapped in main() rather than using top-level await: tsconfig targets ES6 and
 * includes every .ts in the repo, so top-level await here fails the typecheck
 * that `next build` runs (TS1378).
 */
async function main() {
  const args: (string | undefined)[] = process.argv.slice(2)
  const [command, userId] = args

  if (!command) {
    console.log(USAGE)
  } else if (command === 'grant' || command === 'revoke') {
    if (!userId) {
      fail(`${command} 需要一個 user_id。\n\n${USAGE}`)
    }
    await setAdmin(userId, command === 'grant')
  } else if (command === 'list') {
    await listAdmins()
  } else {
    fail(`未知的指令：${command}\n\n${USAGE}`)
  }
}

main().catch((error: unknown) => {
  // Expected failures (bad args, missing env, Postgres said no) print just the
  // message; anything else keeps its stack, since that is a bug in this script.
  if (error instanceof CliError) {
    console.error(`✖ ${error.message}`)
  } else {
    console.error(error)
  }
  process.exitCode = 1
})
