// Server-side limit on repeated attempts (password guessing, PNR guessing, pass replay).
// Counts live in Postgres, so limits survive restarts and are shared by every server.
// If the database can't be reached, an in-memory window takes over for that request.
import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { schemaReady } from "@/lib/migrate"
import { background } from "@/lib/background"

type Window = { count: number; resetAt: number }
const memory = new Map<string, Window>()

const ensureTable = () => schemaReady()

/** The caller's address as the proxy reports it. Locally this is "local". */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")
  return (fwd?.split(",")[0] || req.headers.get("x-real-ip") || "local").trim().slice(0, 64)
}

function allowInMemory(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const w = memory.get(key)
  if (!w || w.resetAt <= now) { memory.set(key, { count: 1, resetAt: now + windowMs }); return { ok: true, retryAfter: 0 } }
  w.count += 1
  return { ok: w.count <= limit, retryAfter: Math.ceil((w.resetAt - now) / 1000) }
}

/** Counts one attempt for `key` in a single atomic statement; ok while still under `limit` in `windowMs`. */
export async function allow(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfter: number }> {
  try {
    await ensureTable()
    const [row] = await query<{ count: number; retry: number }>(
      `insert into rate_limits (key, count, reset_at) values ($1, 1, now() + ($2 || ' milliseconds')::interval)
       on conflict (key) do update set
         count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
         reset_at = case when rate_limits.reset_at <= now() then excluded.reset_at else rate_limits.reset_at end
       returning count, ceil(extract(epoch from (reset_at - now())))::int as retry`,
      [key, String(windowMs)]
    )
    if (Math.random() < 0.01) background("rate-limit cleanup", () => query("delete from rate_limits where reset_at < now() - interval '1 hour'"))
    return { ok: Number(row.count) <= limit, retryAfter: Math.max(1, Number(row.retry)) }
  } catch {
    return allowInMemory(key, limit, windowMs)
  }
}

/**
 * Returns a 429 response when any rule is over its limit, otherwise null.
 * Each rule is [name, value, limit, windowMs]; the value is usually the IP or an email.
 */
export async function limit(rules: [string, string, number, number][]): Promise<NextResponse | null> {
  for (const [name, value, max, windowMs] of rules) {
    if (!value) continue
    // In development every request comes from one address (you, the tests), so per-address limits are 10x;
    // per-account limits (login-email) stay exact.
    const limitFor = name.endsWith("-ip") && process.env.NODE_ENV !== "production" ? max * 10 : max
    const r = await allow(`${name}:${value.toLowerCase().slice(0, 200)}`, limitFor, windowMs)
    if (!r.ok) {
      const minutes = Math.max(1, Math.ceil(r.retryAfter / 60))
      return NextResponse.json(
        { error: `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.` },
        { status: 429, headers: { "Retry-After": String(r.retryAfter) } }
      )
    }
  }
  return null
}

const MIN = 60_000
/** Shared limits, so every route uses the same numbers. */
export const LIMITS = {
  loginIp: 20, loginEmail: 8, loginWindow: 15 * MIN,
  signupIp: 6, signupWindow: 10 * MIN,
  resetIp: 6, resetWindow: 15 * MIN,
  pnrIp: 25, pnrWindow: 10 * MIN,
  faceIp: 40, faceWindow: 10 * MIN,
  gateIp: 240, gateWindow: MIN,
}
