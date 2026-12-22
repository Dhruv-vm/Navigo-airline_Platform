// Server-only admin identity, authorisation and audit trail.
import crypto from "crypto"
import jwt from "jsonwebtoken"
import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { getJwtSecret } from "@/lib/secret"
import { ADMIN_ROLES_META, hasAdminPermission, type AdminModule, type AdminRole } from "@/lib/admin-roles"
import { ADMIN_COOKIE, sessionToken } from "@/lib/auth-cookie"

export type { AdminRole } from "@/lib/admin-roles"
export type AdminIdentity = { id: string; name: string; email: string; role: AdminRole }

export const ADMIN_ACCOUNTS: AdminIdentity[] = [
  { id: "adm-dhruv", name: "Dhruv", email: "admin@navigo.app", role: "SUPER_ADMIN" },
  { id: "adm-ops", name: "Flight Operations", email: "ops@navigo.app", role: "FLIGHT_OPERATIONS" },
  { id: "adm-agent", name: "Reservations Desk", email: "agent@navigo.app", role: "BOOKING_AGENT" },
  { id: "adm-finance", name: "Finance Desk", email: "finance@navigo.app", role: "FINANCE" },
  { id: "adm-gate", name: "Gate Desk", email: "gate@navigo.app", role: "GATE_STAFF" },
]

const isProduction = process.env.NODE_ENV === "production"
/** One-click role logins: always in development, in production only if ALLOW_DEMO_ADMIN=true. */
export const demoAdminEnabled = () => !isProduction || process.env.ALLOW_DEMO_ADMIN === "true"

/** Password comes from ADMIN_PASSWORD. "admin" works only where demo logins are enabled. */
export function verifyAdminCredentials(email: string, password: string): AdminIdentity | null {
  const account = ADMIN_ACCOUNTS.find((a) => a.email === email.trim().toLowerCase())
  const expected = process.env.ADMIN_PASSWORD || (demoAdminEnabled() ? "admin" : "")
  if (!account || !expected) return null
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest()
  return crypto.timingSafeEqual(hash(password), hash(expected)) ? account : null
}

export const signAdminToken = (a: AdminIdentity) =>
  jwt.sign({ userId: a.id, email: a.email, role: a.role, name: a.name, isAdmin: true }, getJwtSecret(), { expiresIn: "12h" })

export function getAdminFromRequest(req: Request): AdminIdentity | null {
  const token = sessionToken(req, ADMIN_COOKIE)
  if (!token) return null
  try {
    const t = jwt.verify(token, getJwtSecret()) as Record<string, unknown>
    if (t.isAdmin !== true || !(String(t.role) in ADMIN_ROLES_META)) return null
    return { id: String(t.userId), name: String(t.name || t.email), email: String(t.email), role: t.role as AdminRole }
  } catch {
    return null
  }
}

type Handler<C> = (req: Request, admin: AdminIdentity, ctx: C) => Promise<Response>

/** Wraps a route so it needs a valid admin token with access to one of these modules. */
export function adminRoute<C = unknown>(modules: AdminModule | AdminModule[], handler: Handler<C>) {
  return async (req: Request, ctx: C) => {
    const admin = getAdminFromRequest(req)
    if (!admin) return NextResponse.json({ error: "Please sign in to the admin console." }, { status: 401 })
    if (![modules].flat().some((m) => hasAdminPermission(admin.role, m))) {
      return NextResponse.json({ error: `Your role (${ADMIN_ROLES_META[admin.role].label}) doesn't have access to this.` }, { status: 403 })
    }
    try {
      return await handler(req, admin, ctx)
    } catch (err) {
      if (err instanceof AdminError) return NextResponse.json({ error: err.message }, { status: err.status })
      console.error(`[admin] ${req.method} ${new URL(req.url).pathname}`, err)
      return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
    }
  }
}

export class AdminError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

export async function audit(admin: AdminIdentity, action: string, target: string, details?: unknown) {
  await query("insert into admin_audit_logs (admin_id, admin_name, role, action, target, details) values ($1,$2,$3,$4,$5,$6)", [
    admin.id, admin.name, admin.role, action, target, details ? JSON.stringify(details) : null,
  ])
}
