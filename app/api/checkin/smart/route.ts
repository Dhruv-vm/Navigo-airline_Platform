import { NextResponse } from "next/server"
import { queryOne } from "@/lib/db"
import { getUserFromRequest } from "@/lib/auth"
import { getProfileDescriptor, saveBiometricProfile } from "@/lib/biometrics"
import { CheckInError, issuePass } from "@/lib/checkin"
import { isDescriptor } from "@/lib/face-match"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"

// POST /api/checkin/smart
// { bookingId, passengerId, flightInstanceId, consent: true, descriptor? | useSavedProfile?, saveProfile?, pnr?, lastName? }
//
// Binds a live face scan to one traveller on one flight and returns a signed QR pass.
// Caller must own the booking, or know its PNR and a traveller's last name.
export async function POST(req: Request) {
  const blocked = await limit([["face-ip", clientIp(req), LIMITS.faceIp, LIMITS.faceWindow]])
  if (blocked) return blocked
  try {
    const body = await req.json().catch(() => ({}))
    const { bookingId, passengerId, flightInstanceId } = body
    if (!bookingId || !passengerId || !flightInstanceId) throw new CheckInError("Choose a traveller and a flight to check in.")
    if (body.consent !== true) throw new CheckInError("DigiYatra check-in needs your consent.")

    const booking = await queryOne("select id, pnr, user_id from bookings where id = $1", [bookingId])
    const user = getUserFromRequest(req)
    const isOwner = !!(booking && user && booking.user_id === user.userId)
    const knowsPnr =
      !!booking?.pnr && typeof body.pnr === "string" && body.pnr.trim().toUpperCase() === booking.pnr &&
      !!(await queryOne("select 1 from booking_passengers where booking_id = $1 and lower(last_name) = lower($2)", [bookingId, String(body.lastName || "").trim()]))
    if (!booking || (!isOwner && !knowsPnr)) throw new CheckInError("We couldn't verify this booking. Look it up again with your PNR and last name.", 403)

    let descriptor: number[]
    if (body.useSavedProfile) {
      const passenger = await queryOne("select is_primary_contact from booking_passengers where id = $1 and booking_id = $2", [passengerId, bookingId])
      if (!isOwner || !passenger?.is_primary_contact) throw new CheckInError("A saved face can only be used for the account holder. Please scan this traveller's face.")
      const saved = await getProfileDescriptor(user!.userId)
      if (!saved) throw new CheckInError("Your saved face profile isn't available. Please scan again.", 409)
      descriptor = saved
    } else {
      if (!isDescriptor(body.descriptor)) throw new CheckInError("The face scan was incomplete. Please scan again.")
      descriptor = body.descriptor
    }

    const pass = await issuePass({ bookingId, passengerId, flightInstanceId, method: "digiyatra", descriptor })
    if (body.saveProfile === true && isOwner && !body.useSavedProfile) await saveBiometricProfile(user!.userId, descriptor)
    return NextResponse.json({ success: true, ...pass })
  } catch (err) {
    if (err instanceof CheckInError) return NextResponse.json({ error: err.message }, { status: err.status })
    console.error("Smart check-in failed:", err)
    return NextResponse.json({ error: "Check-in couldn't be completed. Please try again." }, { status: 500 })
  }
}
