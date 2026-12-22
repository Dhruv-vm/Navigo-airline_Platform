"use client"

import { useCallback, useEffect, useState } from "react"
import type { AdminRole } from "@/lib/admin-roles"

// The admin session is an httpOnly cookie. Only the display details (name, role) are kept here.
const SESSION = "navigo_admin_session"

export type AdminSession = { id: string; name: string; email: string; role: AdminRole }

export function getAdminSession(): AdminSession | null {
  try {
    localStorage.removeItem("navigo_admin_token") // from before the cookie change
    const raw = localStorage.getItem(SESSION)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export function saveAdminSession(admin: AdminSession) {
  localStorage.setItem(SESSION, JSON.stringify(admin))
}
export function clearAdminSession() {
  localStorage.removeItem(SESSION)
  void fetch("/api/auth/logout?scope=admin", { method: "POST" }).catch(() => {})
}

/** Calls an admin API. Throws an Error with a readable message; an expired session goes back to sign-in. */
export async function adminFetch<T = any>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const res = await fetch(url, {
    method: init.method,
    headers: { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) {
    clearAdminSession()
    window.location.replace("/admin/login")
  }
  if (!res.ok) throw new Error(data.error || "Request failed")
  return data as T
}

/** Loads an admin endpoint, with optional auto-refresh. */
export function useAdminData<T = any>(url: string | null, refreshMs = 0) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null })
  const reload = useCallback(async () => {
    if (!url) return
    try {
      setState({ url, data: await adminFetch<T>(url), error: null })
    } catch (e) {
      setState((s) => ({ url, data: s.url === url ? s.data : null, error: (e as Error).message }))
    }
  }, [url])
  useEffect(() => {
    const first = setTimeout(reload, 0)
    const timer = refreshMs ? setInterval(reload, refreshMs) : undefined
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [reload, refreshMs])
  return { data: state.data, error: state.error, loading: !!url && state.url !== url && !state.error, reload }
}
