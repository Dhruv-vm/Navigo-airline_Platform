// lib/pricing.ts
//
// Dynamic pricing engine for flight instances.
//
// final_price = base_price × demand_factor × days_factor × dow_factor × jitter_factor
//
// Each factor is a multiplier centered around 1.0, then the combined
// multiplier is clamped to a sane range so prices never spike or crash
// unrealistically. This is intentionally a pure function (no DB/network
// calls) so it's easy to unit test and easy to reuse once per-cabin-class
// seat buckets (economy/business/first) replace the current single
// `available_seats` column — at that point this same function can just be
// called once per cabin with that cabin's own seats + base price.

export const TOTAL_SEATS = 180 // constant cabin capacity until a real column exists

export type PricingInput = {
  basePrice: number
  availableSeats: number
  totalSeats?: number
  travelDate: string // "YYYY-MM-DD"
  today?: Date // injectable for testing; defaults to now
  minMultiplier?: number // set from the admin console
  maxMultiplier?: number
  seed?: string // usually the flight id, so each flight gets its own small, stable variation
}

export type PricingBreakdown = {
  finalPrice: number
  basePrice: number
  demandFactor: number
  daysFactor: number
  dowFactor: number
  jitterFactor: number
  combinedMultiplier: number
  occupancyPct: number // 0–100, how full the flight is
  daysUntilDeparture: number
}

// --- individual factor calculations -----------------------------------

// Fuller flights cost more. Scales from ~0.9 (mostly empty) to ~1.45
// (nearly sold out), with a steep ramp in the last 10% of seats — that's
// the "few seats left, price is climbing fast" feeling.
function getDemandFactor(availableSeats: number, totalSeats: number): number {
  const occupancy = clamp(1 - availableSeats / totalSeats, 0, 1)

  if (occupancy < 0.5) return 0.9 + occupancy * 0.2 // 0.90 → 1.00
  if (occupancy < 0.85) return 1.0 + (occupancy - 0.5) * 0.571 // 1.00 → 1.20
  return 1.2 + (occupancy - 0.85) * 1.667 // 1.20 → 1.45 as it nears full
}

// Classic "book early, save money" curve. Far out = cheaper, last few
// days = noticeably pricier, same-day = most expensive.
export function getDaysFactor(daysUntilDeparture: number): number {
  if (daysUntilDeparture <= 0) return 1.6
  if (daysUntilDeparture <= 2) return 1.45
  if (daysUntilDeparture <= 5) return 1.25
  if (daysUntilDeparture <= 10) return 1.1
  if (daysUntilDeparture <= 21) return 1.0
  if (daysUntilDeparture <= 45) return 0.92
  return 0.85 // booked far in advance
}

// Friday/Sunday (peak leisure + return-to-work travel) cost a bit more;
// midweek is cheapest.
export function getDowFactor(dateStr: string): number {
  const clean = (dateStr || "").slice(0, 10)
  const [y, m, d] = clean.split("-").map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  const dow = isNaN(date.getTime()) ? 0 : date.getDay() // 0 = Sun ... 6 = Sat

  const factorsByDow: Record<number, number> = {
    0: 1.12, // Sunday
    1: 0.95, // Monday
    2: 0.92, // Tuesday
    3: 0.92, // Wednesday
    4: 0.98, // Thursday
    5: 1.15, // Friday
    6: 1.05, // Saturday
  }

  return factorsByDow[dow] ?? 1.0
}

// Small deterministic-ish wobble so prices don't feel robotic. Seeded
// from the date + seats so the SAME flight instance returns the SAME
// jitter on every request (no flickering price between page reloads),
// while still varying across instances/dates.
function getJitterFactor(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i)
    hash |= 0
  }
  const normalized = (Math.abs(hash) % 1000) / 1000 // 0..1
  return 0.97 + normalized * 0.06 // 0.97 → 1.03
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function daysBetween(today: Date, travelDateStr: string): number {
  const clean = (travelDateStr || "").slice(0, 10)
  const [y, m, d] = clean.split("-").map(Number)
  const travel = new Date(y, (m || 1) - 1, d || 1)

  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const diffMs = travel.getTime() - todayMidnight.getTime()
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24))
  return isNaN(days) ? 14 : days
}

