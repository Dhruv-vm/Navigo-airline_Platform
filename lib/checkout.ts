"use client"

import { useEffect, useState } from "react"
import { tripFare } from "@/lib/flight-utils"

export type StoredFlight = {
  id: string; flight_instance_id: string; flight_number?: string; airline: string; origin: string; destination: string
  departure_time: string; arrival_time: string; aircraft: string; stops?: number; duration?: string; travel_date: string; gate?: string | null
  final_price: number; tax_amount?: number; fee_amount?: number
}
export type SavedPassenger = { id: string; title?: string; first_name: string; middle_name?: string | null; last_name: string; passenger_type?: string; is_primary_contact?: boolean }
export type ChosenAddon = { id: string; title: string; variant: string; price: number }
export type Selection = {
  departFlight: StoredFlight; returnFlight: StoredFlight | null; passengers: number; children?: number; infants?: number; mode: string; origin: string; destination: string; savedAt: number; totalPrice: number
  bookingId?: string; savedPassengers?: SavedPassenger[]; seatSelectionPrice?: number; holdExpiresAt?: string; addons?: ChosenAddon[]
  /** Seat numbers per flight instance, saved by the seat step. */
  seatNumbers?: Record<string, string[]>; cabin?: string
}

const KEY = "navigo:checkoutSelection"
export const saveSelection = (s: Selection) => sessionStorage.setItem(KEY, JSON.stringify(s))
export const clearSelection = () => { sessionStorage.removeItem(KEY); sessionStorage.removeItem("navigo:paxDraft") }

/** undefined while loading, null when there's no trip in progress. */
export function useSelection() {
  const [s, setS] = useState<Selection | null | undefined>(undefined)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(KEY)
        const v = raw ? (JSON.parse(raw) as Selection) : null
        setS(v?.departFlight?.flight_instance_id ? v : null)
      } catch { setS(null) }
    }, 0)
    return () => clearTimeout(t)
  }, [])
  return [s, (v: Selection) => { saveSelection(v); setS(v) }] as const
}

export function totals(s: Selection) {
  const fare = tripFare([s.departFlight, s.returnFlight], s.passengers, s.infants ?? 0)
  const seats = Number(s.seatSelectionPrice) || 0
  const addons = (s.addons ?? []).reduce((n, a) => n + a.price, 0)
  return { ...fare, seats, addons, grand: fare.total + seats + addons }
}
export const api = async (url: string, method: string, body?: unknown) => {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { status: res.status, conflict: data.conflict })
  return data
}
