import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"
import { capacityOf } from "@/lib/cabins"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"

const IST = "at time zone 'Asia/Kolkata'"

// GET ?days=14 -> everything the overview and revenue pages show. Every number is counted from the database.
export const GET = adminRoute(["overview", "revenue"], async (req) => {
  const days = Math.min(90, Math.max(7, Number(new URL(req.url).searchParams.get("days")) || 14))
  const today = dateIST()
  const start = dateIST(-(days - 1))

  const [totals, series, routes, cabins, methods, recent, departures, checkins, addons, gate] = await Promise.all([
    queryOne(
      `select count(*) filter (where status = 'confirmed')::int bookings,
              count(*) filter (where status = 'confirmed' and (paid_at ${IST})::date = $1)::int bookings_today,
              count(*) filter (where status in ('cancelled','refunded'))::int cancelled,
              coalesce(sum(paid_amount) filter (where status = 'confirmed'), 0) revenue,
              coalesce(sum(paid_amount) filter (where status = 'confirmed' and (paid_at ${IST})::date = $1), 0) revenue_today,
              coalesce(sum(paid_amount) filter (where status = 'refunded'), 0) refunded,
              coalesce(sum(passenger_count) filter (where status = 'confirmed'), 0)::int passengers,
              coalesce(sum(taxes_and_fees) filter (where status = 'confirmed'), 0) taxes,
              coalesce(sum(seat_selection_price) filter (where status = 'confirmed'), 0) seats
       from bookings`, [today]),
    query(
      `select to_char(d, 'YYYY-MM-DD') date, coalesce(sum(b.paid_amount), 0) revenue, count(b.id)::int bookings
       from generate_series($1::date, $2::date, '1 day') d
       left join bookings b on b.status = 'confirmed' and (b.paid_at ${IST})::date = d::date group by d order by d`, [start, today]),
    query(
      `select f.origin, f.destination, count(*)::int bookings, coalesce(sum(b.paid_amount), 0) revenue from bookings b
       join flight_instances i on i.id = b.depart_flight_instance_id join flights f on f.id = i.flight_id
       where b.status = 'confirmed' group by 1, 2 order by revenue desc limit 6`),
    query(
      `select s.cabin_class cabin, count(*)::int seats, coalesce(sum(s.price), 0) revenue from booking_seats s
       join bookings b on b.id = s.booking_id where b.status = 'confirmed' group by 1`),
    query(
      `select split_part(payment_method, ':', 1) method, count(*)::int bookings, coalesce(sum(paid_amount), 0) revenue
       from bookings where status = 'confirmed' and payment_method is not null group by 1 order by revenue desc`),
    query(
      `select b.id, b.pnr, b.status, b.paid_amount amount, coalesce(b.paid_at, b.created_at) at, b.passenger_count pax,
              p.first_name, p.last_name, f.origin, f.destination
       from bookings b left join lateral (select first_name, last_name from booking_passengers where booking_id = b.id order by is_primary_contact desc, passenger_index limit 1) p on true
       left join flight_instances i on i.id = b.depart_flight_instance_id left join flights f on f.id = i.flight_id
       where b.status <> 'draft' order by at desc limit 8`),
    query(
      `select i.*, f.aircraft, f.airline, f.flight_number, f.origin, f.destination, f.departure_time,
              (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status = 'boarded') boarded,
              (select count(*)::int from booking_seats s join bookings b on b.id = s.booking_id and b.status = 'confirmed' where s.flight_instance_id = i.id) sold
       from flight_instances i join flights f on f.id = i.flight_id
       where i.travel_date between $1 and $2 and exists (
         select 1 from bookings b where b.status = 'confirmed' and i.id in (b.depart_flight_instance_id, b.return_flight_instance_id))
       order by i.travel_date, f.departure_time limit 8`, [today, dateIST(60)]),
    queryOne(
      `select count(*)::int total, count(*) filter (where c.method = 'digiyatra')::int digiyatra, count(*) filter (where c.status = 'boarded')::int boarded
       from smart_checkins c join bookings b on b.id = c.booking_id and b.status = 'confirmed' where c.status <> 'cancelled'`),
    queryOne(
      `select count(*)::int units, coalesce(sum(a.price), 0) revenue from booking_addons a join bookings b on b.id = a.booking_id where b.status = 'confirmed'`),
    queryOne(`select count(*) filter (where result = 'ALLOWED')::int allowed, count(*) filter (where result = 'DENIED')::int denied from gate_events where (created_at ${IST})::date = $1`, [today]),
  ])

  return NextResponse.json({
    days,
    totals: { ...totals, checkins, addons, gateToday: gate },
    series, cabins, methods,
    routes: routes.map((r) => ({ ...r, route: `${r.origin} → ${r.destination}` })),
    recent: recent.map((r) => ({
      id: r.id, pnr: r.pnr, status: r.status, amount: r.amount, at: r.at, pax: r.pax,
      name: [r.first_name, r.last_name].filter(Boolean).join(" ") || "Traveler", route: r.origin ? `${r.origin} → ${r.destination}` : "—",
    })),
    departures: departures.map((d) => {
      return {
        id: d.id, flightNumber: d.flight_number || deriveFlightNumber(d.airline, d.flight_id), airline: d.airline, route: `${d.origin} → ${d.destination}`,
        travelDate: d.travel_date, departureTime: d.departure_time, gate: d.gate, status: d.status, boarded: d.boarded,
        sold: d.sold, capacity: capacityOf(d as never),
      }
    }),
  })
})
