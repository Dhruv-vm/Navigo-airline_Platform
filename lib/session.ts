"use client"

import { useSyncExternalStore } from "react"

export type SessionUser = { id: string; name: string; email: string; isAdmin?: boolean }
type State = { status: "loading" | "guest" | "user"; user: SessionUser | null }

// The session itself is an httpOnly cookie that scripts can't read. The browser only knows who is signed in,
// by asking /api/auth/me. "navigo:auth" in localStorage is a change signal for other tabs, never a token.
const LOADING: State = { status: "loading", user: null }
const SIGNAL = "navigo:auth"
let state: State = LOADING
let checking: Promise<void> | null = null
let checked = false
const listeners = new Set<() => void>()
const set = (s: State) => { state = s; listeners.forEach((l) => l()) }

/** Kept for older call sites: auth now rides on the cookie, so there's no header to add. */
export const authHeaders = (): Record<string, string> => ({})

function check(force = false) {
  if (checked && !force) return checking ?? Promise.resolve()
  checked = true
  checking = (async () => {
    try {
      // Tokens from before the cookie change are dropped; they'd be readable by any script.
      try { localStorage.removeItem("token") } catch {}
      const res = await fetch("/api/auth/me", { cache: "no-store" })
      if (!res.ok) return set({ status: "guest", user: null })
      const { user } = await res.json()
      // Staff sign in to the console, not to the passenger app.
      set(user && !user.isAdmin ? { status: "user", user } : { status: "guest", user: null })
    } catch {
      checked = false
      set({ status: "guest", user: null })
    } finally {
      checking = null
    }
  })()
  return checking
}
const signal = () => { try { localStorage.setItem(SIGNAL, String(Date.now())) } catch {} }

/** Call after a successful sign-in; the server has already set the cookie. */
export function login() { signal(); return check(true) }
export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {})
  // Trip and traveller details must not carry over to the next person on this device.
  Object.keys(sessionStorage).filter((k) => k.startsWith("navigo")).forEach((k) => sessionStorage.removeItem(k))
  signal()
  await check(true)
}

const onStorage = (e: StorageEvent) => { if (e.key === SIGNAL) void check(true) }
const subscribe = (l: () => void) => {
  listeners.add(l)
  void check()
  window.addEventListener("storage", onStorage)
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage) }
}
export const useSession = () => useSyncExternalStore(subscribe, () => state, () => LOADING)
