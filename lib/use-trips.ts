"use client"

import { useEffect, useState } from "react"
import { authHeaders, useSession } from "@/lib/session"
import { dateIST } from "@/lib/flight-utils"
import type { ModalBooking } from "@/components/BoardingPassModal"

export type Trip = ModalBooking & { createdAt?: string }

const lastLeg = (t: Trip) => t.legs.reduce((d, l) => (l.travelDate > d ? l.travelDate : d), "")
export const isUpcoming = (t: Trip) => t.status === "confirmed" && lastLeg(t) >= dateIST()
/** The next flight still to come on this trip. */
export const nextLeg = (t: Trip) => t.legs.find((l) => l.travelDate >= dateIST()) ?? t.legs[0]

// The last trips list, kept for this tab so Trips and the Dashboard show it instantly when you switch back.
// It's refreshed in the background every time, and dropped when a different person signs in.
let cache: { userId: string; trips: Trip[] } | null = null

export function useTrips() {
  const { status, user } = useSession()
  const cached = cache && user && cache.userId === user.id ? cache.trips : null
  const [fresh, setFresh] = useState<{ userId: string; trips: Trip[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (status !== "user" || !user) return
    let live = true
    fetch("/api/bookings", { headers: authHeaders() })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); return d as Trip[] })
      .then((d) => {
        const trips = d.filter((t) => t.status !== "draft" && t.legs.length)
        cache = { userId: user.id, trips }
        if (live) setFresh(cache)
      })
      .catch((e) => live && setError(e.message || "Your trips couldn't be loaded."))
    return () => { live = false }
  }, [status, user, version])
  /** Loads trips again, after a cancellation or a change. */
  const reload = () => setVersion((v) => v + 1)
  const trips = fresh && user && fresh.userId === user.id ? fresh.trips : cached
  return { status, user, trips, error, reload }
}
