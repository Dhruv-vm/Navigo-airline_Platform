"use client"

import { useEffect, useState } from "react"
import { Armchair, Luggage, Minus, Plus, XCircle } from "lucide-react"
import HoldButton from "@/components/ui/hold-button"
import { inr } from "@/lib/flight-utils"
import type { Trip } from "@/lib/use-trips"

type Quote = { ok: true; paid: number; fee: number; refund: number; free: boolean; legs: { flightNumber: string; route: string; fee: number }[]; pointsBack: number; pointsTaken: number } | { ok: false; reason: string }
type Seat = { seatNumber: string; cabinClass: string; price: number; isAvailable: boolean }
type Addon = { id: string; name: string; category: string; price: number; active: boolean; description?: string }

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || "That didn't work. Please try again.")
  return d
}

/** After-booking changes: seats, extras and cancellation. Every price and rule is checked on the server. */
export default function ManageTrip({ trip, onChanged }: { trip: Trip; onChanged: (msg: string, closed?: boolean) => void }) {
  const [tab, setTab] = useState<"seat" | "extras" | "cancel" | null>(null)
  return (
    <section aria-label="Manage this trip" className="space-y-3 border-t border-line pt-5">
      <h3 className="text-[13px] font-semibold text-muted">Manage this trip</h3>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {([["seat", Armchair, "Change seat"], ["extras", Luggage, "Add bags and extras"], ["cancel", XCircle, "Cancel booking"]] as const).map(([k, Icon, label]) => (
          <button key={k} type="button" onClick={() => setTab(tab === k ? null : k)} aria-expanded={tab === k}
            className={`flex min-h-12 items-center gap-2.5 rounded-2xl border px-4 text-left text-[14px] font-semibold transition-colors ${tab === k ? "border-accent bg-accent/10 text-ink" : "border-line bg-raised/40 text-ink hover:border-line-strong"} ${k === "cancel" ? "sm:justify-start" : ""}`}>
            <Icon className={`h-4.5 w-4.5 shrink-0 ${k === "cancel" ? "text-alert" : "text-accent"}`} /> {label}
          </button>
        ))}
      </div>
      {tab === "seat" && <ChangeSeat trip={trip} onDone={(m) => onChanged(m)} />}
      {tab === "extras" && <AddExtras trip={trip} onDone={(m) => onChanged(m)} />}
      {tab === "cancel" && <CancelBooking trip={trip} onDone={(m) => onChanged(m, true)} />}
    </section>
  )
}

