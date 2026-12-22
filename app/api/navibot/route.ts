import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { answer, type Ctx } from "@/lib/navibot"

const CODE = /^[A-Z]{3}$/
const clean = (c: unknown): Ctx => {
  const v = (c && typeof c === "object" ? c : {}) as Record<string, unknown>
  return {
    origin: typeof v.origin === "string" && CODE.test(v.origin) ? v.origin : undefined,
    destination: typeof v.destination === "string" && CODE.test(v.destination) ? v.destination : undefined,
    date: typeof v.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : undefined,
    pax: Number.isInteger(v.pax) && (v.pax as number) >= 1 && (v.pax as number) <= 9 ? (v.pax as number) : undefined,
    slot: ["early", "morning", "afternoon", "evening", "night"].includes(v.slot as string) ? (v.slot as Ctx["slot"]) : null,
    sort: ["best", "price", "fast", "early", "late"].includes(v.sort as string) ? (v.sort as Ctx["sort"]) : undefined,
    maxPrice: typeof v.maxPrice === "number" && v.maxPrice > 0 ? v.maxPrice : null,
    nonstop: v.nonstop === true,
    airline: typeof v.airline === "string" ? v.airline.slice(0, 40) : null,
    ask: v.ask === "from" || v.ask === "to" ? v.ask : undefined,
  }
}

// POST /api/navibot { query, ctx } -> { reply, widget?, suggestions?, ctx? }
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const user = getUserFromRequest(req)
    const text = String(body.query ?? "").trim().slice(0, 300)
    return NextResponse.json(await answer(text, clean(body.ctx), user && !user.isAdmin ? user.userId : null))
  } catch (err) {
    console.error("NaviBot failed:", err)
    return NextResponse.json({ reply: "I couldn't reach the flight system. Please try again in a moment." }, { status: 500 })
  }
}
