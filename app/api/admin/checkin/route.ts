import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { CheckInError, issuePass } from "@/lib/checkin"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"

// GET ?q=&state=ALL|PENDING|CHECKED_IN|BOARDED -> one row per traveller per upcoming flight
export const GET = adminRoute("checkin", async (req) => {
  const p = new URL(req.url).searchParams
  const q = (p.get("q") || "").trim().slice(0, 60)
  const rows = await query(
    `select p.id "passengerId", i.id "flightInstanceId", b.id "bookingId", b.pnr, concat_ws(' ', p.title, p.first_name, p.last_name) name,
       f.airline, f.id flight_id, f.flight_number, f.origin, f.destination, f.departure_time "departureTime", i.travel_date "travelDate", i.gate,
       s.seat_number seat, case when c.status in ('registered','boarded') then c.status end status, case when c.status <> 'cancelled' then c.method end method,
       c.issued_at "issuedAt", c.boarded_at "boardedAt"
     from bookings b join booking_passengers p on p.booking_id = b.id
     join flight_instances i on i.id in (b.depart_flight_instance_id, b.return_flight_instance_id) join flights f on f.id = i.flight_id
     left join booking_seats s on s.passenger_id = p.id and s.flight_instance_id = i.id
     left join smart_checkins c on c.passenger_id = p.id and c.flight_instance_id = i.id
     where b.status = 'confirmed' and i.travel_date >= $1
       and ($2::text is null or b.pnr ilike $2 or (p.first_name || ' ' || p.last_name) ilike $2)
     order by i.travel_date, f.departure_time, b.pnr, p.passenger_index limit 500`,
    [dateIST(), q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null]
  )
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length
  const state = p.get("state") || "ALL"
  const match = (s: string | null) => state === "ALL" || (state === "PENDING" && !s) || (state === "CHECKED_IN" && s === "registered") || (state === "BOARDED" && s === "boarded")
  return NextResponse.json({
    counts: {
      total: rows.length, pending: count((r) => !r.status), checkedIn: count((r) => r.status === "registered"), boarded: count((r) => r.status === "boarded"),
      digiyatra: count((r) => !!r.status && r.method === "digiyatra"), desk: count((r) => !!r.status && r.method === "desk"),
    },
    rows: rows.filter((r) => match(r.status)).map(({ flight_id, flight_number, ...r }) => ({ ...r, flightNumber: flight_number || deriveFlightNumber(r.airline, flight_id) })),
  })
})

// Desk check-in: staff verify the traveller's ID in person, so the pass opens the gate without a face scan.
export const POST = adminRoute("checkin", async (req, admin) => {
  const { bookingId, passengerId, flightInstanceId } = await req.json()
  try {
    const pass = await issuePass({ bookingId, passengerId, flightInstanceId, method: "desk" })
    await audit(admin, "DESK_CHECKIN", `${pass.details.passengerName} · ${pass.details.flightNumber}`, { pnr: pass.details.pnr, seat: pass.details.seatNumber })
    return NextResponse.json(pass)
  } catch (err) {
    if (err instanceof CheckInError) throw new AdminError(err.message, err.status)
    throw err
  }
})
