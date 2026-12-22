// Flight dates, live seat availability and fares.
import { query } from "@/lib/db"
import { CABIN_ORDER, buildSeats, capacityOf, defaultCapacity, type CabinClass, type InstanceSeats } from "@/lib/cabins"
import { cabinSeatPrice, computeDynamicPrice, explainPrice } from "@/lib/pricing"
import { getSettings } from "@/lib/settings"
import { dateIST } from "@/lib/flight-utils"
import { schemaReady } from "@/lib/migrate"
import { background } from "@/lib/background"

export const FEE_AMOUNT = 450
export const taxFor = (basePrice: number) => Math.round(basePrice * 0.12)
export const MAX_DAYS_AHEAD = 330

export type Availability = { available: number; capacity: number; byCabin: Record<CabinClass, number> }
type InstanceLike = InstanceSeats & { id: string; aircraft?: string | null }

/** Runs on the caller's transaction when given one, so a transaction never waits on a second pool connection. */
type Exec = { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }

export async function getAvailability(instances: InstanceLike[], c?: Exec): Promise<Map<string, Availability>> {
  const out = new Map<string, Availability>()
  if (!instances.length) return out
  const sql = "select flight_instance_id, seat_number from seats_taken where flight_instance_id = any($1)"
  const ids = [instances.map((i) => i.id)]
  const taken = (c ? (await c.query(sql, ids)).rows : await query(sql, ids)) as { flight_instance_id: string; seat_number: string }[]
  const takenBy = new Map<string, string[]>()
  for (const t of taken) takenBy.set(t.flight_instance_id, [...(takenBy.get(t.flight_instance_id) ?? []), t.seat_number])

  for (const i of instances) {
    const byCabin = Object.fromEntries(CABIN_ORDER.map((c) => [c, Number(i[`seats_${c}`])])) as Record<CabinClass, number>
    const mine = takenBy.get(i.id)
    if (mine) {
      const cabinOf = new Map(buildSeats(i.aircraft, i).map((s) => [s.seatNumber, s.cabinClass]))
      for (const seat of mine) {
        const cabin = cabinOf.get(seat)
        if (cabin) byCabin[cabin]--
      }
    }
    out.set(i.id, { byCabin, capacity: capacityOf(i), available: CABIN_ORDER.reduce((n, c) => n + Math.max(0, byCabin[c]), 0) })
  }
  return out
}

type FlightLike = { id: string; aircraft: string | null; base_price: number }

/** Creates the date rows for these flights if they don't exist yet. Safe under concurrent searches. */
export async function ensureInstances(flights: FlightLike[], date: string) {
  if (!flights.length) return
  const rows = flights.map((f) => ({
    flight_id: f.id, travel_date: date, ...defaultCapacity(f.aircraft),
    tax_amount: taxFor(f.base_price), fee_amount: FEE_AMOUNT,
    gate: `G${([...f.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 24) + 1}`,
  }))
  await query(
    `insert into flight_instances (flight_id, travel_date, seats_economy, seats_premium_economy, seats_business, seats_first, tax_amount, fee_amount, gate)
     select flight_id, travel_date, seats_economy, seats_premium_economy, seats_business, seats_first, tax_amount, fee_amount, gate
     from jsonb_to_recordset($1::jsonb) as r(flight_id text, travel_date date, seats_economy int, seats_premium_economy int,
       seats_business int, seats_first int, tax_amount numeric, fee_amount numeric, gate text)
     on conflict (flight_id, travel_date) do nothing`,
    [JSON.stringify(rows)]
  )
}

export async function priceFor(basePrice: number, a: { available: number; capacity: number }, travelDate: string, seed?: string): Promise<number> {
  const s = await getSettings()
  return computeDynamicPrice({
    basePrice, availableSeats: a.available, totalSeats: a.capacity, travelDate, seed,
    minMultiplier: s.pricingMin, maxMultiplier: s.pricingMax,
  }).finalPrice
}

/** Why a flight date costs what it does (same inputs as priceFor). */
export async function whyFor(basePrice: number, a: { available: number; capacity: number }, travelDate: string, seed?: string) {
  const s = await getSettings()
  const b = computeDynamicPrice({
    basePrice, availableSeats: a.available, totalSeats: a.capacity, travelDate, seed,
    minMultiplier: s.pricingMin, maxMultiplier: s.pricingMax,
  })
  return explainPrice(b, travelDate, a.available)
}

