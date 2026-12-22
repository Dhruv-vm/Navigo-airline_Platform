import { after } from "next/server"

/**
 * Run work after the response has been sent: emails, fare history, cache refreshes.
 * On Cloudflare Workers this keeps the work alive until it finishes (waitUntil) instead of being cut
 * off with the response; on Node it simply runs. Outside a request it falls back to a plain promise.
 */
export function background(label: string, work: () => Promise<unknown>) {
  const run = () => work().catch((err) => console.error(`[${label}]`, err instanceof Error ? err.message : err))
  try {
    after(run)
  } catch {
    void run()
  }
}
