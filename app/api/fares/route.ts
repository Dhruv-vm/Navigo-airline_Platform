import { NextResponse } from "next/server"
import { lowestFares } from "@/lib/inventory"
import { dateIST } from "@/lib/flight-utils"

// GET /api/fares?origin=DEL&destination=BLR&days=7&from=YYYY-MM-DD -> lowest all-in fare per day
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const origin = p.get("origin")?.toUpperCase() ?? ""
  const destination = p.get("destination")?.toUpperCase() ?? ""
  const days = Math.min(62, Math.max(1, Number(p.get("days")) || 7))
  const from = p.get("from")
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) {
    return NextResponse.json({ error: "origin and destination are required" }, { status: 400 })
  }
  const start = from && /^\d{4}-\d{2}-\d{2}$/.test(from) && from > dateIST() ? from : dateIST()
  try {
    return NextResponse.json({ origin, destination, fares: await lowestFares(origin, destination, days, start) })
  } catch (err) {
    console.error("Fares failed:", err)
    return NextResponse.json({ error: "Fares are unavailable right now" }, { status: 500 })
  }
}
