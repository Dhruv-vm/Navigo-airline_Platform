import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { lowestFares } from "@/lib/inventory"
import { airports } from "@/lib/airports"
import { background } from "@/lib/background"

const CITY = new Map(airports.map((a) => [a.code, a.city]))

type ExploreRoute = {
  origin: string; destination: string; bookings: number
  originCity: string; destinationCity: string
  price: number | null; date: string | null
}

// Pricing 6 routes x 30 days takes ~0.5s, and the answer barely moves minute to minute.
// Keep the last result in memory: serve it instantly, and refresh it in the background once it is a minute old.
const FRESH_MS = 60_000
let cache: { at: number; routes: ExploreRoute[] } | null = null
// A promise started by one request can't be awaited by another on Cloudflare Workers, so only the finished
// value is shared. A timestamp keeps background refreshes to one at a time.
let refreshStartedAt = 0

async function compute(): Promise<ExploreRoute[]> {
  const booked = await query<{ origin: string; destination: string; n: number }>(
    `select f.origin, f.destination, count(*)::int n from bookings b
     join flight_instances i on i.id = b.depart_flight_instance_id join flights f on f.id = i.flight_id
     where b.status = 'confirmed' and f.active group by 1, 2 order by n desc limit 6`
  )
  // Too few bookings yet? Fill up with the routes that have the most daily flights.
  const busiest = await query<{ origin: string; destination: string }>(
    "select origin, destination from flights where active group by 1, 2 order by count(*) desc, min(base_price) limit 12"
  )
  const keys = new Set(booked.map((b) => `${b.origin}${b.destination}`))
  const routes = [...booked, ...busiest.filter((r) => !keys.has(r.origin + r.destination)).map((r) => ({ ...r, n: 0 }))].slice(0, 6)
  const out = await Promise.all(
    routes.map(async (r) => {
      const fares = (await lowestFares(r.origin, r.destination, 30)).filter((f) => f.price !== null)
      const best = fares.reduce<(typeof fares)[number] | null>((a, b) => (!a || b.price! < a.price! ? b : a), null)
      return {
        origin: r.origin, destination: r.destination, bookings: r.n,
        originCity: CITY.get(r.origin) ?? r.origin, destinationCity: CITY.get(r.destination) ?? r.destination,
        price: best?.price ?? null, date: best?.date ?? null,
      }
    })
  )
  return out.filter((r) => r.price !== null)
}

async function refresh(): Promise<ExploreRoute[]> {
  refreshStartedAt = Date.now()
  try {
    const routes = await compute()
    cache = { at: Date.now(), routes }
    return routes
  } finally {
    refreshStartedAt = 0
  }
}

// GET /api/explore -> popular routes (most booked first, topped up with featured ones) with live lowest fares
export async function GET() {
  try {
    let routes: ExploreRoute[]
    if (cache) {
      routes = cache.routes
      if (Date.now() - cache.at > FRESH_MS && Date.now() - refreshStartedAt > 30_000) background("explore refresh", refresh)
    } else {
      routes = await refresh()
    }
    return NextResponse.json({ routes }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } })
  } catch (err) {
    console.error("Explore failed:", err)
    return NextResponse.json({ error: "Routes are unavailable right now" }, { status: 500 })
  }
}
