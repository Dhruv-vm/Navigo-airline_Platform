import { NextResponse } from "next/server"
import { lowestFares } from "@/lib/inventory"
import { dateIST } from "@/lib/flight-utils"

// GET /api/fares/outlook?origin=DEL&destination=BLR -> [{ date, price }] for the next 31 days.
// price is the lowest all-in fare (fare + tax + fee) for one adult, or null when nothing flies or it's sold out.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const origin = p.get("origin")?.toUpperCase() ?? ""
  const destination = p.get("destination")?.toUpperCase() ?? ""
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || origin === destination) {
    return NextResponse.json({ error: "Choose two different cities." }, { status: 400 })
  }
  try {
    const fares = await lowestFares(origin, destination, 31, dateIST())
    return NextResponse.json(fares, { headers: { "Cache-Control": "private, max-age=30" } })
  } catch (err) {
    console.error("Fare outlook failed:", err)
    return NextResponse.json({ error: "Fares are unavailable right now. Please try again." }, { status: 500 })
  }
}
