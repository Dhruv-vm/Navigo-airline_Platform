import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"

export const GET = adminRoute("passengers", async (req) => {
  const p = new URL(req.url).searchParams
  const size = 25
  const page = Math.max(1, Number(p.get("page")) || 1)
  const q = (p.get("q") || "").trim().slice(0, 60)
  const args = [q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null]
  const from = `from booking_passengers p join bookings b on b.id = p.booking_id and b.status <> 'draft'
    left join flight_instances i on i.id = b.depart_flight_instance_id left join flights f on f.id = i.flight_id
    where $1::text is null or (p.first_name || ' ' || p.last_name) ilike $1 or b.pnr ilike $1 or b.contact_email ilike $1 or p.mobile ilike $1`
  const [rows, [{ n }]] = await Promise.all([
    query(
      `select p.id, concat_ws(' ', p.title, p.first_name, p.last_name) name, p.passenger_type type, p.gender, p.date_of_birth dob, p.nationality,
         p.frequent_flyer "frequentFlyer", coalesce(p.email, b.contact_email) email, coalesce(p.mobile, b.contact_mobile) mobile, b.pnr, b.status "bookingStatus",
         f.origin, f.destination, i.travel_date "travelDate",
         (select string_agg(s.seat_number, ', ') from booking_seats s where s.passenger_id = p.id) seats,
         (select c.method || ':' || c.status from smart_checkins c where c.passenger_id = p.id order by c.updated_at desc limit 1) checkin
       ${from} order by b.created_at desc, p.passenger_index limit ${size} offset ${(page - 1) * size}`, args),
    query<{ n: number }>(`select count(*)::int n ${from}`, args),
  ])
  return NextResponse.json({ passengers: rows, total: n, page, pages: Math.max(1, Math.ceil(n / size)) })
})
