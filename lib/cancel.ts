// Traveller self-service cancellation: the refund quote and the rules behind it, all on the server.
import type { PoolClient } from "pg"
import { query } from "@/lib/db"
import { ensurePoints } from "@/lib/points"

/** Fee per traveller per flight not yet flown (infants travel free, so they're not charged). */
export const CANCEL_FEE = 3000
/** Free cancellation: booked within the last 24 hours, and departure more than 7 days away. */
export const FREE_WINDOW_HOURS = 24
export const FREE_MIN_DAYS_OUT = 7
/** Online cancellation closes this long before departure. */
export const CUTOFF_HOURS = 2

export type Leg = { instanceId: string; flightNumber: string; origin: string; destination: string; departsAt: number; fare: number }
export type CancelQuote =
  | { ok: true; paid: number; fee: number; refund: number; free: boolean; legs: { flightNumber: string; route: string; fee: number }[]; pointsBack: number; pointsTaken: number }
  | { ok: false; reason: string }

type BookingRow = {
  id: string; user_id: string | null; status: string; paid_amount: number | null; total_price: number; base_fare: number; created_at: string
  depart_flight_instance_id: string; return_flight_instance_id: string | null; points_redeemed: number; points_earned: number
}

/** Departure as epoch ms; times are local Indian time (IST, UTC+5:30). */
const departs = (date: string, time: string) => Date.parse(`${String(date).slice(0, 10)}T${String(time).slice(0, 5)}:00+05:30`)

async function legsOf(b: BookingRow): Promise<Leg[]> {
  const ids = [b.depart_flight_instance_id, b.return_flight_instance_id].filter(Boolean) as string[]
  const rows = await query<{ id: string; travel_date: string; departure_time: string; flight_number: string; origin: string; destination: string }>(
    `select i.id, i.travel_date::text, f.departure_time::text, f.flight_number, f.origin, f.destination
     from flight_instances i join flights f on f.id = i.flight_id where i.id = any($1::text[])`, [ids])
  const fareEach = Number(b.base_fare || 0) / Math.max(1, ids.length)
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean).map((r) => ({
    instanceId: r!.id, flightNumber: r!.flight_number, origin: r!.origin, destination: r!.destination, departsAt: departs(r!.travel_date, r!.departure_time), fare: fareEach,
  }))
}

export async function loadBooking(bookingId: string) {
  await ensurePoints()
  const [b] = await query<BookingRow>(
    `select id, user_id, status, paid_amount, total_price, base_fare, created_at, depart_flight_instance_id, return_flight_instance_id, points_redeemed, points_earned
     from bookings where id = $1`, [bookingId])
  return b ?? null
}

/** What cancelling now would refund, or why it can't be done online. */
export async function quoteCancel(b: BookingRow, now = Date.now()): Promise<CancelQuote> {
  if (b.status !== "confirmed") return { ok: false, reason: b.status === "cancelled" || b.status === "refunded" ? "This booking is already cancelled." : "Only paid bookings can be cancelled." }
  const [{ boarded }] = await query<{ boarded: number }>("select count(*)::int boarded from smart_checkins where booking_id = $1 and status = 'boarded'", [b.id])
  if (boarded > 0) return { ok: false, reason: "Someone on this booking has already boarded, so it can't be cancelled online." }
  const legs = await legsOf(b)
  const ahead = legs.filter((l) => l.departsAt > now)
  if (!ahead.length) return { ok: false, reason: "These flights have already left." }
  if (ahead[0].departsAt - now < CUTOFF_HOURS * 3_600_000) return { ok: false, reason: `Online cancellation closes ${CUTOFF_HOURS} hours before departure. Please speak to the airline desk.` }

  const [{ payers }] = await query<{ payers: number }>("select count(*)::int payers from booking_passengers where booking_id = $1 and coalesce(passenger_type, 'adult') <> 'infant'", [b.id])
  const free = now - Date.parse(b.created_at) < FREE_WINDOW_HOURS * 3_600_000 && ahead[0].departsAt - now > FREE_MIN_DAYS_OUT * 86_400_000
  const perLeg = ahead.map((l) => ({ flightNumber: l.flightNumber, route: `${l.origin} to ${l.destination}`, fee: free ? 0 : Math.min(CANCEL_FEE * Math.max(1, payers), Math.round(l.fare)) }))
  const paid = Number(b.paid_amount ?? b.total_price ?? 0)
  // A leg already flown isn't refunded: its share of the fare is kept.
  const flown = legs.length - ahead.length
  const flownShare = flown ? Math.round((paid * flown) / legs.length) : 0
  const fee = perLeg.reduce((n, l) => n + l.fee, 0)
  return { ok: true, paid, fee, refund: Math.max(0, paid - flownShare - fee), free, legs: perLeg, pointsBack: Number(b.points_redeemed || 0), pointsTaken: Number(b.points_earned || 0) }
}

/** Marks the booking cancelled, frees seats and passes. Finance pays the refund from the admin console. */
export async function applyCancel(c: PoolClient, bookingId: string, q: Extract<CancelQuote, { ok: true }>) {
  const updated = await c.query(
    `update bookings set status = 'cancelled', cancelled_at = now(), cancellation_fee = $2, refund_amount = $3, updated_at = now()
     where id = $1 and status = 'confirmed' returning id`, [bookingId, q.fee, q.refund])
  if (!updated.rowCount) return false
  await c.query("update smart_checkins set status = 'cancelled', face_descriptor_enc = null, updated_at = now() where booking_id = $1 and status = 'registered'", [bookingId])
  return true
}
