import { NextResponse } from "next/server"
import { liveFare } from "@/lib/inventory"
import { db, queryOne } from "@/lib/db"
import { INFANT_FARE, deriveFlightNumber } from "@/lib/flight-utils"
import { getUserFromRequest } from "@/lib/auth"

// Rows from lib/db's query builder are untyped JSON; this route only reads named columns from them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any

// POST /api/bookings
//
// Creates (or updates, if bookingId is passed) a draft booking row plus its
// passenger rows. Requires a logged-in user — the booking is always tied to
// the caller's user_id, and updates are scoped to bookings that user
// actually owns, so one user can never edit or overwrite another user's
// draft by guessing a bookingId.
//
type PassengerPayload = {
  type: string
  age?: number
  title: string
  firstName: string
  middleName?: string
  lastName: string
  dob: string
  gender: string
  nationality: string
  frequentFlyer?: string
  email?: string
  countryCode?: string
  mobile?: string
  isPrimaryContact: boolean
}

type BookingPayload = {
  bookingId?: string
  departFlightInstanceId: string
  returnFlightInstanceId?: string | null
  passengers: PassengerPayload[]
  baseFare: number
  taxesAndFees: number
  seatSelectionPrice: number
  mealsPrice: number
  totalPrice: number
  saveForNextTime?: boolean // optional: also upsert into saved_passengers
}