/** The live fare for one flight date, worked out on the server exactly as search shows it. */
export async function liveFare(instanceId: string): Promise<{ final_price: number; tax_amount: number; fee_amount: number } | null> {
  const [inst] = await query<InstanceSeats & { id: string; flight_id: string; travel_date: string; base_price: number; aircraft: string; tax_amount: number | null; fee_amount: number | null }>(
    `select i.*, f.base_price, f.aircraft from flight_instances i join flights f on f.id = i.flight_id where i.id = $1`, [instanceId])
  if (!inst) return null
  const a = (await getAvailability([inst as never])).get(inst.id)
  if (!a) return null
  const date = String(inst.travel_date).slice(0, 10)
  const fare = await priceFor(inst.base_price, a, date, inst.flight_id)
  return { final_price: fare, tax_amount: taxFor(fare), fee_amount: Number(inst.fee_amount ?? FEE_AMOUNT) }
}

/** Live seat prices for one flight date: upgrades follow how full each cabin is. */
export async function livePricedSeats(instance: InstanceSeats & { id: string; aircraft?: string | null }, c?: Exec) {
  const a = (await getAvailability([instance as never], c)).get(instance.id)
  const seats = buildSeats(instance.aircraft, instance)
  const totals = Object.fromEntries(CABIN_ORDER.map((c) => [c, Number(instance[`seats_${c}`])])) as Record<CabinClass, number>
  const price = Object.fromEntries(CABIN_ORDER.map((c) => {
    const base = seats.find((s) => s.cabinClass === c)?.price ?? 0
    return [c, cabinSeatPrice(base, a?.byCabin[c] ?? totals[c], totals[c])]
  })) as Record<CabinClass, number>
  return seats.map((s) => ({ ...s, price: price[s.cabinClass] }))
}

export type DayFare = { date: string; price: number | null }

/** Lowest all-in fare (fare + tax + fee) per day for a route. Read-only: never creates dates. */
export async function lowestFares(origin: string, destination: string, days: number, from = dateIST()): Promise<DayFare[]> {
  const fares = await lowestFaresRaw(origin, destination, days, from)
  background("fare history", () => recordFareHistory(`${origin}-${destination}`, fares))
  return fares
}

async function lowestFaresRaw(origin: string, destination: string, days: number, from: string): Promise<DayFare[]> {
  const flights = await query<{ id: string; aircraft: string; base_price: number }>(
    "select id, aircraft, base_price from flights where origin = $1 and destination = $2 and active", [origin, destination]
  )
  const start = Date.parse(`${from}T00:00:00Z`)
  const dates = Array.from({ length: days }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10))
  if (!flights.length) return dates.map((date) => ({ date, price: null }))

  const instances = await query(
    `select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id
     where f.id = any($1) and i.travel_date between $2 and $3`,
    [flights.map((f) => f.id), dates[0], dates[dates.length - 1]]
  )
  const avail = await getAvailability(instances as InstanceLike[])
  const byKey = new Map(instances.map((i) => [`${i.flight_id}|${i.travel_date}`, i]))

  return Promise.all(
    dates.map(async (date) => {
      const prices: number[] = []
      for (const f of flights) {
        const inst = byKey.get(`${f.id}|${date}`)
        if (inst?.status === "CANCELLED") continue
        const cap = capacityOf(defaultCapacity(f.aircraft))
        const a = inst ? avail.get(inst.id)! : { available: cap, capacity: cap }
        if (a.available <= 0) continue
        const fare = await priceFor(f.base_price, a, date, f.id)
        prices.push(fare + taxFor(fare) + (inst?.fee_amount ?? FEE_AMOUNT))
      }
      return { date, price: prices.length ? Math.min(...prices) : null }
    })
  )
}

// --- Fare history ------------------------------------------------------------
// One row per route, travel date and day observed: the lowest all-in fare seen that day.
// Written lazily whenever fares for a route are worked out, so history builds up from real traffic.
const ensureFareHistory = () => schemaReady()

