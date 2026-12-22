import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { lowestFares } from "@/lib/inventory"
import { airports } from "@/lib/airports"

const CITY = new Map(airports.map((a) => [a.code, a.city]))

// GET /api/explore -> popular routes (most booked first, topped up with featured ones) with live lowest fares
export async function GET() {
  try {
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
    return NextResponse.json({ routes: out.filter((r) => r.price !== null) })
  } catch (err) {
    console.error("Explore failed:", err)
    return NextResponse.json({ error: "Routes are unavailable right now" }, { status: 500 })
  }
}
