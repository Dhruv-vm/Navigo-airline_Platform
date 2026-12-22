import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { getUserFromRequest } from "@/lib/auth"
import { livePricedSeats } from "@/lib/inventory"
import type { InstanceSeats } from "@/lib/cabins"

// GET /api/flights/[instanceId]/seats?bookingId=...
// The live seat map: a seat is unavailable only if it is sold, on someone else's hold, or blocked by staff.
export async function GET(req: Request, { params }: { params: Promise<{ instanceId: string }> }) {
  try {
    const { instanceId } = await params
    const instance = await queryOne<InstanceSeats & { aircraft: string }>(
      "select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id where i.id = $1", [instanceId]
    )
    if (!instance) return NextResponse.json({ error: "This flight is no longer available.", seats: [], hasSeatMap: false }, { status: 404 })

    const bookingId = new URL(req.url).searchParams.get("bookingId")
    const user = getUserFromRequest(req)
    const [taken, mine] = await Promise.all([
      query<{ seat_number: string; booking_id: string | null }>("select seat_number, booking_id from seats_taken where flight_instance_id = $1", [instanceId]),
      bookingId && user
        ? query<{ seat_number: string; passenger_id: string }>(
            `select bs.seat_number, bs.passenger_id from booking_seats bs join bookings b on b.id = bs.booking_id
             where bs.flight_instance_id = $1 and b.id = $2 and b.user_id = $3`, [instanceId, bookingId, user.userId])
        : Promise.resolve([]),
    ])
    const mineBySeat = new Map(mine.map((m) => [m.seat_number, m.passenger_id]))
    const blocked = new Set(taken.map((t) => t.seat_number).filter((s) => !mineBySeat.has(s)))

    return NextResponse.json({
      hasSeatMap: true,
      seats: (await livePricedSeats(instance as never)).map((s) => ({
        ...s,
        seatType: s.cabinClass === "economy" ? "standard" : s.cabinClass,
        isAvailable: !blocked.has(s.seatNumber),
        isMine: mineBySeat.has(s.seatNumber),
        myPassengerId: mineBySeat.get(s.seatNumber) ?? null,
      })),
    })
  } catch (err) {
    console.error("Seat map failed:", err)
    return NextResponse.json({ error: "The seat map couldn't be loaded. Please try again." }, { status: 500 })
  }
}
