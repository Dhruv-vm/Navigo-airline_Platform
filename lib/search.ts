import { query } from "@/lib/db"
import { ensureInstances, getAvailability, priceFor, taxFor, whyFor } from "@/lib/inventory"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + (m || 0)
}

export type FoundFlight = { final_price: number; tax_amount?: number; fee_amount?: number; [k: string]: any } // eslint-disable-line @typescript-eslint/no-explicit-any

/** Bookable flights on one route and date, ranked, with live prices and seats. Used by search and NaviBot. */
export async function searchFlights(origin: string, destination: string, date: string): Promise<FoundFlight[]> {
  const today = dateIST()
    const flights = await query("select * from flights where origin = $1 and destination = $2 and active", [origin, destination])
    if (!flights.length) return []
    await ensureInstances(flights as never, date)

    const instances = await query(
      `select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id
       where i.flight_id = any($1) and i.travel_date = $2 and i.status not in ('CANCELLED', 'DEPARTED', 'LANDED')`,
      [flights.map((f) => f.id), date]
    )
    const avail = await getAvailability(instances as never)
    const byFlight = new Map(instances.map((i) => [i.flight_id, i]))
    const nowIST = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false })

    const list: FoundFlight[] = []
    for (const f of flights) {
      const inst = byFlight.get(f.id)
      if (!inst || (date === today && f.departure_time <= nowIST)) continue
      const a = avail.get(inst.id)!
      let mins = minutes(f.arrival_time) - minutes(f.departure_time)
      if (mins <= 0) mins += 1440
      list.push({
        id: f.id, airline: f.airline, origin: f.origin, destination: f.destination,
        departure_time: f.departure_time, arrival_time: f.arrival_time, aircraft: f.aircraft,
        base_price: f.base_price, stops: f.stops, stop_airport: f.stop_airport,
        rating: f.rating, rating_count: f.rating_count, on_time_pct: f.on_time_pct,
        flight_number: f.flight_number || deriveFlightNumber(f.airline, f.id),
        flight_instance_id: inst.id, travel_date: date,
        available_seats: a.available, total_seats: a.capacity,
        seats_economy: a.byCabin.economy, seats_premium_economy: a.byCabin.premium_economy,
        seats_business: a.byCabin.business, seats_first: a.byCabin.first,
        ...(await (async () => { const fare = await priceFor(f.base_price, a, date, f.id); return { final_price: fare, tax_amount: taxFor(fare) } })()),
        why: await whyFor(f.base_price, a, date, f.id),
        fee_amount: inst.fee_amount, gate: inst.gate, status: inst.status,
        duration: `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`, duration_minutes: mins,
      })
    }
    if (!list.length) return []

    const score = (x: (typeof list)[number]) => x.final_price * 0.7 + x.duration_minutes * 0.3
    const ranked = [...list].sort((x, y) => score(x) - score(y))
    // Each tag goes to exactly one flight, and only when it actually sets that flight apart.
    const cheapestId = [...list].sort((x, y) => x.final_price - y.final_price || x.duration_minutes - y.duration_minutes)[0].id
    const fastest = Math.min(...list.map((x) => x.duration_minutes))
    const fastestAll = list.filter((x) => x.duration_minutes === fastest)
    const topRating = Math.max(...list.map((x) => Number(x.rating) || 0))
    const topAll = list.filter((x) => (Number(x.rating) || 0) === topRating)
    return (
      ranked.map((x, i) => {
        const tags: string[] = []
        if (i === 0) tags.push("Best")
        if (x.id === cheapestId && list.length > 1) tags.push("Cheapest")
        if (fastestAll.length === 1 && x.id === fastestAll[0].id && list.length > 1) tags.push("Fastest")
        if (topAll.length === 1 && topRating > 0 && x.id === topAll[0].id && list.length > 1) tags.push("Top rated")
        return { ...x, tags: tags.length ? tags : ["Recommended"] }
      })
    )
}
