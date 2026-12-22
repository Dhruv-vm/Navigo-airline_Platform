import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"

// GET ?date= -> flights with confirmed travellers that day, plus the latest gate scans
export const GET = adminRoute("gates", async (req) => {
  const date = new URL(req.url).searchParams.get("date") || dateIST()
  const [flights, events, upcoming] = await Promise.all([
    query(
      `select i.id, i.gate, i.status, i.travel_date "travelDate", f.id flight_id, f.airline, f.flight_number, f.origin, f.destination, f.departure_time "departureTime", f.aircraft,
         (select count(*)::int from booking_seats s join bookings b on b.id = s.booking_id where s.flight_instance_id = i.id and b.status = 'confirmed') travellers,
         (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status in ('registered','boarded')) "checkedIn",
         (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status = 'boarded') boarded
       from flight_instances i join flights f on f.id = i.flight_id
       where i.travel_date = $1 and exists (select 1 from booking_seats s join bookings b on b.id = s.booking_id where s.flight_instance_id = i.id and b.status = 'confirmed')
       order by f.departure_time`, [date]),
    query(
      `select e.id, e.passenger_name "passengerName", e.pnr, e.gate, e.result, e.code, e.match_distance distance, e.created_at at, f.origin, f.destination
       from gate_events e left join flight_instances i on i.id = e.flight_instance_id left join flights f on f.id = i.flight_id order by e.created_at desc limit 25`),
    query(
      `select distinct i.travel_date date from flight_instances i join booking_seats s on s.flight_instance_id = i.id join bookings b on b.id = s.booking_id
       where b.status = 'confirmed' and i.travel_date >= $1 order by 1 limit 8`, [dateIST()]),
  ])
  return NextResponse.json({
    date, dates: upcoming.map((u) => u.date), events,
    flights: flights.map(({ flight_id, flight_number, ...f }) => ({ ...f, flightNumber: flight_number || deriveFlightNumber(f.airline, flight_id) })),
  })
})
