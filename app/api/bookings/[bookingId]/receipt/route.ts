import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { query } from "@/lib/db"
import { schemaReady } from "@/lib/migrate"
import { POINTS_PER_RUPEE } from "@/lib/points"

// GET /api/bookings/:id/receipt  a printable receipt (opens in a tab; "Save as PDF" from the print dialog).
// Built on the server from stored amounts only, so it always matches what was charged.

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export async function GET(req: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  const user = getUserFromRequest(req)
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  await schemaReady()
  const { bookingId } = await params
  const [b] = await query<{
    id: string; user_id: string; pnr: string; status: string; base_fare: number; taxes_and_fees: number; seat_selection_price: number; paid_amount: number; payment_method: string | null
    paid_at: string | null; points_redeemed: number; cancellation_fee: number | null; refund_amount: number | null; cancelled_at: string | null; name: string; email: string
  }>(`select b.*, u.name, u.email from bookings b join users u on u.id = b.user_id where b.id = $1`, [bookingId])
  if (!b || b.user_id !== user.userId || !["confirmed", "cancelled", "refunded"].includes(b.status)) return NextResponse.json({ error: "Receipt not found." }, { status: 404 })

  const legs = await query<{ flight_number: string; airline: string; origin: string; destination: string; travel_date: string; departure_time: string }>(
    `select f.flight_number, f.airline, f.origin, f.destination, i.travel_date::text, f.departure_time::text
     from flight_instances i join flights f on f.id = i.flight_id where i.id in (select depart_flight_instance_id from bookings where id = $1 union select return_flight_instance_id from bookings where id = $1) order by i.travel_date`, [bookingId])
  const pax = await query<{ title: string | null; first_name: string; last_name: string; passenger_type: string }>("select title, first_name, last_name, passenger_type from booking_passengers where booking_id = $1 order by passenger_index", [bookingId])
  const extras = await query<{ title: string; variant: string | null; price: number }>("select title, variant, price from booking_addons where booking_id = $1 order by id", [bookingId])
  const extrasTotal = extras.reduce((n, x) => n + Number(x.price), 0)
  const pointsOff = Math.floor(Number(b.points_redeemed || 0) / POINTS_PER_RUPEE)
  const method = String(b.payment_method ?? "card").split(":")[0] === "upi" ? "UPI" : "Card"
  const rows: [string, string][] = [
    ["Fares", inr(b.base_fare)], ["Taxes and fees", inr(b.taxes_and_fees)],
    ...(Number(b.seat_selection_price) ? [["Seat upgrades", inr(b.seat_selection_price)] as [string, string]] : []),
    ...extras.map((x) => [`${x.title}${x.variant ? `, ${x.variant}` : ""}`, inr(x.price)] as [string, string]),
    ...(pointsOff ? [[`NavPoints (${b.points_redeemed})`, `−${inr(pointsOff)}`] as [string, string]] : []),
  ]
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Receipt ${esc(b.pnr)} | Navigo</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
 body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0b1736;background:#edf5fd;margin:0;padding:32px 16px}
 main{max-width:720px;margin:auto;background:#fff;border-radius:20px;padding:36px;box-shadow:0 20px 50px -30px rgb(11 23 54/.4)}
 header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px} h1{font-size:26px;margin:4px 0 0} .muted{color:#5b6b85;font-size:14px}
 .pnr{font:800 28px ui-monospace,Menlo,monospace;letter-spacing:3px;color:#b45309} table{width:100%;border-collapse:collapse;margin-top:8px} td{padding:9px 0;border-bottom:1px solid #e6edf6;font-size:15px} td:last-child{text-align:right;font-variant-numeric:tabular-nums}
 .total td{font-weight:800;font-size:18px;border-bottom:0} h2{font-size:15px;margin:28px 0 6px;color:#33415c} .tag{display:inline-block;padding:3px 10px;border-radius:999px;background:#fee2e2;color:#991b1b;font-weight:700;font-size:13px}
 button{margin-top:28px;border:0;border-radius:999px;padding:12px 22px;font-weight:700;background:#fbbf24;color:#1b1300;cursor:pointer} @media print{body{background:#fff;padding:0} main{box-shadow:none} button{display:none}}
</style></head><body><main>
<header><div><div class="muted">NAVIGO · Receipt</div><h1>${esc(b.name)}</h1><div class="muted">${esc(b.email)}</div></div><div style="text-align:right"><div class="muted">PNR</div><div class="pnr">${esc(b.pnr)}</div>${b.status !== "confirmed" ? `<span class="tag">${b.status === "refunded" ? "Refunded" : "Cancelled"}</span>` : ""}</div></header>
<h2>Flights</h2><table>${legs.map((l) => `<tr><td>${esc(l.origin)} to ${esc(l.destination)}<br><span class="muted">${esc(l.airline)} ${esc(l.flight_number)}</span></td><td>${esc(l.travel_date.slice(0, 10))}<br><span class="muted">${esc(l.departure_time.slice(0, 5))}</span></td></tr>`).join("")}</table>
<h2>Travellers</h2><table>${pax.map((p) => `<tr><td>${esc([p.title, p.first_name, p.last_name].filter(Boolean).join(" "))}</td><td class="muted">${esc(p.passenger_type === "infant" ? "Infant, on lap" : p.passenger_type === "child" ? "Child" : "Adult")}</td></tr>`).join("")}</table>
<h2>Payment</h2><table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join("")}<tr class="total"><td>Paid by ${method}${b.paid_at ? ` on ${esc(new Date(b.paid_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }))}` : ""}</td><td>${inr(b.paid_amount)}</td></tr></table>
${b.status !== "confirmed" ? `<h2>Cancellation</h2><table><tr><td>Cancellation fee</td><td>${inr(b.cancellation_fee ?? 0)}</td></tr><tr class="total"><td>Refund</td><td>${inr(b.refund_amount ?? 0)}</td></tr></table>` : ""}
<p class="muted" style="margin-top:24px">${extrasTotal ? "Extras are included above. " : ""}Test-mode payment: this is a demonstration receipt, not a tax invoice.</p>
<button onclick="print()">Print or save as PDF</button></main></body></html>`
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } })
}
