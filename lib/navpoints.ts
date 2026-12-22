"use client"

// NavPoints in the browser are display only. The balance lives on the server (lib/points.ts):
// it is read from /api/points and changed only when a payment is confirmed.
import { useSyncExternalStore } from "react"

export const POINTS_PER_RUPEE = 2

let balance: number | null = null
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Re-reads the balance from the server (after a payment, or when the session changes). */
export function refreshNavPoints() {
  inflight ??= fetch("/api/points", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { balance: 0 }))
    .then((d) => { balance = Number(d.balance) || 0 })
    .catch(() => { balance = 0 })
    .finally(() => { inflight = null; emit() })
  return inflight
}
/** Sets the balance the server just returned (confirm sends it back), without another request. */
export function setNavPointsFromServer(value: number) { balance = Math.max(0, Math.round(value)); emit() }

const subscribe = (l: () => void) => {
  listeners.add(l)
  if (balance === null) void refreshNavPoints()
  return () => { listeners.delete(l) }
}
/** Current balance; 0 until the server answers. */
export const useNavPoints = () => useSyncExternalStore(subscribe, () => balance ?? 0, () => 0)

export const pointsToDiscount = (points: number) => Math.floor(Math.max(0, points) / POINTS_PER_RUPEE)
export const discountToPoints = (rupees: number) => Math.round(Math.max(0, rupees) * POINTS_PER_RUPEE)
/** Same rule as the server (lib/points.ts earnedFor), for showing an estimate before paying. */
export const calculateEarnedPoints = (paid: number) => Math.max(120, Math.min(600, Math.round(Math.max(0, paid) * 0.04)))
