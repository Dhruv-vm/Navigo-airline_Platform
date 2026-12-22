"use client"

import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { dateIST } from "@/lib/flight-utils"

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
const short = (n: number) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n))

/** Month calendar with the lowest all-in fare under each date. Picks one day, or a depart/return pair. */
export default function FareCalendar({ origin, destination, range, depart, ret, onPick }: {
  origin: string; destination: string; range: boolean; depart: string; ret: string | null; onPick: (date: string) => void
}) {
  const today = dateIST()
  const last = dateIST(330)
  const [y0, m0] = depart.split("-").map(Number)
  const [view, setView] = useState({ y: y0, m: m0 - 1 })
  const [fares, setFares] = useState<Record<string, number>>({})
  const [loadedFor, setLoadedFor] = useState("")
  const key = `${origin}${destination}${view.y}-${view.m}`

  useEffect(() => {
    const ctrl = new AbortController()
    const from = iso(view.y, view.m, 1)
    fetch(`/api/fares?origin=${origin}&destination=${destination}&days=62&from=${from}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setFares(Object.fromEntries((d?.fares ?? []).filter((f: { price: number | null }) => f.price).map((f: { date: string; price: number }) => [f.date, f.price])))
        setLoadedFor(key)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [origin, destination, view.y, view.m, key])

  const months = [0, 1].map((o) => ({ y: view.y + Math.floor((view.m + o) / 12), m: (view.m + o) % 12 }))
  const ready = loadedFor === key
  const move = (d: number) => setView((v) => { const n = v.y * 12 + v.m + d; return { y: Math.floor(n / 12), m: n % 12 } })
  const canBack = iso(view.y, view.m, 1) > today
  const canNext = iso(months[1].y, months[1].m, 1) < last

  return (
    <div>
      <div className="relative grid gap-8 md:grid-cols-2">
        <button type="button" onClick={() => move(-1)} disabled={!canBack} aria-label="Previous month" className="btn btn-ghost btn-sm absolute -left-1 -top-1 !px-2 disabled:opacity-25"><ChevronLeft /></button>
        <button type="button" onClick={() => move(1)} disabled={!canNext} aria-label="Next month" className="btn btn-ghost btn-sm absolute -right-1 -top-1 !px-2 disabled:opacity-25"><ChevronRight /></button>
        {months.map(({ y, m }, i) => {
          const days = new Date(y, m + 1, 0).getDate()
          const lead = (new Date(y, m, 1).getDay() + 6) % 7
          const prices = Array.from({ length: days }, (_, d) => fares[iso(y, m, d + 1)]).filter(Boolean)
          const low = Math.min(...prices)
          return (
            <div key={`${y}-${m}`} className={i === 1 ? "hidden md:block" : ""}>
              <p className="mb-3 text-center text-[15px] font-bold text-ink">{new Date(y, m).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
              <div className="grid grid-cols-7 gap-y-1 text-center">
                {["M", "T", "W", "T", "F", "S", "S"].map((d, k) => <span key={k} className="pb-1 text-xs font-semibold text-slate-500">{d}</span>)}
                {Array.from({ length: lead }, (_, k) => <span key={`x${k}`} />)}
                {Array.from({ length: days }, (_, d) => {
                  const date = iso(y, m, d + 1)
                  const off = date < today || date > last
                  const edge = date === depart || (range && date === ret)
                  const between = range && ret && date > depart && date < ret
                  const price = fares[date]
                  return (
                    <button key={date} type="button" disabled={off} onClick={() => onPick(date)} aria-pressed={edge}
                      aria-label={`${new Date(y, m, d + 1).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}${price ? `, from ₹${price.toLocaleString("en-IN")}` : ""}`}
                      className={`flex h-[50px] flex-col items-center justify-center transition-colors ${edge ? "rounded-[10px] bg-amber-glow text-[#10131c]" : between ? "bg-amber-glow/12 text-ink" : off ? "text-slate-700" : "rounded-[10px] text-ink hover:bg-white/[0.08]"}`}>
                      <span className="text-[15px] font-bold leading-tight">{d + 1}</span>
                      <span className={`num h-3.5 text-[11px] font-semibold leading-tight ${edge ? "text-[#4a3a06]" : price === low ? "text-clear" : "text-slate-400"}`}>{off ? "" : ready ? (price ? short(price) : "") : "·"}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-[13px] text-muted">Lowest fare per adult in rupees, with taxes and fees. <span className="font-semibold text-clear">Green</span> is the cheapest day of the month.</p>
    </div>
  )
}