export async function POST(req: Request) {
  try {
    const user = getUserFromRequest(req)
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const body = (await req.json()) as BookingPayload

    if (!body.departFlightInstanceId || !Array.isArray(body.passengers) || body.passengers.length === 0) {
      return NextResponse.json({ error: "Missing required booking fields" }, { status: 400 })
    }

    const instanceIds = [body.departFlightInstanceId, body.returnFlightInstanceId].filter(Boolean) as string[]
    const { data: found } = await db.from("flight_instances").select("id, status").in("id", instanceIds)
    if (!found || found.length !== new Set(instanceIds).size || found.some((i: { status: string }) => i.status === "CANCELLED")) {
      return NextResponse.json({ error: "This flight is no longer available. Please search again." }, { status: 409 })
    }

    // Traveller types: adults (12+) and children (2-11) take a seat and pay the fare; infants (under 2) sit on
    // an adult's lap for INFANT_FARE per flight. Ages are checked against the date of the last flight.
    if (body.passengers.length > 9 + 9) return NextResponse.json({ error: "Book up to 9 seats at a time." }, { status: 400 })
    const { data: dates } = await db.from("flight_instances").select("travel_date").in("id", instanceIds)
    const lastDay = String((dates ?? []).map((d: { travel_date: string }) => String(d.travel_date).slice(0, 10)).sort().pop() ?? "")
    const ageOn = (dob: string) => {
      const b = new Date(`${String(dob).slice(0, 10)}T00:00:00Z`), t = new Date(`${lastDay}T00:00:00Z`)
      if (isNaN(+b) || isNaN(+t)) return -1
      return t.getUTCFullYear() - b.getUTCFullYear() - (t.getUTCMonth() < b.getUTCMonth() || (t.getUTCMonth() === b.getUTCMonth() && t.getUTCDate() < b.getUTCDate()) ? 1 : 0)
    }
    for (const p of body.passengers) {
      p.type = ["adult", "child", "infant"].includes(p.type) ? p.type : "adult"
      const age = ageOn(p.dob)
      const name = `${p.firstName ?? ""}`.trim() || "A traveller"
      if (age < 0) return NextResponse.json({ error: `${name}'s date of birth is missing.` }, { status: 400 })
      if (p.type === "adult" && age < 12) return NextResponse.json({ error: `${name} is under 12 on the day of travel. Book them as a child or infant.` }, { status: 400 })
      if (p.type === "child" && (age < 2 || age > 11)) return NextResponse.json({ error: `${name} must be 2 to 11 on the day of travel to fly as a child.` }, { status: 400 })
      if (p.type === "infant" && age >= 2) return NextResponse.json({ error: `${name} is 2 or older on the day of travel and needs their own seat.` }, { status: 400 })
    }
    const adults = body.passengers.filter((p) => p.type === "adult").length
    const infants = body.passengers.filter((p) => p.type === "infant").length
    if (!adults) return NextResponse.json({ error: "Every booking needs at least one adult (12 or over)." }, { status: 400 })
    if (infants > adults) return NextResponse.json({ error: "Each infant needs an adult to sit with. Add an adult or remove an infant." }, { status: 400 })
    if (body.passengers.length - infants > 9) return NextResponse.json({ error: "Book up to 9 seats at a time." }, { status: 400 })

    // The fare is always worked out here from live demand and dates. The price the browser shows is only
    // checked against it: if the fare moved since search, the traveller is told before anything is saved.
    const pax = body.passengers.length - infants
    const infantBase = INFANT_FARE * instanceIds.length * infants
    // Fare lock: a draft for the same flights that's still inside its 15-minute hold keeps the fare it was quoted.
    let locked: { base: number; taxes: number } | null = null
    if (body.bookingId) {
      const d = await queryOne<{ base_fare: number; taxes_and_fees: number; passenger_count: number; infants: number; depart_flight_instance_id: string; return_flight_instance_id: string | null; hold_expires_at: string | null; updated_at: string }>(
        `select base_fare, taxes_and_fees, passenger_count, depart_flight_instance_id, return_flight_instance_id, hold_expires_at, updated_at,
           (select count(*)::int from booking_passengers p where p.booking_id = bookings.id and p.passenger_type = 'infant') infants
         from bookings where id = $1 and user_id = $2 and status = 'draft'`, [body.bookingId, user.userId])
      const fresh = d && (d.hold_expires_at ? Date.parse(d.hold_expires_at) > Date.now() : Date.now() - Date.parse(d.updated_at) < 15 * 60_000)
      if (d && fresh && d.depart_flight_instance_id === body.departFlightInstanceId && (d.return_flight_instance_id ?? null) === (body.returnFlightInstanceId || null) && Number(d.passenger_count) > 0) {
        // Per seated traveller; infants' flat fares are added back below.
        const seated = Math.max(1, Number(d.passenger_count) - Number(d.infants || 0))
        const legs = d.return_flight_instance_id ? 2 : 1
        locked = { base: (Number(d.base_fare) - INFANT_FARE * legs * Number(d.infants || 0)) / seated, taxes: Number(d.taxes_and_fees) / seated }
      }
    }
    const fares: Record<string, { final_price: number; tax_amount: number; fee_amount: number }> = {}
    if (!locked) for (const id of instanceIds) {
      const f = await liveFare(id)
      if (!f) return NextResponse.json({ error: "This flight is no longer available. Please search again." }, { status: 409 })
      fares[id] = f
    }
    const serverBase = (locked ? Math.round(locked.base * pax) : Object.values(fares).reduce((n, f) => n + f.final_price, 0) * pax) + infantBase
    const serverTaxes = locked ? Math.round(locked.taxes * pax) : Object.values(fares).reduce((n, f) => n + f.tax_amount + f.fee_amount, 0) * pax
    const serverTotal = serverBase + serverTaxes
    if (Math.abs(serverTotal - Number(body.totalPrice || 0)) > 1) {
      return NextResponse.json({
        error: `The fare just changed to ₹${serverTotal.toLocaleString("en-IN")} for ${pax} ${pax === 1 ? "traveller" : "travellers"}. Check the new total and continue.`,
        conflict: { fares, total: serverTotal },
      }, { status: 409 })
    }

    const primaryContact = body.passengers.find((p) => p.isPrimaryContact)

    const bookingRow = {
      user_id: user.userId, // ✅ booking is now always linked to the logged-in user
      depart_flight_instance_id: body.departFlightInstanceId,
      return_flight_instance_id: body.returnFlightInstanceId || null,
      passenger_count: body.passengers.length,
      base_fare: serverBase,
      taxes_and_fees: serverTaxes,
      seat_selection_price: 0, // seats are priced by the seats API when they're held
      meals_price: 0,
      total_price: serverTotal,
      status: "draft" as const,
      contact_email: primaryContact?.email || null,
      contact_mobile: primaryContact?.mobile || null,
    }

    let bookingId = body.bookingId

    if (bookingId) {
      // ✅ scoped to user_id — a user can only ever update their own draft
      const { error: updateError, data: updated } = await db
        .from("bookings")
        .update(bookingRow)
        .eq("id", bookingId)
        .eq("user_id", user.userId)
        .eq("status", "draft")
        .select("id")

      if (updateError) {
        console.error("BOOKING UPDATE ERROR:", updateError)
        return NextResponse.json({ error: "Failed to update draft booking" }, { status: 500 })
      }

      if (!updated || updated.length === 0) {
        console.warn(
          `Draft booking ${bookingId} not found/owned/draft for user ${user.userId}. Creating a new draft instead.`
        )
        bookingId = undefined
      } else {
        const { error: deleteError } = await db
          .from("booking_passengers")
          .delete()
          .eq("booking_id", bookingId)

        if (deleteError) {
          console.error("PASSENGER DELETE ERROR:", deleteError)
          return NextResponse.json({ error: "Failed to update passengers" }, { status: 500 })
        }
      }
    }

    if (!bookingId) {
      const { data: inserted, error: insertError } = await db
        .from("bookings")
        .insert(bookingRow)
        .select("id")
        .single()

      if (insertError || !inserted) {
        console.error("BOOKING INSERT ERROR:", insertError)
        return NextResponse.json({ error: "Failed to create booking" }, { status: 500 })
      }

      bookingId = inserted.id
    }

    const passengerRows = body.passengers.map((p, index) => ({
      booking_id: bookingId,
      passenger_index: index,
      passenger_type: p.type || "adult",
      age: p.age ?? null,
      title: p.title,
      first_name: p.firstName,
      middle_name: p.middleName || null,
      last_name: p.lastName,
      date_of_birth: p.dob || null,
      gender: p.gender,
      nationality: p.nationality,
      frequent_flyer: p.frequentFlyer || null,
      email: p.email || null,
      country_code: p.countryCode || null,
      mobile: p.mobile || null,
      is_primary_contact: p.isPrimaryContact,
    }))

    const { data: insertedPassengers, error: passengerError } = await db
      .from("booking_passengers")
      .insert(passengerRows)
      .select("id, passenger_index, passenger_type, title, first_name, middle_name, last_name, date_of_birth, gender, nationality, frequent_flyer, is_primary_contact")

    if (passengerError) {
      return NextResponse.json({ error: "Failed to save passenger details" }, { status: 500 })
    }

    // ✅ Optionally save/update this user's passenger book for next time.
    // This is a SEPARATE table from booking_passengers, so it never touches
    // the historical record of this (or any past) booking.
    if (body.saveForNextTime) {
      const savedRows = body.passengers.map((p) => ({
        user_id: user.userId,
        title: p.title,
        first_name: p.firstName,
        middle_name: p.middleName || null,
        last_name: p.lastName,
        date_of_birth: p.dob || null,
        gender: p.gender,
        nationality: p.nationality,
        frequent_flyer: p.frequentFlyer || null,
        updated_at: new Date().toISOString(),
      }))

      const { error: savedError } = await db
        .from("saved_passengers")
        .upsert(savedRows, { onConflict: "user_id,first_name,last_name,date_of_birth" })

      if (savedError) {
        // Non-fatal — the booking itself already succeeded, just log it.
        console.error("SAVED PASSENGER UPSERT ERROR:", savedError)
      }
    }

    const orderedPassengers = (insertedPassengers || []).sort(
      (a: { passenger_index: number }, b: { passenger_index: number }) => (a.passenger_index ?? 0) - (b.passenger_index ?? 0)
    )

    return NextResponse.json({ bookingId, passengers: orderedPassengers })
  } catch (err) {
    console.error("BOOKINGS SERVER ERROR:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

// ---------------------------------------------------------------------------
// GET /api/bookings
//
// Returns each of the user's bookings with EVERY leg (departure, and
// return if it's a round trip) and EVERY passenger, plus each passenger's
// per-leg seat. This is what the dashboard needs to build leg/passenger
// tabs instead of a single flattened row.
//
// ---------------------------------------------------------------------------
export async function GET(req: Request) {
  try {
    const user = getUserFromRequest(req)
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    // 1. Fetch user bookings + child rows strictly isolated by user_id
    const { data: rawBookings, error: bErr } = await db
      .from("bookings")
      .select("*, booking_passengers(*), booking_seats(*)")
      .eq("user_id", user.userId)
      .order("created_at", { ascending: false })

    if (bErr) {
      console.error("BOOKINGS GET ERROR:", bErr)
      return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 })
    }

    // 2. Fetch associated flight instances and flights
    const instanceIds = Array.from(
      new Set(
        (rawBookings || [])
          .flatMap((b: Row) => [b.depart_flight_instance_id, b.return_flight_instance_id])
          .filter(Boolean)
      )
    )

    let instanceMap = new Map<string, Row>()
    if (instanceIds.length > 0) {
      const { data: instances, error: instErr } = await db
        .from("flight_instances")
        .select("*, flights(*)")
        .in("id", instanceIds)

      if (!instErr && instances) {
        instanceMap = new Map(instances.map((i: Row) => [i.id, i]))
      }
    }

    // 3. Map into clean frontend Booking objects
    const bookings = (rawBookings || []).map((b: Row) => {
      const depInst = instanceMap.get(b.depart_flight_instance_id)
      const depFlight = depInst?.flights
      const retInst = b.return_flight_instance_id ? instanceMap.get(b.return_flight_instance_id) : null
      const retFlight = retInst?.flights
      const isRoundTrip = !!retInst

      const legs = [
        depInst && {
          legLabel: isRoundTrip ? "Departure" : null,
          flightInstanceId: depInst.id,
          airline: depFlight?.airline || "Navigo Airlines",
          flightNumber: depFlight?.flight_number || deriveFlightNumber(depFlight?.airline, depInst.flight_id),
          origin: depFlight?.origin || "DEL",
          destination: depFlight?.destination || "BLR",
          travelDate: depInst.travel_date,
          departureTime: depFlight?.departure_time || undefined,
          arrivalTime: depFlight?.arrival_time || undefined,
          aircraft: depFlight?.aircraft || undefined,
          gate: depInst.gate || "TBA",
          operationalStatus: depInst.status || "SCHEDULED",
        },
        retInst && {
          legLabel: "Return",
          flightInstanceId: retInst.id,
          airline: retFlight?.airline || "Navigo Airlines",
          flightNumber: retFlight?.flight_number || deriveFlightNumber(retFlight?.airline, retInst.flight_id),
          origin: retFlight?.origin || "BLR",
          destination: retFlight?.destination || "DEL",
          travelDate: retInst.travel_date,
          departureTime: retFlight?.departure_time || undefined,
          arrivalTime: retFlight?.arrival_time || undefined,
          aircraft: retFlight?.aircraft || undefined,
          gate: retInst.gate || "TBA",
          operationalStatus: retInst.status || "SCHEDULED",
        },
      ].filter(Boolean)

      const passengers = (b.booking_passengers || [])
        .slice()
        .sort((a: Row, bb: Row) => (a.is_primary_contact === bb.is_primary_contact ? 0 : a.is_primary_contact ? -1 : 1))
        .map((p: Row) => ({
          id: p.id,
          name: `${p.title ? p.title + " " : ""}${p.first_name || ""} ${p.last_name || ""}`.trim() || "Traveler",
          type: p.passenger_type || "adult",
          isPrimary: !!p.is_primary_contact,
        }))

      const seats = (b.booking_seats || []).map((s: Row) => ({
        flightInstanceId: s.flight_instance_id,
        passengerId: s.passenger_id,
        seatNumber: s.seat_number,
        cabinClass: s.cabin_class,
      }))

      // earliest leg date drives upcoming/past classification on the dashboard
      const earliestTravelDate = legs.reduce((min: string | null, leg: Row) => {
        if (!leg?.travelDate) return min
        return !min || leg.travelDate < min ? leg.travelDate : min
      }, null as string | null) || depInst?.travel_date || b.created_at?.split("T")[0]

      return {
        id: b.id,
        pnr: b.pnr || undefined,
        status: b.status,
        totalPrice: b.total_price ?? b.paid_amount ?? undefined,
        paidAmount: b.paid_amount ?? b.total_price ?? undefined,
        paymentMethod: b.payment_method ?? undefined,
        paidAt: b.paid_at ?? undefined,
        createdAt: b.created_at ?? undefined,
        travelDate: earliestTravelDate,
        legs,
        passengers,
        seats,
      }
    })

    return NextResponse.json(bookings)
  } catch (err) {
    console.error("BOOKINGS GET SERVER ERROR:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}