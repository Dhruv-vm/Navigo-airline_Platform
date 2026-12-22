import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { ensureInstances, getAvailability, MAX_DAYS_AHEAD } from "@/lib/inventory"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"
import { sendFlightAlert } from "@/lib/mail"
import { background } from "@/lib/background"

const FLIGHT_STATUSES = ["SCHEDULED", "CHECK_IN_OPEN", "BOARDING", "DELAYED", "DEPARTED", "LANDED", "CANCELLED"]
const DATE = /^\d{4}-\d{2}-\d{2}$/

// GET ?date=YYYY-MM-DD | ?id=... | ?flightId=... ; &booked=1 keeps only dates with seats sold
export const GET = adminRoute(["instances", "seats", "gates"], async (req) => {
  const p = new URL(req.url).searchParams
  const date = p.get("date")
  // The timetable runs daily, so a date in the booking window always shows its flights.
  if (date && DATE.test(date) && date >= dateIST() && date <= dateIST(MAX_DAYS_AHEAD)) {
    await ensureInstances((await query("select * from flights where active")) as never, date)
  }
  const rows = await query(
    `select i.*, f.airline, f.flight_number, f.origin, f.destination, f.departure_time, f.arrival_time, f.aircraft, f.base_price,
            (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status in ('registered','boarded')) checked_in,
            (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status = 'boarded') boarded,
            (select count(*)::int from seat_blocks s where s.flight_instance_id = i.id) blocked
     from flight_instances i join flights f on f.id = i.flight_id
     where ($1::date is null or i.travel_date = $1::date) and ($2::text is null or i.flight_id = $2) and ($3::text is null or i.id = $3)
       and ($4::bool is not true or exists (select 1 from booking_seats bs where bs.flight_instance_id = i.id))
       and ($1::date is not null or $3::text is not null or i.travel_date >= $5::date)
     order by i.travel_date, f.departure_time limit 400`,
    [date && DATE.test(date) ? date : null, p.get("flightId"), p.get("id"), p.get("booked") === "1", dateIST()]
  )
  const avail = await getAvailability(rows as never)
  return NextResponse.json({
    instances: rows.map((i) => {
      const a = avail.get(i.id)!
      return {
        id: i.id, flightId: i.flight_id, travelDate: i.travel_date, airline: i.airline,
        flightNumber: i.flight_number || deriveFlightNumber(i.airline, i.flight_id),
        origin: i.origin, destination: i.destination, departureTime: i.departure_time, arrivalTime: i.arrival_time,
        aircraft: i.aircraft, basePrice: i.base_price, gate: i.gate, status: i.status, capacity: a.capacity, available: a.available,
        sold: a.capacity - a.available - i.blocked, blocked: i.blocked, checkedIn: i.checked_in, boarded: i.boarded, byCabin: a.byCabin,
      }
    }),
  })
})

// Opens a flight for sale on a range of dates. Existing dates are left alone.
export const POST = adminRoute("instances", async (req, admin) => {
  const { flightId, startDate, endDate } = await req.json()
  const flight = await queryOne("select * from flights where id = $1 and active", [flightId])
  if (!flight) throw new AdminError("Choose an active flight.", 404)
  const end = endDate || startDate
  if (!DATE.test(startDate || "") || !DATE.test(end) || startDate < dateIST() || end < startDate || end > dateIST(MAX_DAYS_AHEAD)) {
    throw new AdminError("Choose dates from today up to 11 months ahead, with the end on or after the start.")
  }
  const count = async () => (await queryOne<{ n: number }>("select count(*)::int n from flight_instances where flight_id = $1 and travel_date between $2 and $3", [flightId, startDate, end]))!.n
  const before = await count()
  for (let t = Date.parse(startDate); t <= Date.parse(end); t += 86_400_000) {
    await ensureInstances([flight as never], new Date(t).toISOString().slice(0, 10))
  }
  const added = (await count()) - before
  await audit(admin, "DATES_OPENED", `${flight.airline} ${flight.origin} → ${flight.destination}`, { startDate, endDate: end, added })
  return NextResponse.json({ added, existing: before })
})

export const PATCH = adminRoute(["instances", "gates"], async (req, admin) => {
  const { id, status, gate } = await req.json()
  if (status !== undefined && !FLIGHT_STATUSES.includes(status)) throw new AdminError("Unknown flight status.")
  if (gate !== undefined && !/^[A-Z]{1,2}\d{1,3}$/.test(String(gate).toUpperCase())) throw new AdminError("Enter a gate like G4 or A12.")
  const [row] = await query(
    `update flight_instances i set status = coalesce($2, i.status), gate = coalesce($3, i.gate), updated_at = now() from flights f
     where i.id = $1 and f.id = i.flight_id returning i.*, f.airline, f.origin, f.destination`, [id, status ?? null, gate ? String(gate).toUpperCase() : null]
  )
  if (!row) throw new AdminError("Flight date not found", 404)
  await audit(admin, status ? "FLIGHT_STATUS" : "GATE_CHANGED", `${row.airline} ${row.origin} → ${row.destination} · ${row.travel_date}`, { status, gate })
  // Travellers hear about delays, cancellations and gate changes by email.
  if (status === "DELAYED" || status === "CANCELLED") background("flight alert", () => sendFlightAlert(id, status))
  else if (gate) background("gate alert", () => sendFlightAlert(id, "GATE_CHANGE", `Your new gate is ${String(gate).toUpperCase()}.`))
  return NextResponse.json({ status: row.status, gate: row.gate })
})
