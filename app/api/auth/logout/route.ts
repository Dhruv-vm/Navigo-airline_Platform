import { NextResponse } from "next/server"
import { ADMIN_COOKIE, USER_COOKIE, clearSessionCookie } from "@/lib/auth-cookie"

/** Ends the session: ?scope=admin signs out of the staff console, otherwise the passenger app. */
export async function POST(req: Request) {
  const admin = new URL(req.url).searchParams.get("scope") === "admin"
  return clearSessionCookie(NextResponse.json({ message: "Logged out" }), admin ? ADMIN_COOKIE : USER_COOKIE)
}
