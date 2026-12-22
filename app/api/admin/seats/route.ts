import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { buildSeats } from "@/lib/cabins"
import { deriveFlightNumber } from "@/lib/flight-utils"

async function seatMap(id: string | null) {
  const i = await queryOne(
    "select i.*, f.aircraft, f.airline, f.flight_number, f.origin, f.destination, f.departure_time from flight_instances i join flights f on f.id = i.flight_id where i.id = $1", [id]
  )
  if (!i) throw new AdminError("Flight not found", 404)
  const [booked, blocks] = await Promise.all([
    query(
      `select bs.seat_number, b.pnr, b.status, p.first_name, p.last_name from seats_taken t
       join booking_seats bs on bs.flight_instance_id = t.flight_instance_id and bs.seat_number = t.seat_number
       join bookings b on b.id = bs.booking_id left join booking_passengers p on p.id = bs.passenger_id
       where t.flight_instance_id = $1 and t.source = 'booking'`, [id]),
    query("select seat_number, blocked_by, reason from seat_blocks where flight_instance_id = $1", [id]),
  ])
  const sold = new Map(booked.map((b) => [b.seat_number, b]))
  const blocked = new Map(blocks.map((b) => [b.seat_number, b]))
  return {
    flight: {
      id: i.id, flightNumber: i.flight_number || deriveFlightNumber(i.airline, i.flight_id), airline: i.airline, aircraft: i.aircraft,
      route: `${i.origin} → ${i.destination}`, travelDate: i.travel_date, departureTime: i.departure_time,
    },
    seats: buildSeats(i.aircraft, i as never).map((s) => {
      const b = sold.get(s.seatNumber)
      const k = blocked.get(s.seatNumber)
      return {
        ...s,
        state: b ? (b.status === "draft" ? "held" : "sold") : k ? "blocked" : "free",
        passenger: b ? [b.first_name, b.last_name].filter(Boolean).join(" ") : null, pnr: b?.pnr ?? null,
        blockedBy: k?.blocked_by ?? null, reason: k?.reason ?? null,
      }
    }),
  }
}

export const GET = adminRoute("seats", async (req) => NextResponse.json(await seatMap(new URL(req.url).searchParams.get("flightInstanceId"))))

// POST { flightInstanceId, seats: ["12A"], action: "BLOCK" | "UNBLOCK", reason? }
export const POST = adminRoute("seats", async (req, admin) => {
  const { flightInstanceId, seats, action, reason } = await req.json()
  if (!Array.isArray(seats) || !seats.length) throw new AdminError("Select at least one seat.")
  const map = await seatMap(flightInstanceId)
  const state = new Map(map.seats.map((s) => [s.seatNumber, s.state]))
  const valid = seats.filter((s: string) => state.get(s) === (action === "UNBLOCK" ? "blocked" : "free"))
  if (!valid.length) throw new AdminError(action === "UNBLOCK" ? "Those seats aren't blocked." : "Sold or held seats can't be blocked.", 409)
  if (action === "UNBLOCK") await query("delete from seat_blocks where flight_instance_id = $1 and seat_number = any($2)", [flightInstanceId, valid])
  else {
    await query(
      "insert into seat_blocks (flight_instance_id, seat_number, blocked_by, reason) select $1, unnest($2::text[]), $3, $4 on conflict do nothing",
      [flightInstanceId, valid, admin.name, reason ? String(reason).slice(0, 80) : null]
    )
  }
  await audit(admin, action === "UNBLOCK" ? "SEATS_UNBLOCKED" : "SEATS_BLOCKED", `${valid.join(", ")} · ${map.flight.flightNumber} ${map.flight.travelDate}`, { reason })
  return NextResponse.json(await seatMap(flightInstanceId))
})
