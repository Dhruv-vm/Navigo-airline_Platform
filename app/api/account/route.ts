import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { getUserFromRequest } from "@/lib/auth"
import { query, tx } from "@/lib/db"
import { USER_COOKIE, clearSessionCookie } from "@/lib/auth-cookie"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"
import { schemaReady } from "@/lib/migrate"

// The signed-in traveller's own account.
//   GET     profile and counts
//   PATCH   { name, phone }                         edit profile
//   PATCH   { currentPassword, newPassword }        change password
//   DELETE  { password }                            delete the account (bookings stay, with personal details removed)

const signedIn = (req: Request) => {
  const u = getUserFromRequest(req)
  return u && !u.isAdmin ? u : null
}

export async function GET(req: Request) {
  const user = signedIn(req)
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  await schemaReady()
  const [me] = await query<{ id: string; name: string; email: string; phone: string | null; created_at: string; nav_points: number }>(
    "select id, name, email, phone, created_at, nav_points from users where id = $1 and deleted_at is null", [user.userId])
  if (!me) return NextResponse.json({ error: "Account not found." }, { status: 404 })
  const [{ trips }] = await query<{ trips: number }>("select count(*)::int trips from bookings where user_id = $1 and status = 'confirmed'", [user.userId])
  return NextResponse.json({ user: { ...me, trips } }, { headers: { "Cache-Control": "no-store" } })
}

export async function PATCH(req: Request) {
  const user = signedIn(req)
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  if (body.newPassword !== undefined) {
    const blocked = await limit([["password-change", user.userId, 6, 15 * 60_000], ["password-ip", clientIp(req), LIMITS.loginIp, LIMITS.loginWindow]])
    if (blocked) return blocked
    if (String(body.newPassword).length < 8) return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 })
    const [row] = await query<{ password: string }>("select password from users where id = $1", [user.userId])
    if (!row || !(await bcrypt.compare(String(body.currentPassword ?? ""), row.password))) return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 })
    await query("update users set password = $2, reset_token = null, reset_token_expiry = null, updated_at = now() where id = $1", [user.userId, await bcrypt.hash(String(body.newPassword), 10)])
    return NextResponse.json({ ok: true, message: "Password changed." })
  }
  const name = String(body.name ?? "").trim().replace(/\s+/g, " ")
  const phone = String(body.phone ?? "").replace(/[\s-]/g, "")
  if (!/^[\p{L} .'-]{2,80}$/u.test(name)) return NextResponse.json({ error: "Enter your name as on your ID." }, { status: 400 })
  if (phone && !/^\+?\d{10,14}$/.test(phone)) return NextResponse.json({ error: "Enter a 10-digit mobile number." }, { status: 400 })
  await query("update users set name = $2, phone = $3, updated_at = now() where id = $1", [user.userId, name, phone || null])
  return NextResponse.json({ ok: true, message: "Profile saved." })
}

export async function DELETE(req: Request) {
  const user = signedIn(req)
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const blocked = await limit([["delete-account", user.userId, 5, 15 * 60_000]])
  if (blocked) return blocked
  const { password } = await req.json().catch(() => ({}))
  const [row] = await query<{ password: string }>("select password from users where id = $1 and deleted_at is null", [user.userId])
  if (!row || !(await bcrypt.compare(String(password ?? ""), row.password))) return NextResponse.json({ error: "Your password isn't right." }, { status: 400 })
  const [{ upcoming }] = await query<{ upcoming: number }>(
    `select count(*)::int upcoming from bookings b join flight_instances i on i.id = b.depart_flight_instance_id
     where b.user_id = $1 and b.status = 'confirmed' and i.travel_date >= current_date`, [user.userId])
  if (upcoming) return NextResponse.json({ error: `You have ${upcoming} upcoming ${upcoming === 1 ? "trip" : "trips"}. Cancel ${upcoming === 1 ? "it" : "them"} first, or wait until after you fly.` }, { status: 409 })
  await schemaReady()
  await tx(async (c) => {
    await c.query("delete from saved_passengers where user_id = $1", [user.userId])
    await c.query("delete from user_biometric_profiles where user_id = $1", [user.userId])
    await c.query("update smart_checkins set face_descriptor_enc = null where booking_id in (select id from bookings where user_id = $1)", [user.userId])
    // Past bookings are kept for accounts and tax records, but no longer point at a person.
    await c.query("update bookings set contact_email = null, contact_mobile = null where user_id = $1", [user.userId])
    await c.query(
      `update users set name = 'Deleted account', email = 'deleted-' || id || '@navigo.invalid', phone = null,
         password = '!', reset_token = null, reset_token_expiry = null, nav_points = 0, deleted_at = now(), updated_at = now() where id = $1`, [user.userId])
  })
  return clearSessionCookie(NextResponse.json({ ok: true }), USER_COOKIE)
}
