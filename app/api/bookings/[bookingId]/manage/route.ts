import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { query, tx } from "@/lib/db"
import { livePricedSeats } from "@/lib/inventory"
import type { InstanceSeats } from "@/lib/cabins"

// After-booking changes for the traveller who owns a paid booking:
//   POST { action: "seat", flightInstanceId, passengerId, seatNumber }  free change to a seat costing the same or less
//   POST { action: "extras", items: [{ id, qty }], amountPaid, paymentMethod }  buy bags and extras, priced from the catalogue

type Ctx = { params: Promise<{ bookingId: string }> }
class ManageError extends Error { constructor(message: string, public status = 400) { super(message) } }

const departs = (date: string, time: string) => Date.parse(`${String(date).slice(0, 10)}T${String(time).slice(0, 5)}:00+05:30`)

export async function POST(req: Request, ctx: Ctx) {
  try {
    const user = getUserFromRequest(req)
    if (!user || user.isAdmin) throw new ManageError("Please log in.", 401)
    const { bookingId } = await ctx.params
    const body = await req.json().catch(() => ({}))
    const [booking] = await query<{ id: string; user_id: string; status: string; depart_flight_instance_id: string; return_flight_instance_id: string | null }>(
      "select id, user_id, status, depart_flight_instance_id, return_flight_instance_id from bookings where id = $1", [bookingId])
    if (!booking || booking.user_id !== user.userId) throw new ManageError("Booking not found.", 404)
    if (booking.status !== "confirmed") throw new ManageError("Only paid bookings can be changed.", 409)
    if (body.action === "seat") return NextResponse.json(await changeSeat(booking, body))
    if (body.action === "extras") return NextResponse.json(await buyExtras(booking, body))
    throw new ManageError("Unknown change.")
  } catch (err) {
    if (err instanceof ManageError) return NextResponse.json({ error: err.message }, { status: err.status })
    if ((err as { code?: string }).code === "23505") return NextResponse.json({ error: "That seat was just taken. Please pick another." }, { status: 409 })
    console.error("Manage booking failed")
    return NextResponse.json({ error: "That change couldn't be saved. Please try again." }, { status: 500 })
  }
}

async function changeSeat(booking: { id: string; depart_flight_instance_id: string; return_flight_instance_id: string | null }, body: { flightInstanceId?: string; passengerId?: string; seatNumber?: string }) {
  const iid = String(body.flightInstanceId || ""), pid = String(body.passengerId || ""), seatNumber = String(body.seatNumber || "").toUpperCase()
  if (![booking.depart_flight_instance_id, booking.return_flight_instance_id].includes(iid)) throw new ManageError("That flight isn't on this booking.")
  return tx(async (c) => {
    const inst = (await c.query("select i.*, f.aircraft, f.departure_time::text dep from flight_instances i join flights f on f.id = i.flight_id where i.id = $1 for update of i", [iid])).rows[0] as InstanceSeats & { id: string; aircraft: string; dep: string; travel_date: string; status: string }
    if (!inst || inst.status === "CANCELLED") throw new ManageError("This flight is cancelled.", 409)
    if (departs(inst.travel_date, inst.dep) - Date.now() < 3 * 3_600_000) throw new ManageError("Seats can be changed online until 3 hours before departure.", 409)
    const checked = (await c.query("select 1 from smart_checkins where passenger_id = $1 and flight_instance_id = $2 and status in ('registered','boarded')", [pid, iid])).rowCount
    if (checked) throw new ManageError("This traveller has already checked in. Seats can't be changed after check-in.", 409)
    const current = (await c.query("select seat_number, price from booking_seats where booking_id = $1 and passenger_id = $2 and flight_instance_id = $3 for update", [booking.id, pid, iid])).rows[0]
    if (!current) throw new ManageError("This traveller isn't on that flight.", 404)
    const seat = (await livePricedSeats({ ...inst, id: iid } as never, c)).find((s) => s.seatNumber === seatNumber)
    if (!seat) throw new ManageError(`Seat ${seatNumber} isn't on this aircraft.`)
    if (seat.price > Number(current.price)) throw new ManageError(`Seat ${seatNumber} costs more than your current seat. Upgrades are sold at the airport desk.`, 409)
    if ((await c.query("select 1 from seats_taken where flight_instance_id = $1 and seat_number = $2", [iid, seatNumber])).rowCount) throw new ManageError(`Seat ${seatNumber} was just taken. Please pick another.`, 409)
    await c.query("delete from booking_seats where flight_instance_id = $1 and seat_number = $2", [iid, seatNumber])
    // The traveller keeps the price they paid; no refund for moving to a cheaper seat.
    await c.query("update booking_seats set seat_number = $4, cabin_class = $5 where booking_id = $1 and passenger_id = $2 and flight_instance_id = $3", [booking.id, pid, iid, seatNumber, seat.cabinClass])
    await c.query("update bookings set updated_at = now() where id = $1", [booking.id])
    return { ok: true, seatNumber, from: current.seat_number }
  })
}

async function buyExtras(booking: { id: string; depart_flight_instance_id: string }, body: { items?: { id: string; qty?: number }[]; amountPaid?: number; paymentMethod?: string }) {
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 20)
  if (!items.length) throw new ManageError("Pick at least one extra.")
  const [{ n: pax }] = await query<{ n: number }>("select count(*)::int n from booking_passengers where booking_id = $1", [booking.id])
  const [leg] = await query<{ travel_date: string; dep: string }>("select i.travel_date::text, f.departure_time::text dep from flight_instances i join flights f on f.id = i.flight_id where i.id = $1", [booking.depart_flight_instance_id])
  if (leg && departs(leg.travel_date, leg.dep) - Date.now() < 3 * 3_600_000) throw new ManageError("Extras can be added online until 3 hours before departure.", 409)
  const catalogue = new Map((await query<{ id: string; name: string; price: number }>("select id, name, price from addons where active and id = any($1::text[])", [items.map((i) => String(i.id))])).map((a) => [a.id, a]))
  const priced = items.flatMap((i) => {
    const a = catalogue.get(String(i.id))
    if (!a) return []
    const qty = Math.min(pax, Math.max(1, Math.floor(Number(i.qty) || 1)))
    return [{ id: a.id, title: a.name, variant: qty === 1 ? "1 traveller" : `${qty} travellers`, price: Number(a.price) * qty }]
  })
  if (!priced.length) throw new ManageError("Those extras aren't available.")
  const total = priced.reduce((n, a) => n + a.price, 0)
  if (Number(body.amountPaid) < total - 1) throw new ManageError(`The extras cost ₹${total.toLocaleString("en-IN")}.`)
  await tx(async (c) => {
    await c.query("select id from bookings where id = $1 for update", [booking.id])
    for (const a of priced) await c.query("insert into booking_addons (booking_id, addon_id, title, variant, price) values ($1,$2,$3,$4,$5)", [booking.id, a.id, a.title, a.variant, a.price])
    await c.query("update bookings set paid_amount = coalesce(paid_amount, 0) + $2, total_price = total_price + $2, updated_at = now() where id = $1", [booking.id, total])
  })
  return { ok: true, total, items: priced }
}
