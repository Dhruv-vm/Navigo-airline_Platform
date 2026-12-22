import { NextResponse } from "next/server"
import { ADMIN_ACCOUNTS, audit, demoAdminEnabled, signAdminToken } from "@/lib/admin-auth"
import { ADMIN_COOKIE, ADMIN_MAX_AGE, setSessionCookie } from "@/lib/auth-cookie"

export async function GET() {
  return NextResponse.json({ enabled: demoAdminEnabled() })
}

// One-click role sign-in for demos. Off in production unless ALLOW_DEMO_ADMIN=true.
export async function POST(req: Request) {
  if (!demoAdminEnabled()) return NextResponse.json({ error: "Demo sign-in is turned off." }, { status: 403 })
  const { role } = await req.json().catch(() => ({}))
  const admin = ADMIN_ACCOUNTS.find((a) => a.role === role)
  if (!admin) return NextResponse.json({ error: "Unknown role" }, { status: 400 })
  await audit(admin, "SIGN_IN", "Admin console", { method: "demo" })
  return setSessionCookie(NextResponse.json({ admin }), ADMIN_COOKIE, signAdminToken(admin), ADMIN_MAX_AGE)
}