/** Keeps the lowest fare seen today for each travel date. Never throws: history is a nice-to-have. */
export async function recordFareHistory(route: string, fares: DayFare[]) {
  const rows = fares.filter((f) => f.price != null)
  if (!rows.length) return
  try {
    await ensureFareHistory()
    await query(
      `insert into fare_history (route, travel_date, observed_on, price)
       select $1, r.date, $2::date, r.price from jsonb_to_recordset($3::jsonb) as r(date date, price numeric)
       on conflict (route, travel_date, observed_on) do update set price = least(fare_history.price, excluded.price)`,
      [route, dateIST(), JSON.stringify(rows)]
    )
  } catch (e) {
    console.error("Fare history write failed:", e)
  }
}

/** Lowest fare observed per day for a route's travel dates, newest observations first. */
export async function fareHistory(route: string, sinceDays = 30) {
  await ensureFareHistory()
  return query<{ observed_on: string; travel_date: string; price: number }>(
    `select observed_on, travel_date, price from fare_history where route = $1 and observed_on >= $2 order by observed_on, travel_date`,
    [route, dateIST(-sinceDays)]
  )
}

export type BoardRow = {
  instanceId: string | null; flightId: string; flightNumber: string | null; airline: string; route: string; date: string
  sold: number; capacity: number; base: number; demand: number; days: number; weekday: number; variation: number
  multiplier: number; fare: number; allIn: number; atLimit: "min" | "max" | null; seatPrices: Record<CabinClass, number>
}

/** Every flight's live fare for the next `days` days, with each factor. Read-only: never creates dates. */
export async function fareBoard(opts: { days?: number; origin?: string; from?: string } = {}): Promise<BoardRow[]> {
  const days = Math.min(14, Math.max(1, opts.days ?? 7))
  const from = opts.from ?? dateIST()
  const flights = await query<{ id: string; aircraft: string; base_price: number; airline: string; flight_number: string | null; origin: string; destination: string }>(
    `select id, aircraft, base_price, airline, flight_number, origin, destination from flights where active ${opts.origin ? "and origin = $1" : ""} order by origin, destination, departure_time`,
    opts.origin ? [opts.origin] : []
  )
  if (!flights.length) return []
  const start = Date.parse(`${from}T00:00:00Z`)
  const dates = Array.from({ length: days }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10))
  const instances = await query(
    `select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id where f.id = any($1) and i.travel_date between $2 and $3`,
    [flights.map((f) => f.id), dates[0], dates[dates.length - 1]]
  )
  const avail = await getAvailability(instances as InstanceLike[])
  const byKey = new Map(instances.map((i) => [`${i.flight_id}|${i.travel_date}`, i]))
  const s = await getSettings()
  const out: BoardRow[] = []
  for (const date of dates) for (const f of flights) {
    const inst = byKey.get(`${f.id}|${date}`)
    if (inst?.status === "CANCELLED") continue
    const caps = inst ? (inst as InstanceSeats) : defaultCapacity(f.aircraft)
    const a = inst ? avail.get(inst.id)! : { available: capacityOf(caps), capacity: capacityOf(caps), byCabin: Object.fromEntries(CABIN_ORDER.map((c) => [c, Number(caps[`seats_${c}`])])) as Record<CabinClass, number> }
    const b = computeDynamicPrice({ basePrice: f.base_price, availableSeats: a.available, totalSeats: a.capacity, travelDate: date, seed: f.id, minMultiplier: s.pricingMin, maxMultiplier: s.pricingMax })
    const seats = buildSeats(f.aircraft, caps)
    const seatPrices = Object.fromEntries(CABIN_ORDER.map((c) => [c, cabinSeatPrice(seats.find((x) => x.cabinClass === c)?.price ?? 0, a.byCabin[c], Number(caps[`seats_${c}`]))])) as Record<CabinClass, number>
    const raw = b.demandFactor * b.daysFactor * b.dowFactor * b.jitterFactor
    out.push({
      instanceId: inst?.id ?? null, flightId: f.id, flightNumber: f.flight_number, airline: f.airline, route: `${f.origin} → ${f.destination}`, date,
      sold: a.capacity - a.available, capacity: a.capacity, base: f.base_price, demand: b.demandFactor, days: b.daysFactor, weekday: b.dowFactor, variation: b.jitterFactor,
      multiplier: b.combinedMultiplier, fare: b.finalPrice, allIn: b.finalPrice + taxFor(b.finalPrice) + Number(inst?.fee_amount ?? FEE_AMOUNT),
      atLimit: raw > s.pricingMax ? "max" : raw < s.pricingMin ? "min" : null, seatPrices,
    })
  }
  return out
}
