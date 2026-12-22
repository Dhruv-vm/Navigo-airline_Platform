"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarDays, Clock, Users } from "lucide-react"
import { searchUrl } from "@/components/searchbox"
import { cityName } from "@/lib/airports"
import { formatDate, inr } from "@/lib/flight-utils"

type DayFare = { date: string; price: number | null }

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0

/** 31 days of real lowest all-in fares, coloured by quartile, plus the published rules that move them. */
export default function FareOutlook({ origin, destination, selected }: { origin: string; destination: string; selected: string }) {
  const router = useRouter()
  const key = origin + destination
  const [st, setSt] = useState<{ key: string; fares: DayFare[] | null }>({ key: "", fares: null })
  useEffect(() => {
    const c = new AbortController()
    fetch(`/api/fares?origin=${origin}&destination=${destination}&days=31`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null)).then((d) => setSt({ key: origin + destination, fares: d?.fares ?? [] })).catch(() => {})
    return () => c.abort()
  }, [origin, destination])
  const fares = st.key === key ? st.fares : null

  const prices = (fares ?? []).map((f) => f.price).filter((p): p is number => p !== null).sort((a, b) => a - b)
  const q1 = prices[Math.floor(prices.length * 0.25)] ?? 0
  const q3 = prices[Math.floor(prices.length * 0.75)] ?? Infinity
  const low = prices[0]
  const cheapest = fares?.find((f) => f.price === low)
  const sel = fares?.find((f) => f.date === selected)
  const lead = fares?.length ? dow(fares[0].date) : 0

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[28px] font-extrabold tracking-tight text-white">{cityName(origin)} to {cityName(destination)}, next 31 days</h2>
          <p className="mt-2 text-[15px] text-muted">Lowest all-in fare for each day, straight from live seats. Tap a day to search it.</p>
        </div>
        {cheapest && <span className="chip chip-clear">Lowest {formatDate(cheapest.date, { weekday: "short", day: "numeric", month: "short" })}, {inr(low)}</span>}
      </div>
      <div className="mt-6 grid gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_360px]">
        <div className="panel p-4 sm:p-6">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {WEEK.map((d) => <p key={d} className="pb-1 text-center text-[12px] font-semibold text-muted">{d}</p>)}
            {fares === null && Array.from({ length: 35 }, (_, i) => <div key={i} className="skeleton h-14 !rounded-xl sm:h-16" />)}
            {fares && Array.from({ length: lead }, (_, i) => <div key={`pad${i}`} />)}
            {fares?.map((f) => {
              const tone = f.price === null ? "bg-raised/40 text-muted" : f.price <= q1 ? "fo-cheap" : f.price >= q3 ? "fo-dear" : "fo-mid"
              const on = f.date === selected
              return (
                <button key={f.date} disabled={f.price === null} onClick={() => router.push(searchUrl({ origin, destination, depart: f.date, ret: null, pax: 1 }))}
                  aria-label={`${formatDate(f.date, { weekday: "long", day: "numeric", month: "long" })}: ${f.price ? inr(f.price) : "sold out"}`}
                  className={`fo-day ${tone} ${on ? "ring-2 ring-amber-glow" : ""} flex h-14 flex-col justify-between rounded-xl px-2 py-1.5 text-left transition-transform hover:-translate-y-0.5 sm:h-16 sm:px-2.5`}>
                  <span className="text-[11px] font-semibold opacity-75">{formatDate(f.date, { day: "numeric" })}{formatDate(f.date, { day: "numeric" }) === "1" ? ` ${formatDate(f.date, { month: "short" })}` : ""}</span>
                  <span className="num text-[13px] font-extrabold sm:text-[15px]">{f.price ? `${(f.price / 1000).toFixed(2)}k` : "–"}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-muted">
            <span className="flex items-center gap-1.5"><i className="fo-cheap h-3 w-3 rounded" />Cheapest quarter</span>
            <span className="flex items-center gap-1.5"><i className="fo-mid h-3 w-3 rounded" />Typical</span>
            <span className="flex items-center gap-1.5"><i className="fo-dear h-3 w-3 rounded" />Priciest quarter</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded ring-2 ring-amber-glow" />Your date</span>
          </div>
        </div>
        <aside className="panel flex flex-col p-6">
          <h3 className="text-xl font-bold text-white">What moves this fare</h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">Navigo fares follow three published rules. No guesswork and no fake urgency.</p>
          <ul className="mt-5 space-y-5">
            {[
              [<Clock key="c" />, "Book ahead", "Fares are lowest 46+ days out and step up at 45, 21, 10, 5 and 2 days before departure."],
              [<CalendarDays key="d" />, "Fly midweek", "Tuesday and Wednesday are 8% below a typical day. Friday is 15% above."],
              [<Users key="u" />, "Fuller flights cost more", "Once a flight is half sold, its fare rises with every seat, up to 45% near sold out."],
            ].map(([icon, t, b]) => (
              <li key={t as string} className="flex gap-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-signal/12 text-sky-signal [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>
                <span><span className="block font-bold text-ink">{t}</span><span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{b}</span></span>
              </li>
            ))}
          </ul>
          {sel?.price && cheapest && (
            <p className="mt-auto border-t border-line pt-4 text-[14px] text-muted">
              Your date <b className="text-ink">{formatDate(sel.date, { weekday: "short", day: "numeric", month: "short" })}</b> <span className="num font-bold text-accent">{inr(sel.price)}</span>
              {cheapest.date !== sel.date && <>, cheapest <b className="text-ink">{formatDate(cheapest.date, { weekday: "short", day: "numeric", month: "short" })}</b> <span className="num font-bold text-clear">{inr(low)}</span></>}
            </p>
          )}
        </aside>
      </div>
    </section>
  )
}
