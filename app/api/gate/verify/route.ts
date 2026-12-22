import { NextResponse } from "next/server"
import { query, queryOne } from "@/lib/db"
import { readPassToken, verifyPassToken } from "@/lib/qr-security"
import { deriveFlightNumber } from "@/lib/flight-utils"
import { decryptDescriptor, sha256 } from "@/lib/secret"
import { faceDistance, isDescriptor } from "@/lib/face-match"
import { getSettings } from "@/lib/settings"
import { sameFaceAs } from "@/lib/checkin"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"

type Clearance = Record<string, string | number | boolean | null | undefined>
const denied = (code: string, reason: string, clearance: Clearance | null = null) => ({ status: "DENIED" as const, code, reason, clearance })

/** Checks the signature, then checks the pass against the live booking, flight and check-in records. */
async function inspect(raw: string) {
  const token = readPassToken(raw)
  const pass = verifyPassToken(token)
  if (!pass) return { out: denied("INVALID_PASS", "This isn't a valid Navigo boarding pass.") }

  const r = await queryOne(
    `select c.id, c.status, c.method, c.token_hash, c.face_descriptor_enc, c.boarded_at, c.expires_at,
            b.status booking_status, b.pnr, p.title, p.first_name, p.last_name, i.id instance_id, i.gate, i.travel_date,
            i.status flight_status, f.id flight_id, f.flight_number, f.airline, f.origin, f.destination, f.departure_time, s.seat_number
     from smart_checkins c
     join bookings b on b.id = c.booking_id join booking_passengers p on p.id = c.passenger_id
     join flight_instances i on i.id = c.flight_instance_id join flights f on f.id = i.flight_id
     left join booking_seats s on s.passenger_id = c.passenger_id and s.flight_instance_id = c.flight_instance_id
     where c.id = $1`, [pass.checkInId]
  )
  if (!r) return { out: denied("NOT_CHECKED_IN", "No check-in record was found for this pass.") }

  const clearance: Clearance = {
    passengerName: [r.title, r.first_name, r.last_name].filter(Boolean).join(" "), pnr: r.pnr, flightNumber: r.flight_number || deriveFlightNumber(r.airline, r.flight_id),
    airline: r.airline, origin: r.origin, destination: r.destination, route: `${r.origin} → ${r.destination}`, seat: r.seat_number ?? "—",
    gate: r.gate ?? "TBA", travelDate: r.travel_date, departureTime: r.departure_time, method: r.method, boardedAt: r.boarded_at,
  }
  if (r.status === "boarded") return { r, clearance, out: denied("ALREADY_USED", "This traveller has already boarded.", clearance) }
  if (r.token_hash !== sha256(token)) {
    return { r, clearance, out: denied("REPLACED", "A newer pass was issued for this traveller. Please use the latest QR code.", clearance) }
  }
  if (new Date(r.expires_at) < new Date()) return { r, clearance, out: denied("EXPIRED", "This boarding pass has expired.", clearance) }
  if (r.status !== "registered") return { r, clearance, out: denied("CHECKIN_CANCELLED", "This check-in was cancelled. Please check in again.", clearance) }
  if (r.booking_status !== "confirmed") return { r, clearance, out: denied("BOOKING_NOT_CONFIRMED", `This booking is ${r.booking_status}.`, clearance) }
  if (r.flight_status === "CANCELLED") return { r, clearance, out: denied("FLIGHT_CANCELLED", "This flight has been cancelled.", clearance) }
  if (["DEPARTED", "LANDED"].includes(r.flight_status)) return { r, clearance, out: denied("GATE_CLOSED", "This flight has departed.", clearance) }
  return { r, clearance, out: null }
}

const log = (instance: string | undefined, c: Clearance | undefined, gate: string | null, result: string, code: string, distance: number | null = null) =>
  query("insert into gate_events (flight_instance_id, passenger_name, pnr, gate, result, code, match_distance) values ($1,$2,$3,$4,$5,$6,$7)", [
    instance ?? null, c?.passengerName ?? null, c?.pnr ?? null, gate ?? c?.gate ?? null, result, code, distance,
  ])

