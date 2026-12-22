import { NextResponse } from "next/server"
import { db, query, queryOne, tx } from "@/lib/db"
import { getUserFromRequest } from "@/lib/auth"
import type { InstanceSeats } from "@/lib/cabins"
import { livePricedSeats } from "@/lib/inventory"

const HOLD_MINUTES = 15

type Payload = { legs: { flightInstanceId: string; seats: { passengerId: string; seatNumber: string; price: number }[] }[] }
type Ctx = { params: Promise<{ bookingId: string }> }

class SeatError extends Error {
  constructor(message: string, public status: number, public conflict = false) { super(message) }
}

async function authorise(req: Request, bookingId: string) {
  const user = getUserFromRequest(req)
  if (!user) throw new SeatError("Please log in to continue.", 401)
  const booking = await queryOne("select id, user_id, status from bookings where id = $1", [bookingId])
  if (!booking) throw new SeatError("Booking not found", 404)
  if (booking.user_id !== user.userId) throw new SeatError("Unauthorized access to this booking", 403)
  return booking
}

function fail(err: unknown, message: string) {
  if (err instanceof SeatError) return NextResponse.json({ error: err.message, conflict: err.conflict }, { status: err.status })
  if ((err as { code?: string })?.code === "23505") {
    return NextResponse.json({ error: "One of those seats was just taken. Please pick another.", conflict: true }, { status: 409 })
  }
  console.error(message, err)
  return NextResponse.json({ error: message }, { status: 500 })
}

// Saves seat picks and starts a 15-minute hold. Everything happens in one transaction
// with the flight row locked, so two travellers can never end up with the same seat.
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { bookingId } = await params
    const body = (await req.json()) as Payload
    const legs = Array.isArray(body.legs) ? body.legs.filter((l) => l.seats?.length) : []
    if (!legs.length) throw new SeatError("No seats provided", 400)
    await authorise(req, bookingId)

    const result = await tx(async (c) => {
      const booking = (await c.query("select * from bookings where id = $1 for update", [bookingId])).rows[0]
      if (booking.status !== "draft") throw new SeatError("This booking is already confirmed and its seats can't be changed here.", 409)
      const passengers = new Set((await c.query("select id from booking_passengers where booking_id = $1", [bookingId])).rows.map((r) => r.id))

      for (const leg of [...legs].sort((a, b) => a.flightInstanceId.localeCompare(b.flightInstanceId))) {
        if (![booking.depart_flight_instance_id, booking.return_flight_instance_id].includes(leg.flightInstanceId)) {
          throw new SeatError("Those seats are for a different flight. Please reload and try again.", 400)
        }
        const inst = (
          await c.query("select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id where i.id = $1 for update of i", [leg.flightInstanceId])
        ).rows[0] as InstanceSeats & { aircraft: string }
        // Seat prices come from the server (upgrades follow how full each cabin is), never from the browser.
        const map = new Map((await livePricedSeats({ ...inst, id: leg.flightInstanceId } as never, c)).map((s) => [s.seatNumber, s]))
        const wanted = leg.seats.map((s) => s.seatNumber)
        if (new Set(wanted).size !== wanted.length) throw new SeatError("Each traveller needs their own seat.", 400)
        for (const s of leg.seats) {
          if (!map.has(s.seatNumber)) throw new SeatError(`Seat ${s.seatNumber} isn't on this aircraft.`, 400)
          if (!passengers.has(s.passengerId)) throw new SeatError("A traveller on this booking wasn't found. Please re-enter passenger details.", 400)
        }

        await c.query("delete from booking_seats where booking_id = $1 and flight_instance_id = $2", [bookingId, leg.flightInstanceId])
        const taken = (await c.query("select seat_number from seats_taken where flight_instance_id = $1 and seat_number = any($2)", [leg.flightInstanceId, wanted])).rows
        if (taken.length) {
          throw new SeatError(`Seat ${taken.map((t) => t.seat_number).join(", ")} was just taken. Please pick another.`, 409, true)
        }
        // Anything still sitting on these seats belongs to an expired hold or a cancelled booking.
        await c.query("delete from booking_seats where flight_instance_id = $1 and seat_number = any($2)", [leg.flightInstanceId, wanted])
        for (const s of leg.seats) {
          const seat = map.get(s.seatNumber)!
          await c.query(
            "insert into booking_seats (booking_id, passenger_id, flight_instance_id, seat_number, cabin_class, price) values ($1,$2,$3,$4,$5,$6)",
            [bookingId, s.passengerId, leg.flightInstanceId, s.seatNumber, seat.cabinClass, seat.price]
          )
        }
      }
      return (
        await c.query(
          `update bookings set updated_at = now(), hold_expires_at = now() + make_interval(mins => $2),
             seat_selection_price = (select coalesce(sum(price), 0) from booking_seats where booking_id = $1)
           where id = $1 returning seat_selection_price, hold_expires_at`, [bookingId, HOLD_MINUTES]
        )
      ).rows[0]
    })
    return NextResponse.json({ bookingId, seatSelectionPrice: result.seat_selection_price, holdExpiresAt: result.hold_expires_at })
  } catch (err) {
    return fail(err, "Failed to save selected seats")
  }
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    const { bookingId } = await params
    await authorise(req, bookingId)
    const rows = await query("select flight_instance_id, passenger_id, seat_number, cabin_class, price from booking_seats where booking_id = $1", [bookingId])
    return NextResponse.json({
      seats: rows.map((r) => ({
        flightInstanceId: r.flight_instance_id, passengerId: r.passenger_id, seatNumber: r.seat_number, cabinClass: r.cabin_class, price: r.price,
      })),
    })
  } catch (err) {
    return fail(err, "Failed to load seat reservations")
  }
}

// Releases held seats when a traveller goes back to change their flight.
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const { bookingId } = await params
    const booking = await authorise(req, bookingId)
    if (booking.status !== "draft") throw new SeatError("Seats on a confirmed booking can't be released here.", 409)
    const held = await query("select id from booking_seats where booking_id = $1", [bookingId])
    const { error } = await db.from("booking_seats").delete().eq("booking_id", bookingId)
    if (error) throw new Error(error.message)
    return NextResponse.json({ released: held.length })
  } catch (err) {
    return fail(err, "Failed to release held seats")
  }
}
