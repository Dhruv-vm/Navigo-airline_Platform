// Helpers shared by the browser and the server.

const AIRLINE_PREFIX: [string, string][] = [
  ["indigo", "6E"], ["air india", "AI"], ["vistara", "UK"], ["emirates", "EK"],
  ["akasa", "QP"], ["qatar", "QR"], ["japan", "JL"], ["singapore", "SQ"],
]

/** Stable flight number such as "6E-485", used when a flight row has none stored. */
export function deriveFlightNumber(airline: string, id: string): string {
  let hash = 0
  for (let i = 0; i < (id || "").length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i)
    hash |= 0
  }
  const a = (airline || "").toLowerCase()
  const prefix = AIRLINE_PREFIX.find(([name]) => a.includes(name))?.[1] ?? "NVG"
  return `${prefix}-${100 + (Math.abs(hash) % 899)}`
}

/** Calendar date in India, offset by n days, as "YYYY-MM-DD". */
export function dateIST(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
}

export const formatTime = (t?: string | null) => {
  if (!t) return "--:--"
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

export const formatDate = (d?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => {
  if (!d) return "—"
  const [y, m, day] = d.slice(0, 10).split("-").map(Number)
  return new Date(y, m - 1, day).toLocaleDateString("en-IN", opts)
}

export const inr = (n: number | null | undefined) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`

type Fared = { final_price: number; tax_amount?: number; fee_amount?: number }
/** Taxes and fees for one adult on one flight. The same numbers are used from search to payment. */
export const taxesFor = (f: Fared) => (f.tax_amount === undefined ? Math.round(f.final_price * 0.19) : Number(f.tax_amount) + Number(f.fee_amount ?? 0))
export const allIn = (f: Fared) => f.final_price + taxesFor(f)
/** Base fare and taxes for a whole trip, for every traveller. */
/** Infants (under 2) fly on an adult's lap: a flat fare per flight, no seat, no tax. Same number as the server. */
export const INFANT_FARE = 1500

/** `travellers` are the seated ones (adults and children, same fare); infants pay INFANT_FARE per flight. */
export const tripFare = (flights: (Fared | null | undefined)[], travellers: number, infants = 0) => {
  const list = flights.filter((f): f is Fared => !!f)
  const infantBase = INFANT_FARE * list.length * Math.max(0, infants)
  const base = list.reduce((s, f) => s + f.final_price, 0) * travellers + infantBase
  const taxes = list.reduce((s, f) => s + taxesFor(f), 0) * travellers
  return { base, taxes, total: base + taxes, infantBase }
}

/** "2 adults, 1 child, 1 infant" from the seated count, children among them, and infants. */
export function travellersLabel(seated: number, children = 0, infants = 0) {
  const adults = Math.max(1, seated - children)
  const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "")
  return [part(adults, "adult", "adults"), part(children, "child", "children"), part(infants, "infant", "infants")].filter(Boolean).join(", ")
}

/** Current time for event handlers and timers, never during render. */
export const timestamp = () => Date.now()
