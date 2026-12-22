import { NextResponse } from "next/server"
import { adminRoute } from "@/lib/admin-auth"
import { fareBoard, fareHistory } from "@/lib/inventory"
import { aircraftConfig, CABIN_ORDER } from "@/lib/cabins"
import { getSettings } from "@/lib/settings"
import { query } from "@/lib/db"

const AIRCRAFT = ["Airbus A320neo", "Boeing 787-9", "Boeing 777-300ER", "Airbus A380"]

// GET ?days=7&origin=DEL&route=DEL-BLR -> live fare board (same engine as search), fare history and simulator inputs.
export const GET = adminRoute("pricing", async (req) => {
  const p = new URL(req.url).searchParams
  const days = Math.min(14, Math.max(1, Number(p.get("days")) || 7))
  const origin = /^[A-Z]{3}$/.test(p.get("origin") ?? "") ? p.get("origin")! : undefined
  const route = /^[A-Z]{3}-[A-Z]{3}$/.test(p.get("route") ?? "") ? p.get("route")! : null
  const [board, settings, routes] = await Promise.all([
    fareBoard({ days, origin }),
    getSettings(),
    query<{ origin: string; destination: string }>("select distinct origin, destination from flights where active order by 1, 2"),
  ])
  const history = route ? await fareHistory(route, 30) : []
  return NextResponse.json({
    settings, board, history,
    origins: [...new Set(routes.map((r) => r.origin))],
    routes: routes.map((r) => `${r.origin}-${r.destination}`),
    aircraft: AIRCRAFT.map((name) => {
      const c = aircraftConfig(name)
      return { name, cabins: CABIN_ORDER.map((cabin) => ({ cabin, seats: c[cabin].total, upgrade: c[cabin].price })) }
    }),
  })
})
