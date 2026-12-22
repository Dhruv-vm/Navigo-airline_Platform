// Single source of truth for cabin layouts, capacity, seat prices, baggage and seat numbering.

/** Bags included in every fare. Shown on results, extras and by NaviBot. */
export const BAGGAGE = { cabinKg: 7, checkInKg: 15 }
export type CabinClass = "economy" | "premium_economy" | "business" | "first"
export const CABIN_ORDER: CabinClass[] = ["economy", "premium_economy", "business", "first"]
export const CABIN_LABEL: Record<CabinClass, string> = {
  economy: "Economy", premium_economy: "Premium Economy", business: "Business", first: "First Class",
}

// Every cabin total is a whole number of rows for its layout (e.g. 3-3 economy = 6 seats a row), so no row is half-built.
type Config = Record<CabinClass, { layout: string; total: number; price: number }>

const A320: Config = {
  economy: { layout: "3-3", total: 144, price: 0 },
  premium_economy: { layout: "2-2", total: 20, price: 4500 },
  business: { layout: "2-2", total: 12, price: 9500 },
  first: { layout: "1-1", total: 6, price: 20000 },
}
const A380: Config = {
  economy: { layout: "3-4-3", total: 400, price: 0 },
  premium_economy: { layout: "2-4-2", total: 56, price: 6000 },
  business: { layout: "1-2-1", total: 76, price: 12000 },
  first: { layout: "1-1-1", total: 15, price: 28000 },
}
const B777: Config = {
  economy: { layout: "3-4-3", total: 310, price: 0 },
  premium_economy: { layout: "2-4-2", total: 24, price: 6000 },
  business: { layout: "2-3-2", total: 42, price: 12000 },
  first: { layout: "1-2-1", total: 8, price: 28000 },
}
const B787: Config = {
  economy: { layout: "3-3-3", total: 216, price: 0 },
  premium_economy: { layout: "2-3-2", total: 21, price: 6000 },
  business: { layout: "1-2-1", total: 16, price: 12000 },
  first: { layout: "1-1-1", total: 6, price: 28000 },
}

/** Lowest seat price per cabin across every aircraft type. */
export function seatPriceFrom(): Record<CabinClass, number> {
  const all = [A320, A380, B777, B787]
  return Object.fromEntries(CABIN_ORDER.map((c) => [c, Math.min(...all.map((x) => x[c].price))])) as Record<CabinClass, number>
}

export function aircraftConfig(aircraft?: string | null): Config {
  const a = aircraft || ""
  if (a.includes("380")) return A380
  if (a.includes("777")) return B777
  if (a.includes("787")) return B787
  return A320
}

export type InstanceSeats = {
  seats_economy: number; seats_premium_economy: number; seats_business: number; seats_first: number
}

/** Cabin capacity columns for a new flight instance of this aircraft. */
export function defaultCapacity(aircraft?: string | null): InstanceSeats {
  const c = aircraftConfig(aircraft)
  return {
    seats_economy: c.economy.total, seats_premium_economy: c.premium_economy.total,
    seats_business: c.business.total, seats_first: c.first.total,
  }
}

export const capacityOf = (i: InstanceSeats) =>
  Number(i.seats_economy) + Number(i.seats_premium_economy) + Number(i.seats_business) + Number(i.seats_first)

export type SeatDef = {
  id: string; seatNumber: string; row: number; col: string; cabinClass: CabinClass
  price: number; isWindow: boolean; isAisle: boolean
}

/** Every physical seat on a flight instance, economy rows first, numbered continuously. */
export function buildSeats(aircraft: string | null | undefined, instance: InstanceSeats): SeatDef[] {
  const config = aircraftConfig(aircraft)
  const totals: Record<CabinClass, number> = {
    economy: Number(instance.seats_economy), premium_economy: Number(instance.seats_premium_economy),
    business: Number(instance.seats_business), first: Number(instance.seats_first),
  }
  const seats: SeatDef[] = []
  let row = 0
  for (const cabin of CABIN_ORDER) {
    const groups = config[cabin].layout.split("-").map(Number)
    const perRow = groups.reduce((a, b) => a + b, 0)
    const aisleAfter = new Set<number>()
    groups.slice(0, -1).reduce((sum, g) => { aisleAfter.add(sum + g - 1); return sum + g }, 0)
    const total = Math.max(0, totals[cabin] || 0)
    for (let i = 0; i < total; i++) {
      const c = i % perRow
      if (c === 0) row++
      const col = "ABCDEFGHIJKL"[c]
      seats.push({
        id: `${cabin}-${row}${col}`, seatNumber: `${row}${col}`, row, col, cabinClass: cabin,
        price: config[cabin].price, isWindow: c === 0 || c === perRow - 1, isAisle: aisleAfter.has(c),
      })
    }
  }
  return seats
}