// POST { token, gate?, descriptor? }
//   DigiYatra pass without a descriptor -> FACE_REQUIRED (nothing is consumed)
//   with a live descriptor              -> compared with the face enrolled at check-in, then boarded once
export async function POST(req: Request) {
  const blocked = await limit([["gate-ip", clientIp(req), LIMITS.gateIp, LIMITS.gateWindow]])
  if (blocked) return blocked
  try {
    const body = await req.json().catch(() => ({}))
    const token = String(body.token || body.qrToken || "")
    const gate = body.gate ? String(body.gate).slice(0, 12) : null
    if (!token) return NextResponse.json(denied("MISSING_PASS", "Scan a boarding pass first."), { status: 400 })

    const { r, clearance, out } = await inspect(token)
    if (out) {
      await log(r?.instance_id, clearance, gate, "DENIED", out.code)
      return NextResponse.json(out)
    }

    let distance: number | null = null
    if (r!.method === "digiyatra") {
      if (body.descriptor === undefined) {
        return NextResponse.json({ status: "FACE_REQUIRED", code: "FACE_REQUIRED", reason: "Pass is valid. Look at the camera to board.", clearance })
      }
      if (!isDescriptor(body.descriptor)) return NextResponse.json(denied("FACE_UNREADABLE", "The face scan was incomplete. Please try again.", clearance))
      let enrolled: number[]
      try {
        enrolled = decryptDescriptor(r!.face_descriptor_enc)
      } catch {
        return NextResponse.json(denied("FACE_UNAVAILABLE", "The enrolled face can't be read. Please see gate staff.", clearance))
      }
      distance = faceDistance(enrolled, body.descriptor)
      if (distance > (await getSettings()).faceMatchDistance) {
        await log(r!.instance_id, clearance, gate, "DENIED", "FACE_MISMATCH", distance)
        return NextResponse.json(denied("FACE_MISMATCH", "This face doesn't match the traveller who checked in.", clearance))
      }
      // A face that has already boarded this flight as someone else can't board again.
      const boardedOthers = await query<{ passenger_id: string; first_name: string; last_name: string; face_descriptor_enc: string }>(
        `select c.passenger_id, p.first_name, p.last_name, c.face_descriptor_enc
         from smart_checkins c join booking_passengers p on p.id = c.passenger_id
         where c.flight_instance_id = $1 and c.id <> $2 and c.status = 'boarded' and c.face_descriptor_enc is not null`,
        [r!.instance_id, r!.id])
      if (await sameFaceAs(boardedOthers, body.descriptor)) {
        await log(r!.instance_id, clearance, gate, "DENIED", "FACE_ALREADY_BOARDED", distance)
        return NextResponse.json(denied("FACE_ALREADY_BOARDED", "This face has already boarded this flight as another traveller.", clearance))
      }
    }

    // The status check in the WHERE clause makes this single-use even if two gates scan at once.
    // The face is kept, encrypted, until the pass expires (12 h after departure) so it cannot board again as someone else.
    const boarded = await queryOne<{ boarded_at: string }>(
      `update smart_checkins set status = 'boarded', boarded_at = now(), gate = coalesce($2, gate), match_distance = $3, updated_at = now()
       where id = $1 and status = 'registered' returning boarded_at`, [r!.id, gate, distance]
    )
    if (!boarded) return NextResponse.json(denied("ALREADY_USED", "This traveller has already boarded.", clearance))
    await log(r!.instance_id, clearance, gate, "ALLOWED", "CLEARED", distance)
    return NextResponse.json({
      status: "ALLOWED", code: "CLEARED", reason: r!.method === "digiyatra" ? "Face and boarding pass match." : "Boarding pass is valid.",
      clearance: { ...clearance, gate: gate ?? clearance!.gate, boardedAt: boarded.boarded_at, faceVerified: distance !== null },
    })
  } catch (err) {
    console.error("Gate verification failed:", err)
    return NextResponse.json(denied("VERIFICATION_ERROR", "The gate couldn't check this pass. Please try again."), { status: 500 })
  }
}

// GET ?token=... only looks at a pass. Opening a QR link can never board anyone.
export async function GET(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token") || ""
    if (!token) return NextResponse.json(denied("MISSING_PASS", "No boarding pass in this link."), { status: 400 })
    const { clearance, out } = await inspect(token)
    return NextResponse.json(out ?? { status: "VALID", code: "VALID", reason: "This boarding pass is valid and ready for the gate.", clearance })
  } catch (err) {
    console.error("Pass lookup failed:", err)
    return NextResponse.json(denied("VERIFICATION_ERROR", "This pass couldn't be checked. Please try again."), { status: 500 })
  }
}
