import { NextResponse } from "next/server"
import { MAX_DAYS_AHEAD } from "@/lib/inventory"
import { dateIST } from "@/lib/flight-utils"
import { searchFlights } from "@/lib/search"

// GET /api/flights?origin=DEL&destination=BLR&depart=YYYY-MM-DD
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const origin = searchParams.get("origin")?.toUpperCase()
  const destination = searchParams.get("destination")?.toUpperCase()
  const date = searchParams.get("depart") || searchParams.get("date") || ""

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) {
    return NextResponse.json({ error: "A travel date is required to search flights." }, { status: 400 })
  }
  if (!origin || !destination) {
    return NextResponse.json({ error: "Choose where you're flying from and to." }, { status: 400 })
  }
  const today = dateIST()
  if (date < today || date > dateIST(MAX_DAYS_AHEAD)) {
    return NextResponse.json({ error: "Flights can be booked from today up to 11 months ahead." }, { status: 400 })
  }

  try {
    return NextResponse.json(await searchFlights(origin, destination, date))
  } catch (err) {
    console.error("Flight search failed:", err)
    return NextResponse.json({ error: "Flight search is unavailable right now. Please try again." }, { status: 500 })
  }
}