// --- public entry point -------------------------------------------------

export function computeDynamicPrice(input: PricingInput): PricingBreakdown {
  const totalSeats = input.totalSeats ?? TOTAL_SEATS
  const availableSeats = clamp(input.availableSeats, 0, totalSeats)
  const today = input.today ?? new Date()

  const daysUntilDeparture = daysBetween(today, input.travelDate)
  const occupancyPct = Math.round((1 - availableSeats / totalSeats) * 100)

  const demandFactor = getDemandFactor(availableSeats, totalSeats)
  const daysFactor = getDaysFactor(daysUntilDeparture)
  const dowFactor = getDowFactor(input.travelDate)
  // Seeded by flight and date only, so selling a seat can never nudge a fare down.
  const jitterFactor = getJitterFactor(`${input.seed ?? ""}-${input.travelDate}`)

  // Clamp the COMBINED multiplier (not each factor individually) so the
  // worst-case stacking (full flight + last-minute + Friday + jitter high)
  // still lands in a believable range — roughly 0.8x to 2.0x base price.
  const rawMultiplier = demandFactor * daysFactor * dowFactor * jitterFactor
  const combinedMultiplier = clamp(rawMultiplier, input.minMultiplier ?? 0.8, input.maxMultiplier ?? 2.0)

  const finalPrice = Math.round((input.basePrice * combinedMultiplier) / 10) * 10 // round to nearest ₹10

  return {
    finalPrice,
    basePrice: input.basePrice,
    demandFactor,
    daysFactor,
    dowFactor,
    jitterFactor,
    combinedMultiplier,
    occupancyPct,
    daysUntilDeparture,
  }
}
/**
 * Price of a seat upgrade in one cabin, from how full that cabin is.
 * Flat until the cabin is half full, then rising to +50% as it fills. Standard economy seats are included (₹0).
 */
export function cabinSeatPrice(base: number, available: number, total: number): number {
  if (base <= 0 || total <= 0) return 0
  const occ = clamp(1 - available / total, 0, 1)
  const mult = occ < 0.5 ? 1 : 1 + (occ - 0.5)
  return Math.round((base * mult) / 50) * 50
}

export type PriceWhy = {
  reasons: { label: string; pct: number }[]
  seatsLeft: number
  stepUp: { inDays: number; pct: number } | null
}

const pctOf = (f: number) => Math.round((f - 1) * 100)
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

/** Plain-language reasons behind a fare, plus when the booking-window step next pushes it up. */
export function explainPrice(b: PricingBreakdown, travelDate: string, seatsLeft: number): PriceWhy {
  const d = b.daysUntilDeparture
  const dow = new Date(`${travelDate.slice(0, 10)}T00:00:00`).getDay()
  const reasons = [
    { label: b.occupancyPct >= 50 ? `${b.occupancyPct}% of seats sold` : "Plenty of seats left", pct: pctOf(b.demandFactor) },
    { label: d > 45 ? "Booked well ahead" : d > 21 ? "Booked 3+ weeks ahead" : d > 10 ? `${d} days to go` : d > 0 ? `Only ${d} day${d === 1 ? "" : "s"} to go` : "Flying today", pct: pctOf(b.daysFactor) },
    { label: `${DOW[dow] ?? "Day"} departure`, pct: pctOf(b.dowFactor) },
  ]
  // Booking-window steps: 45 → 21 → 10 → 5 → 2 → 0 days out.
  const steps = [45, 21, 10, 5, 2, 0]
  const next = steps.find((s) => s < d)
  let stepUp: PriceWhy["stepUp"] = null
  if (next !== undefined) {
    const now = getDaysFactor(d), after = getDaysFactor(next)
    const inDays = d - next
    if (after > now && inDays <= 14) stepUp = { inDays, pct: Math.round((after / now - 1) * 100) }
  }
  return { reasons, seatsLeft, stepUp }
}
