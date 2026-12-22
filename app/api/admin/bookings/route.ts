import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { deriveFlightNumber } from "@/lib/flight-utils"

const leg = (alias: string) => `(select jsonb_build_object('id', i.id, 'airline', f.airline, 'flightId', f.id, 'flightNumber', f.flight_number,
  'origin', f.origin, 'destination', f.destination, 'travelDate', i.travel_date, 'departureTime', f.departure_time, 'arrivalTime', f.arrival_time, 'gate', i.gate, 'status', i.status)
  from flight_instances i join flights f on f.id = i.flight_id where i.id = b.${alias})`

// GET ?status=&q=&page= ; drafts (unfinished checkouts) are hidden unless status=draft
export const GET = adminRoute("bookings", async (req) => {
  const p = new URL(req.url).searchParams
  const size = 25
  const page = Math.max(1, Number(p.get("page")) || 1)
  const status = p.get("status")
  const q = (p.get("q") || "").trim().slice(0, 60)
  const args = [status && status !== "ALL" ? status : null, q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null]
  const where = `($1::text is null and b.status <> 'draft' or b.status = $1) and ($2::text is null or b.pnr ilike $2 or b.contact_email ilike $2
      or exists (select 1 from booking_passengers x where x.booking_id = b.id and (x.first_name || ' ' || x.last_name) ilike $2))`
  const [rows, [{ n }]] = await Promise.all([
    query(
      `select b.*, ${leg("depart_flight_instance_id")} depart, ${leg("return_flight_instance_id")} ret,
         (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', concat_ws(' ', x.title, x.first_name, x.last_name), 'type', x.passenger_type, 'primary', x.is_primary_contact,
            'seats', (select coalesce(jsonb_agg(jsonb_build_object('seat', s.seat_number, 'cabin', s.cabin_class, 'leg', s.flight_instance_id)), '[]') from booking_seats s where s.passenger_id = x.id),
            'checkins', (select coalesce(jsonb_agg(jsonb_build_object('leg', c.flight_instance_id, 'method', c.method, 'status', c.status)), '[]') from smart_checkins c where c.passenger_id = x.id)
          ) order by x.passenger_index), '[]') from booking_passengers x where x.booking_id = b.id) passengers,
         (select coalesce(jsonb_agg(jsonb_build_object('title', a.title, 'variant', a.variant, 'price', a.price)), '[]') from booking_addons a where a.booking_id = b.id) addons
       from bookings b where ${where} order by coalesce(b.paid_at, b.created_at) desc limit ${size} offset ${(page - 1) * size}`, args),
    query<{ n: number }>(`select count(*)::int n from bookings b where ${where}`, args),
  ])
  const num = (l: { flightNumber?: string; airline: string; flightId: string } | null) => l && { ...l, flightNumber: l.flightNumber || deriveFlightNumber(l.airline, l.flightId) }
  return NextResponse.json({
    total: n, page, pages: Math.max(1, Math.ceil(n / size)),
    bookings: rows.map((b) => ({
      id: b.id, pnr: b.pnr, status: b.status, email: b.contact_email, mobile: b.contact_mobile, passengerCount: b.passenger_count,
      baseFare: b.base_fare, taxesAndFees: b.taxes_and_fees, seatPrice: b.seat_selection_price, totalPaid: b.paid_amount, paymentMethod: b.payment_method,
      paidAt: b.paid_at, createdAt: b.created_at, legs: [num(b.depart), num(b.ret)].filter(Boolean), passengers: b.passengers, addons: b.addons,
    })),
  })
})

const NEXT: Record<string, string[]> = { confirmed: ["cancelled", "refunded"], cancelled: ["refunded"] }

// Cancelling or refunding frees the seats immediately and invalidates boarding passes.
export const PATCH = adminRoute("bookings", async (req, admin) => {
  const { id, status, reason } = await req.json()
  const [current] = await query("select id, pnr, status, paid_amount from bookings where id = $1", [id])
  if (!current) throw new AdminError("Booking not found", 404)
  if (!NEXT[current.status]?.includes(status)) throw new AdminError(`A ${current.status} booking can't be changed to ${status}.`, 409)
  if (status === "refunded" && !["SUPER_ADMIN", "FINANCE"].includes(admin.role)) throw new AdminError("Refunds need a Finance or Super Admin login.", 403)
  const [updated] = await query("update bookings set status = $2, updated_at = now() where id = $1 and status = $3 returning id", [id, status, current.status])
  if (!updated) throw new AdminError("This booking changed while you were looking at it. Reload and try again.", 409)
  await query("update smart_checkins set status = 'cancelled', face_descriptor_enc = null, updated_at = now() where booking_id = $1 and status = 'registered'", [id])
  await audit(admin, `BOOKING_${status.toUpperCase()}`, `PNR ${current.pnr}`, { reason, amount: current.paid_amount })
  return NextResponse.json({ success: true, status })
})
