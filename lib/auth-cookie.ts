// Session cookies. The browser keeps them and sends them back, but page scripts can't read them (httpOnly),
// so a stolen script can't steal a session. SameSite=Lax plus the Origin check below block cross-site requests.
import type { NextResponse } from "next/server"
import { SITE_URL } from "@/lib/site"

export const USER_COOKIE = "navigo_session"
export const ADMIN_COOKIE = "navigo_admin"
export const USER_MAX_AGE = 7 * 24 * 60 * 60
export const ADMIN_MAX_AGE = 12 * 60 * 60

// Secure (https-only) whenever the site is served over https. A production build run on http://localhost
// (Run Navigo Fast) still works, because some browsers refuse secure cookies on plain http.
const secure = process.env.NODE_ENV === "production" && SITE_URL.startsWith("https://")

export function setSessionCookie(res: NextResponse, name: string, token: string, maxAge: number) {
  res.cookies.set({ name, value: token, httpOnly: true, sameSite: "lax", secure, path: "/", maxAge })
  return res
}

export function clearSessionCookie(res: NextResponse, name: string) {
  res.cookies.set({ name, value: "", httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0 })
  return res
}

/** Reads one cookie from a request without extra dependencies. */
export function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie")
  if (!raw) return null
  for (const part of raw.split(";")) {
    const i = part.indexOf("=")
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return null
}

/**
 * A request that changes something and authenticates with a cookie must come from our own pages.
 * Browsers always send Origin on cross-site POST/PUT/PATCH/DELETE, so a mismatch means another site sent it.
 */
export function sameOrigin(req: Request): boolean {
  const method = req.method.toUpperCase()
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true
  const origin = req.headers.get("origin") || req.headers.get("referer")
  if (!origin) return true // same-origin fetches from older browsers and server-to-server calls
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host")
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** The session token for this request: a Bearer header (scripts, kiosks) or the httpOnly cookie (browser). */
export function sessionToken(req: Request, cookie: string): string | null {
  const header = req.headers.get("authorization")
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null
  const fromCookie = readCookie(req, cookie)
  if (!fromCookie || !sameOrigin(req)) return null
  return fromCookie
}
