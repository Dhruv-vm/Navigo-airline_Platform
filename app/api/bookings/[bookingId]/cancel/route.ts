import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { tx } from "@/lib/db"
import { applyCancel, loadBooking, quoteCancel } from "@/lib/cancel"
import { reversePoints } from "@/lib/points"
import { sendBookingCancelled } from "@/lib/mail"
import { background } from "@/lib/background"

type Ctx = { params: Promise<{ bookingId: string }> }

async function own(req: Request, ctx: Ctx) {
  const user = getUserFromRequest(req)
  if (!user || user.isAdmin) return { error: NextResponse.json({ error: "Please log in." }, { status: 401 }) }
  const { bookingId } = await ctx.params
  const booking = await loadBooking(bookingId)
  if (!booking || booking.user_id !== user.userId) return { error: NextResponse.json({ error: "Booking not found." }, { status: 404 }) }
  return { user, booking }
}

/** GET: what cancelling now would refund, so the traveller sees the number before deciding. */
export async function GET(req: Request, ctx: Ctx) {
  const r = await own(req, ctx)
  if ("error" in r) return r.error
  return NextResponse.json(await quoteCancel(r.booking), { headers: { "Cache-Control": "no-store" } })
}

/** POST { refund }: cancels if the refund is still the one the traveller was shown. */
export async function POST(req: Request, ctx: Ctx) {
  const r = await own(req, ctx)
  if ("error" in r) return r.error
  const { refund } = await req.json().catch(() => ({}))
  const quote = await quoteCancel(r.booking)
  if (!quote.ok) return NextResponse.json({ error: quote.reason }, { status: 409 })
  if (Number(refund) !== quote.refund) return NextResponse.json({ error: `The refund is now ₹${quote.refund.toLocaleString("en-IN")}. Please check it and confirm again.`, quote }, { status: 409 })
  const done = await tx(async (c) => {
    if (!(await applyCancel(c, r.booking.id, quote))) return false
    if (r.booking.user_id) await reversePoints(c, r.booking.user_id, quote.pointsBack, quote.pointsTaken)
    return true
  })
  if (!done) return NextResponse.json({ error: "This booking was already changed. Refresh My trips." }, { status: 409 })
  background("cancel email", () => sendBookingCancelled(r.booking.id, quote.refund))
  return NextResponse.json({ ok: true, refund: quote.refund, fee: quote.fee })
}
