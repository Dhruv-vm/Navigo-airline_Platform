import { query } from "@/lib/db"
import { lowestFares } from "@/lib/inventory"
import { cityName } from "@/lib/airports"
import { dateIST } from "@/lib/flight-utils"

export type Deal = { origin: string; destination: string; city: string; date: string; price: number; flights: number }

/** Every destination from one city with its cheapest all-in fare over the next few weeks, cheapest first. */
export async function cheapestFrom(origin: string, days = 21): Promise<Deal[]> {
  const dests = await query<{ destination: string; n: number }>("select destination, count(*)::int n from flights where origin = $1 and active group by 1", [origin])
  const found = await Promise.all(dests.map(async ({ destination, n }) => {
    const fares = (await lowestFares(origin, destination, days, dateIST(1))).filter((f) => f.price !== null)
    if (!fares.length) return null
    const best = fares.reduce((a, b) => (b.price! < a.price! ? b : a))
    return { origin, destination, city: cityName(destination), date: best.date, price: best.price!, flights: n }
  }))
  return found.filter((d): d is Deal => !!d).sort((a, b) => a.price - b.price)
}
