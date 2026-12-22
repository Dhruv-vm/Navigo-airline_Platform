import { NextResponse } from "next/server"
import { db, query, tx } from "@/lib/db"
import { buildSeats, type InstanceSeats } from "@/lib/cabins"
import type { PoolClient } from "pg"
import { getUserFromRequest } from "@/lib/auth"
import { sendBookingConfirmed } from "@/lib/mail"
import { schemaReady } from "@/lib/migrate"
import { getPoints, maxRedeemable, POINTS_PER_RUPEE, settlePoints } from "@/lib/points"
import { background } from "@/lib/background"

type PricedAddon = { id: string; title: string; variant: string | null; price: number }

// POST /api/bookings/[bookingId]/confirm
// The only place a PNR is created. Confirming also guarantees every traveller has a seat on
// every leg: anyone who skipped seat selection, or whose hold lapsed, gets a free standard seat.

const CONFIRMED_STATUS = "confirmed"

// No ambiguous glyphs (no 0/O, 1/I), so it reads clean on a boarding pass.
function generatePnr(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  let out = ""
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

type ConfirmPayload = {
  amountPaid: number
  paymentMethod: "card" | "upi"
  redeemedPoints?: number
  gatewayMode?: "sandbox" | "live"
  razorpayPaymentId?: string
  razorpayOrderId?: string
  razorpaySignature?: string
  addons?: { id: string; title: string; variant?: string; price: number }[]
}

class ConfirmError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function assignMissingSeats(c: PoolClient, bookingId: string, instanceIds: string[]) {
  const pax = (await c.query("select id, passenger_type from booking_passengers where booking_id = $1 order by passenger_index", [bookingId])).rows
  for (const instanceId of [...instanceIds].sort()) {
    const inst = (
      await c.query("select i.*, f.aircraft from flight_instances i join flights f on f.id = i.flight_id where i.id = $1 for update of i", [instanceId])
    ).rows[0] as InstanceSeats & { aircraft: string; status: string }
    if (!inst || inst.status === "CANCELLED") throw new ConfirmError("This flight has been cancelled. Please choose another flight.", 409)
    const seated = new Set((await c.query("select passenger_id from booking_seats where booking_id = $1 and flight_instance_id = $2", [bookingId, instanceId])).rows.map((r) => r.passenger_id))
    const missing = pax.filter((p) => !seated.has(p.id) && p.passenger_type !== "infant")
    if (!missing.length) continue
    const unavailable = new Set(
      (
        await c.query("select seat_number from seats_taken where flight_instance_id = $1 union select seat_number from booking_seats where booking_id = $2 and flight_instance_id = $1", [instanceId, bookingId])
      ).rows.map((r) => r.seat_number)
    )
    const free = buildSeats(inst.aircraft, inst).filter((s) => s.cabinClass === "economy" && !unavailable.has(s.seatNumber))
    if (free.length < missing.length) throw new ConfirmError("This flight just sold out. You have not been charged.", 409)
    for (const [i, p] of missing.entries()) {
      await c.query("delete from booking_seats where flight_instance_id = $1 and seat_number = $2", [instanceId, free[i].seatNumber])
      await c.query(
        "insert into booking_seats (booking_id, passenger_id, flight_instance_id, seat_number, cabin_class, price) values ($1,$2,$3,$4,$5,0)",
        [bookingId, p.id, instanceId, free[i].seatNumber, free[i].cabinClass]
      )
    }
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  try {
    const { bookingId } = await params
    const body = (await req.json()) as ConfirmPayload
    await schemaReady()

    if (!bookingId) {
      return NextResponse.json({ error: "Missing booking id" }, { status: 400 })
    }
    if (typeof body.amountPaid !== "number" || isNaN(body.amountPaid) || body.amountPaid < 0) {
      return NextResponse.json({ error: "Valid amountPaid is required" }, { status: 400 })
    }

    const user = getUserFromRequest(req)

    const { data: booking, error: fetchError } = await db
      .from("bookings")
      .select("id, status, pnr, user_id, total_price, base_fare, taxes_and_fees, seat_selection_price, depart_flight_instance_id, return_flight_instance_id")
      .eq("id", bookingId)
      .single()

    if (fetchError || !booking) {
      console.error("CONFIRM BOOKING - LOOKUP ERROR:", fetchError)
      return NextResponse.json({ error: "Booking not found" }, { status: 404 })
    }

    if (booking.user_id && (!user || user.userId !== booking.user_id)) {
      return NextResponse.json({ error: "Unauthorized access to this booking" }, { status: 403 })
    }

    // Everything the traveller pays for is priced here, never taken from the browser:
    // extras come from the add-on catalogue (unit price x travellers), points from the account balance.
    const paxCount = Math.max(1, Number((await query<{ n: number }>("select count(*)::int n from booking_passengers where booking_id = $1", [bookingId]))[0]?.n ?? 1))
    const wanted = (Array.isArray(body.addons) ? body.addons : []).slice(0, 40)
    const catalogue = wanted.length
      ? new Map((await query<{ id: string; name: string; price: number }>("select id, name, price from addons where active and id = any($1::text[])", [wanted.map((a) => String(a.id))])).map((a) => [a.id, a]))
      : new Map<string, { id: string; name: string; price: number }>()
    const addons: PricedAddon[] = []
    for (const a of wanted) {
      const item = catalogue.get(String(a.id))
      if (!item) continue
      const unit = Number(item.price)
      const qty = Math.min(paxCount, Math.max(1, Math.round((Number(a.price) || unit) / (unit || 1))))
      addons.push({ id: item.id, title: item.name, variant: qty === 1 ? "1 traveller" : `${qty} travellers`, price: unit * qty })
    }
    const extras = addons.reduce((n, a) => n + a.price, 0)
    const owed = Number(booking.base_fare || 0) + Number(booking.taxes_and_fees || 0) + Number(booking.seat_selection_price || 0) + extras
    const requestedPoints = user ? Math.max(0, Math.floor(Number(body.redeemedPoints || 0))) : 0
    const usablePoints = requestedPoints && user ? Math.min(requestedPoints, await getPoints(user.userId), maxRedeemable(owed)) : 0
    const pointsDiscount = Math.floor(usablePoints / POINTS_PER_RUPEE)
    const due = Math.max(0, owed - pointsDiscount)

    // ── Payment Gateway Mode: Sandbox vs Live ──
    const isLiveConfigured = Boolean(process.env.RAZORPAY_KEY_SECRET)
    const isLiveModeRequested = process.env.PAYMENT_GATEWAY_MODE === "live" || body.gatewayMode === "live"
    let gatewayMode: "sandbox" | "live" = "sandbox"

    if (isLiveModeRequested && isLiveConfigured) {
      if (process.env.RAZORPAY_KEY_SECRET) {
        const { razorpayPaymentId, razorpayOrderId, razorpaySignature } = body
        if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
          return NextResponse.json(
            { error: "Missing required live payment proof (razorpayPaymentId, razorpayOrderId, razorpaySignature)" },
            { status: 400 }
          )
        }
        const crypto = await import("crypto")
        const expectedSignature = crypto
          .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
          .update(`${razorpayOrderId}|${razorpayPaymentId}`)
          .digest("hex")

        if (expectedSignature !== razorpaySignature) {
          return NextResponse.json(
            { error: "Invalid live payment signature verification failed" },
            { status: 400 }
          )
        }
      }

      if (owed > 0) {
        const expectedMin = Math.max(1, due)
        if (body.amountPaid < expectedMin - 1 || body.amountPaid > owed + 1) {
          return NextResponse.json(
            { error: `Live payment amount mismatch: expected ₹${expectedMin}, received ₹${body.amountPaid}` },
            { status: 400 }
          )
        }
      }
      gatewayMode = "live"
    } else {
      // Sandbox payment: no gateway, but the amount must still cover the fare and seats priced on the server.
      // Extras the traveller says they're buying must be paid for too.
      if (owed > 0 && Number(body.amountPaid || 0) < due - 1) {
        return NextResponse.json({ error: `The amount doesn't cover the fare (₹${due.toLocaleString("en-IN")}). Refresh the page and try again.` }, { status: 400 })
      }
      gatewayMode = "sandbox"
    }

    // Record what was actually due, never more than the bill.
    const finalPaidAmount = Math.min(owed || Number(booking.total_price || 0), body.amountPaid > 0 ? body.amountPaid : due)

    // Idempotent — a retried request (e.g. after a network blip on the
    // client) always gets back the PNR that's genuinely in the row,
    // never a freshly generated one.
    const currentStatus = (booking.status || "").toLowerCase()

    if (currentStatus === CONFIRMED_STATUS.toLowerCase()) {
      return NextResponse.json({
        bookingId,
        status: CONFIRMED_STATUS,
        pnr: booking.pnr,
        gatewayMode,
        alreadyConfirmed: true,
      })
    }

    if (currentStatus !== "draft") {
      return NextResponse.json(
        { error: `Booking is in "${booking.status}" state and can't be confirmed` },
        { status: 409 }
      )
    }

    let finalPnr = ""
    let points = { redeemed: 0, earned: 0, balance: 0 }
    for (let attempt = 0; ; attempt++) {
      finalPnr = generatePnr()
      try {
        await tx(async (c) => {
          const locked = (await c.query("select status from bookings where id = $1 for update", [bookingId])).rows[0]
          if (locked?.status !== "draft") throw new ConfirmError("This booking was already processed. Check My Trips.", 409)
          await assignMissingSeats(c, bookingId, [booking.depart_flight_instance_id, booking.return_flight_instance_id].filter(Boolean))
          if (user) {
            points = await settlePoints(c, user.userId, usablePoints, owed, finalPaidAmount)
            await c.query("update bookings set points_redeemed = $2, points_earned = $3 where id = $1", [bookingId, points.redeemed, points.earned])
          }
          await c.query(
            `update bookings set status = $2, hold_expires_at = null, pnr = $3, payment_method = $4, paid_amount = $5, paid_at = now(), updated_at = now() where id = $1`,
            [bookingId, CONFIRMED_STATUS, finalPnr, `${body.paymentMethod === "upi" ? "upi" : "card"}:${gatewayMode}${points.redeemed > 0 ? `:pts${points.redeemed}` : ""}`, finalPaidAmount]
          )
          for (const a of addons) {
            await c.query("insert into booking_addons (booking_id, addon_id, title, variant, price) values ($1,$2,$3,$4,$5)", [bookingId, a.id, a.title, a.variant, a.price])
          }
        })
        break
      } catch (err) {
        if (err instanceof ConfirmError) return NextResponse.json({ error: err.message }, { status: err.status })
        const e = err as { code?: string; constraint?: string }
        if (e.code === "23505" && e.constraint === "bookings_pnr_key" && attempt < 4) continue
        throw err
      }
    }

    background("confirmation email", () => sendBookingConfirmed(bookingId))
    return NextResponse.json({
      bookingId,
      status: CONFIRMED_STATUS,
      pnr: finalPnr,
      gatewayMode,
      amountPaid: finalPaidAmount,
      pointsRedeemed: points.redeemed,
      pointsEarned: points.earned,
      pointsBalance: points.balance,
    })
  } catch (err) {
    console.error("CONFIRM BOOKING - SERVER ERROR:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}