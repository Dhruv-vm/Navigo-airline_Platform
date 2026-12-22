import { NextResponse } from "next/server"
import { query } from "@/lib/db"

// GET /api/flights/gate?ids=a,b -> { gates: { [flightInstanceId]: gate } }
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50)
  if (!ids.length) return NextResponse.json({ error: "Missing ids" }, { status: 400 })
  try {
    const rows = await query<{ id: string; gate: string | null }>("select id, gate from flight_instances where id = any($1)", [ids])
    return NextResponse.json({ gates: Object.fromEntries(rows.filter((r) => r.gate).map((r) => [r.id, r.gate])) })
  } catch (err) {
    console.error("Gate lookup failed:", err)
    return NextResponse.json({ error: "Failed to look up gate assignments" }, { status: 500 })
  }
}
