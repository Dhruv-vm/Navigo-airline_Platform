import { NextResponse } from "next/server"
import { cheapestFrom } from "@/lib/deals"
import { airports } from "@/lib/airports"

// GET /api/deals?origin=DEL -> cheapest fare to every destination from that city
export async function GET(req: Request) {
  const origin = new URL(req.url).searchParams.get("origin")?.toUpperCase() ?? "DEL"
  if (!airports.some((a) => a.code === origin)) return NextResponse.json({ error: "Unknown city" }, { status: 400 })
  try {
    return NextResponse.json({ origin, deals: await cheapestFrom(origin) }, { headers: { "Cache-Control": "private, max-age=60" } })
  } catch (err) {
    console.error("Deals failed:", err)
    return NextResponse.json({ error: "Deals are unavailable right now" }, { status: 500 })
  }
}
