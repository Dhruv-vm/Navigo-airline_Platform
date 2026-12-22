import jwt from "jsonwebtoken"
import { getJwtSecret } from "@/lib/secret"
import { USER_COOKIE, sessionToken } from "@/lib/auth-cookie"

export type AuthUser = { userId: string; email: string; isAdmin?: boolean; role?: string }

/** Verifies the session cookie (or a Bearer header from scripts). Null means not logged in. */
export function getUserFromRequest(req: Request): AuthUser | null {
  const token = sessionToken(req, USER_COOKIE)
  if (!token) return null
  try {
    return jwt.verify(token, getJwtSecret()) as AuthUser
  } catch {
    return null
  }
}
