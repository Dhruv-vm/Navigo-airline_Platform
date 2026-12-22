import { NextResponse } from "next/server"
import { cheapestFrom } from "@/lib/deals"
import { airports } from "@/lib/airports"
import { background } from "@/lib/background"

type Deals = Awaited<ReturnType<typeof cheapestFrom>>

// Pricing every destination for 3 weeks is heavy and changes slowly. Serve the last answer per city at once
// and refresh it in the background once it is a minute old (one background refresh at a time per city).
const FRESH_MS = 60_000
const cache = new Map<string, { at: number; deals: Deals }>()
// Only finished values are shared: a promise started by one request can't be awaited by another on Workers.
const refreshStartedAt = new Map<string, number>()

async function refresh(origin: string): Promise<Deals> {
  refreshStartedAt.set(origin, Date.now())
  try {
    const deals = await cheapestFrom(origin)
    cache.set(origin, { at: Date.now(), deals })
    return deals
  } finally {
    refreshStartedAt.delete(origin)
  }
}

// GET /api/deals?origin=DEL -> cheapest fare to every destination from that city
export async function GET(req: Request) {
  const origin = new URL(req.url).searchParams.get("origin")?.toUpperCase() ?? "DEL"
  if (!airports.some((a) => a.code === origin)) return NextResponse.json({ error: "Unknown city" }, { status: 400 })
  try {
    const hit = cache.get(origin)
    let deals: Deals
    if (hit) {
      deals = hit.deals
      if (Date.now() - hit.at > FRESH_MS && Date.now() - (refreshStartedAt.get(origin) ?? 0) > 30_000) background("deals refresh", () => refresh(origin))
    } else {
      deals = await refresh(origin)
    }
    return NextResponse.json({ origin, deals }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } })
  } catch (err) {
    console.error("Deals failed:", err)
    return NextResponse.json({ error: "Deals are unavailable right now" }, { status: 500 })
  }
}
