import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"
import { getAvailability } from "@/lib/inventory"
import { dateIST, deriveFlightNumber } from "@/lib/flight-utils"

type Alert = { id: string; severity: "critical" | "warning" | "info"; title: string; detail: string; href: string; at: string | null }

// Alerts are worked out from live data each time, so they clear themselves when the cause is fixed.
export const GET = adminRoute("alerts", async () => {
  const today = dateIST()
  const [booked, refusals, holds] = await Promise.all([
    query(
      `select i.*, f.aircraft, f.airline, f.flight_number, f.origin, f.destination, f.departure_time,
         (select count(*)::int from booking_seats s join bookings b on b.id = s.booking_id where s.flight_instance_id = i.id and b.status = 'confirmed') travellers,
         (select count(*)::int from smart_checkins c where c.flight_instance_id = i.id and c.status in ('registered','boarded')) checked_in
       from flight_instances i join flights f on f.id = i.flight_id
       where i.travel_date >= $1 and exists (select 1 from booking_seats s join bookings b on b.id = s.booking_id where s.flight_instance_id = i.id and b.status = 'confirmed')
       order by i.travel_date, f.departure_time limit 200`, [today]),
    query("select id, passenger_name, pnr, gate, code, created_at from gate_events where result = 'DENIED' and code in ('FACE_MISMATCH','INVALID_PASS','REPLACED') and created_at > now() - interval '24 hours' order by created_at desc limit 20"),
    query("select count(*)::int n, count(*) filter (where hold_expires_at < now() + interval '3 minutes')::int soon from bookings where status = 'draft' and hold_expires_at > now()"),
  ])
  // Paid less than the fare, seats and extras, after any NavPoints the traveller spent (stored as :pts<N> on the method).
  const underpaid = await query(
    `select b.id, b.pnr, b.paid_amount, b.paid_at,
            b.base_fare + b.taxes_and_fees + b.seat_selection_price + coalesce((select sum(price) from booking_addons a where a.booking_id = b.id), 0) owed,
            coalesce(nullif(substring(b.payment_method from ':pts([0-9]+)'), '')::int, 0) / 2 points_off
     from bookings b where b.status = 'confirmed' and b.paid_amount is not null
       and b.paid_amount + coalesce(nullif(substring(b.payment_method from ':pts([0-9]+)'), '')::int, 0) / 2 + 1
           < b.base_fare + b.taxes_and_fees + b.seat_selection_price + coalesce((select sum(price) from booking_addons a where a.booking_id = b.id), 0)
     order by b.paid_at desc limit 10`)
  const avail = await getAvailability(booked as never)
  const alerts: Alert[] = []
  for (const i of booked) {
    const name = `${i.flight_number || deriveFlightNumber(i.airline, i.flight_id)} ${i.origin} → ${i.destination}`
    const a = avail.get(i.id)!
    const full = 1 - a.available / a.capacity
    if (i.status === "CANCELLED") alerts.push({ id: `c-${i.id}`, severity: "critical", title: `${name} is cancelled with ${i.travellers} booked`, detail: `Departs ${i.travel_date}. Rebook or refund these travellers.`, href: "/admin/bookings", at: i.updated_at })
    if (i.status === "DELAYED") alerts.push({ id: `d-${i.id}`, severity: "warning", title: `${name} is delayed`, detail: `${i.travellers} travellers affected on ${i.travel_date}.`, href: "/admin/gates", at: i.updated_at })
    if (full >= 0.9) alerts.push({ id: `f-${i.id}`, severity: "warning", title: `${name} is ${Math.round(full * 100)}% full`, detail: `${a.available} seats left on ${i.travel_date}.`, href: `/admin/seats?flightInstanceId=${i.id}`, at: null })
    if (i.travel_date === today && i.checked_in < i.travellers && !["DEPARTED", "LANDED", "CANCELLED"].includes(i.status)) {
      alerts.push({ id: `p-${i.id}`, severity: "info", title: `${i.travellers - i.checked_in} not checked in for ${name}`, detail: `Departs today at ${String(i.departure_time).slice(0, 5)} from ${i.gate ?? "an unassigned gate"}.`, href: "/admin/checkin", at: null })
    }
  }
  const REASON: Record<string, string> = { FACE_MISMATCH: "Face didn't match", INVALID_PASS: "Invalid or tampered pass", REPLACED: "Outdated pass used" }
  for (const r of refusals) alerts.push({ id: `g-${r.id}`, severity: r.code === "REPLACED" ? "info" : "critical", title: r.gate ? `${REASON[r.code]} at gate ${r.gate}` : REASON[r.code], detail: r.pnr ? `${r.passenger_name}, PNR ${r.pnr}` : "No traveller could be identified from the pass.", href: "/admin/gates", at: r.created_at })
  for (const u of underpaid) alerts.push({ id: `u-${u.id}`, severity: "critical", title: `PNR ${u.pnr} paid less than it owes`, detail: `Paid ₹${Number(u.paid_amount).toLocaleString("en-IN")} of ₹${(Number(u.owed) - Number(u.points_off)).toLocaleString("en-IN")} due.`, href: `/admin/bookings?q=${u.pnr}`, at: u.paid_at })
  if (holds[0].n) alerts.push({ id: "holds", severity: "info", title: `${holds[0].n} checkout${holds[0].n === 1 ? "" : "s"} in progress`, detail: holds[0].soon ? `${holds[0].soon} hold${holds[0].soon === 1 ? "" : "s"} end in under 3 minutes; those seats go back on sale.` : "Seats are on a 15-minute hold while travellers pay.", href: "/admin/bookings?status=draft", at: null })
  const order = { critical: 0, warning: 1, info: 2 }
  return NextResponse.json({ alerts: alerts.sort((a, b) => order[a.severity] - order[b.severity]) })
})
