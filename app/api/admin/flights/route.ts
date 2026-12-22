import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { airports } from "@/lib/airports"

const CODES = new Set(airports.map((a) => a.code))
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/

function validate(b: Record<string, unknown>) {
  const origin = String(b.origin || "").toUpperCase()
  const destination = String(b.destination || "").toUpperCase()
  if (!String(b.airline || "").trim()) throw new AdminError("Choose an airline.")
  if (!CODES.has(origin) || !CODES.has(destination)) throw new AdminError("Choose an origin and destination that Navigo serves.")
  if (origin === destination) throw new AdminError("Origin and destination must be different.")
  if (!TIME.test(String(b.departure_time)) || !TIME.test(String(b.arrival_time))) throw new AdminError("Enter departure and arrival as HH:MM.")
  const price = Number(b.base_price)
  if (!(price >= 500 && price <= 500000)) throw new AdminError("Base fare must be between ₹500 and ₹5,00,000.")
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const d = (mins(String(b.arrival_time)) - mins(String(b.departure_time)) + 1440) % 1440 || 1440
  return [
    String(b.airline).trim(), String(b.flight_number || "").trim().toUpperCase() || null, origin, destination, b.departure_time, b.arrival_time,
    `${Math.floor(d / 60)}h ${String(d % 60).padStart(2, "0")}m`, String(b.aircraft || "Airbus A320neo"), price,
  ]
}

export const GET = adminRoute(["flights", "instances"], async () =>
  NextResponse.json({
    flights: await query(
      `select f.*, (select count(*)::int from flight_instances i join bookings b on b.status = 'confirmed' and i.id in (b.depart_flight_instance_id, b.return_flight_instance_id)
                    where i.flight_id = f.id and i.travel_date >= current_date) upcoming_bookings
       from flights f order by f.active desc, f.origin, f.destination, f.departure_time`
    ),
  })
)

export const POST = adminRoute("flights", async (req, admin) => {
  const [flight] = await query(
    `insert into flights (airline, flight_number, origin, destination, departure_time, arrival_time, duration, aircraft, base_price)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`, validate(await req.json())
  )
  await audit(admin, "FLIGHT_CREATED", `${flight.airline} ${flight.origin} → ${flight.destination}`, { id: flight.id, base_price: flight.base_price })
  return NextResponse.json({ flight })
})

export const PATCH = adminRoute("flights", async (req, admin) => {
  const body = await req.json()
  const current = await queryOne("select * from flights where id = $1", [body.id])
  if (!current) throw new AdminError("Flight not found", 404)
  const next = { ...current, ...body }
  if (next.aircraft !== current.aircraft && (await queryOne("select 1 from booking_seats s join flight_instances i on i.id = s.flight_instance_id where i.flight_id = $1 and i.travel_date >= current_date limit 1", [body.id]))) {
    throw new AdminError("The aircraft can't change while upcoming dates have seats sold: seat numbers would no longer match.", 409)
  }
  const [flight] = await query(
    `update flights set airline=$1, flight_number=$2, origin=$3, destination=$4, departure_time=$5, arrival_time=$6, duration=$7, aircraft=$8, base_price=$9, active=$10, updated_at=now()
     where id=$11 returning *`, [...validate(next), next.active !== false, body.id]
  )
  if (next.aircraft !== current.aircraft) {
    await query("delete from flight_instances i where flight_id = $1 and travel_date >= current_date and not exists (select 1 from bookings b where i.id in (b.depart_flight_instance_id, b.return_flight_instance_id))", [body.id])
  }
  await audit(admin, "FLIGHT_UPDATED", `${flight.airline} ${flight.origin} → ${flight.destination}`, { id: flight.id, base_price: flight.base_price, active: flight.active })
  return NextResponse.json({ flight })
})

// Flights that were ever booked are retired, not deleted, so past trips keep their details.
export const DELETE = adminRoute("flights", async (req, admin) => {
  const id = new URL(req.url).searchParams.get("id")
  const flight = await queryOne("select * from flights where id = $1", [id])
  if (!flight) throw new AdminError("Flight not found", 404)
  const booked = await queryOne("select 1 from bookings b join flight_instances i on i.id in (b.depart_flight_instance_id, b.return_flight_instance_id) where i.flight_id = $1 limit 1", [id])
  await query(booked ? "update flights set active = false, updated_at = now() where id = $1" : "delete from flights where id = $1", [id])
  await audit(admin, booked ? "FLIGHT_RETIRED" : "FLIGHT_DELETED", `${flight.airline} ${flight.origin} → ${flight.destination}`, { id })
  return NextResponse.json({ retired: !!booked })
})
