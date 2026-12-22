// Issuing boarding credentials, used by DigiYatra check-in and the staff desk.
import { tx, queryOne } from "@/lib/db"
import { createPassToken } from "@/lib/qr-security"
import { deriveFlightNumber } from "@/lib/flight-utils"
import { decryptDescriptor, encryptDescriptor, sha256 } from "@/lib/secret"
import { faceDistance } from "@/lib/face-match"
import { getSettings } from "@/lib/settings"
import { getProfileDescriptor } from "@/lib/biometrics"

type Enrolled = { passenger_id: string; first_name: string; last_name: string; face_descriptor_enc: string }

/** First other traveller whose stored face is the same person as `descriptor`, or null. */
export async function sameFaceAs(rows: Enrolled[], descriptor: number[], limit?: number): Promise<string | null> {
  limit ??= (await getSettings()).faceMatchDistance
  for (const row of rows) {
    try {
      if (faceDistance(decryptDescriptor(row.face_descriptor_enc), descriptor) <= limit) return `${row.first_name} ${row.last_name}`.trim()
    } catch { /* unreadable old key: skip */ }
  }
  return null
}

export class CheckInError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

/** Departure as an absolute time. Timetable times are treated as India time. */
export const departureAt = (date: string, time: string) => new Date(`${date}T${time.slice(0, 8)}+05:30`)

export async function issuePass(o: {
  bookingId: string; passengerId: string; flightInstanceId: string
  method: "digiyatra" | "desk"; descriptor?: number[]
}) {
  const r = await queryOne(
    `select b.id booking_id, b.pnr, b.status, b.user_id, p.id passenger_id, p.title, p.first_name, p.last_name,
            i.id instance_id, i.travel_date, i.gate, i.status flight_status,
            f.id flight_id, f.airline, f.flight_number, f.origin, f.destination, f.departure_time,
            s.seat_number, c.status checkin_status
     from bookings b
     join booking_passengers p on p.booking_id = b.id and p.id = $2
     join flight_instances i on i.id = $3 and i.id in (b.depart_flight_instance_id, b.return_flight_instance_id)
     join flights f on f.id = i.flight_id
     left join booking_seats s on s.booking_id = b.id and s.passenger_id = p.id and s.flight_instance_id = i.id
     left join smart_checkins c on c.passenger_id = p.id and c.flight_instance_id = i.id
     where b.id = $1`,
    [o.bookingId, o.passengerId, o.flightInstanceId]
  )
  if (!r) throw new CheckInError("That traveller or flight isn't on this booking.", 404)
  if (r.status !== "confirmed") throw new CheckInError("Only confirmed bookings can check in.", 409)
  if (r.flight_status === "CANCELLED") throw new CheckInError("This flight has been cancelled.", 409)
  if (r.checkin_status === "boarded") throw new CheckInError("This traveller has already boarded.", 409)
  const departs = departureAt(r.travel_date, r.departure_time)
  if (departs.getTime() < Date.now() && r.flight_status !== "DELAYED") throw new CheckInError("Check-in has closed: this flight has already departed.", 409)

  const passengerName = [r.title, r.first_name, r.last_name].filter(Boolean).join(" ")
  const flightNumber = r.flight_number || deriveFlightNumber(r.airline, r.flight_id)
  const expiresAt = new Date(departs.getTime() + 12 * 3_600_000) // covers a long delay
  // Checking in again replaces the earlier pass, so only the newest QR code opens the gate.
  // Read on the pool before the transaction, so the transaction never waits for a second connection.
  const faceLimit = (await getSettings()).faceMatchDistance
  const holder = o.descriptor && r.user_id ? await getProfileDescriptor(r.user_id) : null
  const { checkInId, token } = await tx(async (c) => {
    if (o.descriptor) {
      // One face, one traveller: serialise face check-ins per flight, then refuse a face that already
      // belongs to someone else on this flight or on this booking.
      await c.query("select pg_advisory_xact_lock(hashtext($1))", [r.instance_id])
      await c.query("update smart_checkins set face_descriptor_enc = null where expires_at < now() and face_descriptor_enc is not null")
      const others = await c.query<Enrolled>(
        `select c.passenger_id, p.first_name, p.last_name, c.face_descriptor_enc
         from smart_checkins c join booking_passengers p on p.id = c.passenger_id
         where c.passenger_id <> $3 and c.face_descriptor_enc is not null and c.status in ('registered', 'boarded')
           and (c.flight_instance_id = $1 or c.booking_id = $2)`,
        [r.instance_id, r.booking_id, r.passenger_id])
      const taken = await sameFaceAs(others.rows, o.descriptor, faceLimit)
      if (taken) throw new CheckInError(`This face is already checked in as ${taken}. Each traveller needs their own face scan.`, 409)
      const primary = await c.query("select is_primary_contact from booking_passengers where id = $1", [r.passenger_id])
      if (r.user_id && !primary.rows[0]?.is_primary_contact) {
        if (holder && faceDistance(holder, o.descriptor) <= faceLimit)
          throw new CheckInError("This is the account holder's face. Please scan this traveller's own face.", 409)
      }
    }
    const saved = await c.query(
      `insert into smart_checkins (booking_id, passenger_id, flight_instance_id, user_id, method, face_descriptor_enc, gate, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (passenger_id, flight_instance_id) do update set method = excluded.method, face_descriptor_enc = excluded.face_descriptor_enc,
         gate = excluded.gate, expires_at = excluded.expires_at, status = 'registered', issued_at = now(), updated_at = now()
       where smart_checkins.status <> 'boarded' returning id`,
      [r.booking_id, r.passenger_id, r.instance_id, r.user_id, o.method, o.descriptor ? encryptDescriptor(o.descriptor) : null, r.gate, expiresAt.toISOString()]
    )
    if (!saved.rows.length) throw new CheckInError("This traveller has already boarded.", 409)
    const id: string = saved.rows[0].id
    const pass = createPassToken(id)
    await c.query("update smart_checkins set token_hash = $2 where id = $1", [id, sha256(pass)])
    return { checkInId: id, token: pass }
  })
  return {
    checkInId, qrToken: token, method: o.method,
    details: {
      pnr: r.pnr, passengerName, flightNumber, airline: r.airline, origin: r.origin, destination: r.destination,
      travelDate: r.travel_date, departureTime: r.departure_time, seatNumber: r.seat_number ?? "—", gate: r.gate ?? "TBA",
    },
  }
}
