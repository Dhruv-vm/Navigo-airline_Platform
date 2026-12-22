import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { getPoints } from "@/lib/points"

/** The signed-in traveller's NavPoints balance. Only the server changes it (on payment). */
export async function GET(req: Request) {
  const user = getUserFromRequest(req)
  if (!user || user.isAdmin) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  return NextResponse.json({ balance: await getPoints(user.userId) }, { headers: { "Cache-Control": "no-store" } })
}
