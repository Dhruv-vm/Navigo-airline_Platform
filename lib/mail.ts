// Outgoing email: password resets, booking confirmations, cancellations and flight alerts.
// Sends through Resend (https://resend.com) when RESEND_API_KEY is set; no SDK needed, just its HTTP API.
// Without a key: in development the email is printed to the server log, in production nothing is sent.
import { query } from "@/lib/db"
import { SITE_URL } from "@/lib/site"

const FROM = process.env.MAIL_FROM || "Navigo <onboarding@resend.dev>"
export const mailConfigured = () => Boolean(process.env.RESEND_API_KEY)

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`

/** Navigo's email frame: day-sky header, white card, one gold button. */
function frame(title: string, body: string, cta?: { label: string; href: string }) {
  return `<!doctype html><html><body style="margin:0;background:#edf5fd;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0b1736">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(180deg,#5aa9ee,#cfe6fb);padding:32px 12px">
  <tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:20px;padding:32px">
  <tr><td style="font-size:15px;font-weight:800;letter-spacing:.5px;color:#0b1736">NAVIGO</td></tr>
  <tr><td style="padding-top:20px;font-size:24px;font-weight:800">${esc(title)}</td></tr>
  <tr><td style="padding-top:12px;font-size:15px;line-height:1.55;color:#33415c">${body}</td></tr>
  ${cta ? `<tr><td style="padding-top:24px"><a href="${esc(cta.href)}" style="display:inline-block;background:#fbbf24;color:#1b1300;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 22px">${esc(cta.label)}</a></td></tr>` : ""}
  <tr><td style="padding-top:28px;font-size:12px;color:#7a869a">You're getting this because of a booking or account at Navigo.</td></tr>
  </table></td></tr></table></body></html>`
}

export async function sendMail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (!to) return false
  if (!mailConfigured()) {
    if (process.env.NODE_ENV !== "production") console.log(`[mail, not sent: set RESEND_API_KEY] to=${to} subject="${subject}"\n${text}\n`)
    return false
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
    })
    if (!res.ok) console.error("Email not sent", res.status)
    return res.ok
  } catch {
    console.error("Email not sent: network error")
    return false
  }
}

export function sendPasswordReset(email: string, token: string) {
  const link = `${SITE_URL}/reset-password?token=${encodeURIComponent(token)}`
  return sendMail(email, "Reset your Navigo password",
    frame("Reset your password", "Someone asked to reset the password for this account. The link works for 15 minutes. If it wasn't you, ignore this email and nothing changes.", { label: "Choose a new password", href: link }),
    `Reset your Navigo password (link works for 15 minutes): ${link}\nIf it wasn't you, ignore this email.`)
}

type Summary = { pnr: string; email: string; name: string; paid: number; legs: { flight: string; route: string; date: string; time: string }[] }
async function summary(bookingId: string): Promise<Summary | null> {
  const [b] = await query<{ pnr: string; contact_email: string | null; user_email: string | null; user_name: string | null; paid_amount: number | null; total_price: number }>(
    `select b.pnr, b.contact_email, u.email user_email, u.name user_name, b.paid_amount, b.total_price
     from bookings b left join users u on u.id = b.user_id where b.id = $1`, [bookingId])
  if (!b) return null
  const legs = await query<{ flight_number: string; origin: string; destination: string; travel_date: string; departure_time: string }>(
    `select f.flight_number, f.origin, f.destination, i.travel_date::text, f.departure_time::text
     from bookings b join flight_instances i on i.id in (b.depart_flight_instance_id, b.return_flight_instance_id) join flights f on f.id = i.flight_id
     where b.id = $1 order by i.travel_date`, [bookingId])
  return {
    pnr: b.pnr, email: b.contact_email || b.user_email || "", name: b.user_name || "there", paid: Number(b.paid_amount ?? b.total_price ?? 0),
    legs: legs.map((l) => ({ flight: l.flight_number, route: `${l.origin} to ${l.destination}`, date: l.travel_date.slice(0, 10), time: l.departure_time.slice(0, 5) })),
  }
}
const legList = (s: Summary) => s.legs.map((l) => `<div style="padding:10px 14px;margin-top:8px;background:#f2f7fd;border-radius:12px"><b>${esc(l.route)}</b><br>${esc(l.flight)}, ${esc(l.date)} at ${esc(l.time)}</div>`).join("")

export async function sendBookingConfirmed(bookingId: string) {
  const s = await summary(bookingId)
  if (!s) return false
  return sendMail(s.email, `You're booked: PNR ${s.pnr}`,
    frame(`You're booked, ${s.name}`, `Your PNR is <b style="font-size:18px;letter-spacing:2px">${esc(s.pnr)}</b>. You paid ${inr(s.paid)}.${legList(s)}<p>Check in with your face up to 48 hours before departure, then walk through the gate.</p>`, { label: "Open My trips", href: `${SITE_URL}/my-trips` }),
    `You're booked. PNR ${s.pnr}. Paid ${inr(s.paid)}.\n${s.legs.map((l) => `${l.route} ${l.flight} ${l.date} ${l.time}`).join("\n")}\n${SITE_URL}/my-trips`)
}

export async function sendBookingCancelled(bookingId: string, refund: number) {
  const s = await summary(bookingId)
  if (!s) return false
  return sendMail(s.email, `Booking ${s.pnr} cancelled`,
    frame("Your booking is cancelled", `PNR <b>${esc(s.pnr)}</b> is cancelled and the seats are released.${legList(s)}<p>Refund: <b>${inr(refund)}</b>, back to your original payment method within 5 to 7 working days.</p>`, { label: "Book another flight", href: SITE_URL }),
    `Booking ${s.pnr} cancelled. Refund ${inr(refund)} within 5 to 7 working days.`)
}

/** Tells every confirmed traveller on a flight date that it's delayed or cancelled. */
export async function sendFlightAlert(instanceId: string, status: string, note?: string) {
  const rows = await query<{ id: string }>("select id from bookings where status = 'confirmed' and (depart_flight_instance_id = $1 or return_flight_instance_id = $1)", [instanceId])
  const label = status === "CANCELLED" ? "cancelled" : status === "DELAYED" ? "delayed" : status === "GATE_CHANGE" ? "at a new gate" : status.toLowerCase().replace(/_/g, " ")
  let sent = 0
  for (const { id } of rows.slice(0, 500)) {
    const s = await summary(id)
    if (!s) continue
    const ok = await sendMail(s.email, `Flight update for PNR ${s.pnr}: ${label}`,
      frame(status === "GATE_CHANGE" ? "Your gate has changed" : `Your flight is ${label}`, `${legList(s)}${note ? `<p>${esc(note)}</p>` : ""}<p>${status === "CANCELLED" ? "You can cancel for a full refund or pick another flight from My trips." : "Check My trips for the new time and gate."}</p>`, { label: "Open My trips", href: `${SITE_URL}/my-trips` }),
      `Flight update for PNR ${s.pnr}: ${label}. ${note ?? ""} ${SITE_URL}/my-trips`)
    if (ok) sent++
  }
  return sent
}