function ChangeSeat({ trip, onDone }: { trip: Trip; onDone: (m: string) => void }) {
  const [legId, setLegId] = useState(trip.legs[0]?.flightInstanceId)
  const [pid, setPid] = useState(trip.passengers.find((p) => p.type !== "infant")?.id)
  const [seats, setSeats] = useState<Seat[] | null>(null)
  const [mine, setMine] = useState<{ price: number; cabinClass: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = trip.seats.find((s) => s.flightInstanceId === legId && s.passengerId === pid)?.seatNumber

  useEffect(() => {
    if (!legId) return
    let live = true
    Promise.all([
      fetch(`/api/flights/${legId}/seats`).then((r) => r.json()),
      fetch(`/api/bookings/${trip.id}/seats`).then((r) => r.json()),
    ]).then(([map, own]) => {
      if (!live) return
      setSeats((map.seats ?? []) as Seat[])
      const m = (own.seats ?? []).find((s: { flightInstanceId: string; passengerId: string }) => s.flightInstanceId === legId && s.passengerId === pid)
      setMine(m ? { price: Number(m.price) || 0, cabinClass: m.cabinClass } : null)
    }).catch(() => live && setError("The seat map couldn't be loaded."))
    return () => { live = false }
  }, [legId, pid, trip.id])

  const options = (seats ?? []).filter((s) => s.isAvailable !== false && s.seatNumber !== current && s.price <= (mine?.price ?? 0) && (!mine || s.cabinClass === mine.cabinClass))
  const pick = async (seatNumber: string) => {
    setBusy(seatNumber); setError(null)
    try { await post(`/api/bookings/${trip.id}/manage`, { action: "seat", flightInstanceId: legId, passengerId: pid, seatNumber }); onDone(`Seat changed to ${seatNumber}.`) }
    catch (e) { setError((e as Error).message); setBusy(null) }
  }
  return (
    <div className="rounded-2xl border border-line bg-canvas/40 p-4">
      <div className="flex flex-wrap gap-2">
        {trip.legs.length > 1 && trip.legs.map((l) => <button key={l.flightInstanceId} onClick={() => setLegId(l.flightInstanceId)} className={`chip ${legId === l.flightInstanceId ? "chip-sky" : ""}`}>{l.origin} to {l.destination}</button>)}
        {trip.passengers.filter((p) => p.type !== "infant").map((p) => <button key={p.id} onClick={() => setPid(p.id)} className={`chip ${pid === p.id ? "chip-amber" : ""}`}>{p.name}</button>)}
      </div>
      <p className="mt-3 text-[13px] text-muted">Now in <b className="font-board text-ink">{current ?? "—"}</b>. Free moves to any open seat in the same cabin. Upgrades are sold at the airport desk.</p>
      {seats === null ? <p className="mt-3 text-sm text-muted">Loading seats…</p> : options.length === 0 ? <p className="mt-3 text-sm text-muted">No other open seats in this cabin right now.</p> : (
        <div className="mt-3 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {options.map((s) => <button key={s.seatNumber} disabled={!!busy} onClick={() => pick(s.seatNumber)} className="font-board min-w-12 rounded-lg border border-line bg-surface px-2 py-1.5 text-[13px] font-bold text-ink hover:border-accent disabled:opacity-50">{busy === s.seatNumber ? "…" : s.seatNumber}</button>)}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-alert">{error}</p>}
    </div>
  )
}

function AddExtras({ trip, onDone }: { trip: Trip; onDone: (m: string) => void }) {
  const [list, setList] = useState<Addon[] | null>(null)
  const [qty, setQty] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pax = trip.passengers.length
  useEffect(() => {
    fetch("/api/addons").then((r) => r.json()).then((d) => setList((Array.isArray(d) ? d : d.addons ?? []).filter((a: Addon) => a.active !== false && Number(a.price) > 0))).catch(() => setError("Extras couldn't be loaded."))
  }, [])
  const total = (list ?? []).reduce((n, a) => n + Number(a.price) * (qty[a.id] ?? 0), 0)
  const pay = async () => {
    setBusy(true); setError(null)
    try {
      const items = Object.entries(qty).filter(([, n]) => n > 0).map(([id, n]) => ({ id, qty: n }))
      await post(`/api/bookings/${trip.id}/manage`, { action: "extras", items, amountPaid: total, paymentMethod: (trip.paymentMethod ?? "card").split(":")[0] })
      onDone(`Extras added. ${inr(total)} paid in test mode.`)
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <div className="rounded-2xl border border-line bg-canvas/40 p-4">
      {list === null ? <p className="text-sm text-muted">Loading extras…</p> : (
        <ul className="divide-y divide-line">
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-ink">{a.name}</span><span className="text-[12px] text-muted">{inr(Number(a.price))} per traveller</span></span>
              <span className="flex items-center gap-1.5">
                <button aria-label={`Fewer ${a.name}`} onClick={() => setQty((q) => ({ ...q, [a.id]: Math.max(0, (q[a.id] ?? 0) - 1) }))} className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink"><Minus className="h-3.5 w-3.5" /></button>
                <span className="num w-5 text-center font-bold text-ink">{qty[a.id] ?? 0}</span>
                <button aria-label={`More ${a.name}`} onClick={() => setQty((q) => ({ ...q, [a.id]: Math.min(pax, (q[a.id] ?? 0) + 1) }))} className="grid h-8 w-8 place-items-center rounded-full border border-line text-ink"><Plus className="h-3.5 w-3.5" /></button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-alert">{error}</p>}
      <button type="button" disabled={!total || busy} onClick={pay} className="pill-cta mt-4 flex min-h-11 w-full items-center justify-center rounded-full px-5 text-[14px] disabled:opacity-50">{busy ? "Paying…" : total ? `Pay ${inr(total)}` : "Pick an extra"}</button>
    </div>
  )
}

function CancelBooking({ trip, onDone }: { trip: Trip; onDone: (m: string) => void }) {
  const [q, setQ] = useState<Quote | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch(`/api/bookings/${trip.id}/cancel`, { cache: "no-store" }).then((r) => r.json()).then(setQ).catch(() => setError("The refund couldn't be worked out. Please try again."))
  }, [trip.id])
  const cancel = async () => {
    if (!q || !q.ok) return
    setBusy(true); setError(null)
    try { const d = await post(`/api/bookings/${trip.id}/cancel`, { refund: q.refund }); onDone(`Booking cancelled. ${inr(d.refund)} will be refunded.`) }
    catch (e) { setError((e as Error).message); setBusy(false); fetch(`/api/bookings/${trip.id}/cancel`).then((r) => r.json()).then(setQ).catch(() => {}) }
  }
  if (!q) return <div className="rounded-2xl border border-line bg-canvas/40 p-4 text-sm text-muted">{error ?? "Working out your refund…"}</div>
  if (!q.ok) return <div role="status" className="rounded-2xl border border-line bg-canvas/40 p-4 text-sm text-ink">{q.reason}</div>
  return (
    <div className="rounded-2xl border border-alert/30 bg-alert/5 p-4">
      <dl className="space-y-1.5 text-[14px]">
        <div className="flex justify-between"><dt className="text-muted">You paid</dt><dd className="num font-semibold text-ink">{inr(q.paid)}</dd></div>
        {q.legs.map((l) => <div key={l.flightNumber} className="flex justify-between"><dt className="text-muted">Cancellation fee, {l.route}</dt><dd className="num font-semibold text-ink">{l.fee ? `−${inr(l.fee)}` : "Free"}</dd></div>)}
        {q.pointsBack > 0 && <div className="flex justify-between"><dt className="text-muted">NavPoints you used</dt><dd className="num font-semibold text-clear">+{q.pointsBack} back</dd></div>}
        {q.pointsTaken > 0 && <div className="flex justify-between"><dt className="text-muted">NavPoints from this booking</dt><dd className="num font-semibold text-ink">−{q.pointsTaken}</dd></div>}
        <div className="flex justify-between border-t border-line pt-2 text-[16px]"><dt className="font-bold text-ink">Refund</dt><dd className="num font-extrabold text-ink">{inr(q.refund)}</dd></div>
      </dl>
      <p className="mt-2 text-[12px] text-muted">{q.free ? "Free cancellation: booked in the last 24 hours and more than 7 days before departure." : "₹3,000 per traveller per flight. Taxes are refunded in full."} Refunds reach your original payment method in 5 to 7 working days.</p>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-alert">{error}</p>}
      <HoldButton className="mt-4" disabled={busy} onConfirm={cancel}>{busy ? "Cancelling…" : `Hold to cancel and refund ${inr(q.refund)}`}</HoldButton>
    </div>
  )
}
