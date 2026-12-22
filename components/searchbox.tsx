"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeftRight, CalendarDays, Minus, PlaneLanding, PlaneTakeoff, Plus, Search, Users } from "lucide-react"
import FareCalendar from "@/components/ui/fare-calendar"
import { airports } from "@/lib/airports"
import { dateIST, formatDate, inr, travellersLabel } from "@/lib/flight-utils"

export type SearchState = { origin: string; destination: string; depart: string; ret: string | null; pax: number; children?: number; infants?: number }
type Panel = "from" | "to" | "dates" | "pax" | null

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const cityOf = (code: string) => airports.find((a) => a.code === code)

export const searchUrl = (s: SearchState) =>
  `/flights?${new URLSearchParams({ origin: s.origin, destination: s.destination, depart: s.depart, ...(s.ret ? { return: s.ret } : {}), pax: String(s.pax), ...(s.children ? { children: String(s.children) } : {}), ...(s.infants ? { infants: String(s.infants) } : {}), mode: s.ret ? "roundtrip" : "oneway" })}`

function AirportList({ value, exclude, onPick }: { value: string; exclude: string; onPick: (c: string) => void }) {
  const [q, setQ] = useState("")
  const list = airports.filter((a) => a.code !== exclude && `${a.city} ${a.code} ${a.name}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && list[0]) { e.preventDefault(); onPick(list[0].code) } }} placeholder="City or airport code" aria-label="Search airports" className="input mb-2" />
      <ul className="max-h-72 overflow-y-auto">
        {list.map((a) => (
          <li key={a.code}>
            <button type="button" onClick={() => onPick(a.code)} className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.07] ${a.code === value ? "bg-amber-glow/10" : ""}`}>
              <span className="font-board w-11 text-[15px] font-bold text-sky-signal">{a.code}</span>
              <span className="min-w-0"><span className="block font-bold text-ink">{a.city}</span><span className="block truncate text-[13px] text-muted">{a.name}</span></span>
            </button>
          </li>
        ))}
        {!list.length && <li className="px-3 py-4 text-sm text-muted">Navigo doesn&apos;t fly there yet.</li>}
      </ul>
    </div>
  )
}

type DayFare = { date: string; price: number | null }

/** Lowest all-in fare for each of the next 14 days, inside the search card. Tap a day to pick it. */
function InlineFares({ origin, destination, depart, onPick }: { origin: string; destination: string; depart: string; onPick: (d: string) => void }) {
  const key = origin + destination
  const [st, setSt] = useState<{ key: string; fares: DayFare[] }>({ key: "", fares: [] })
  useEffect(() => {
    const c = new AbortController()
    fetch(`/api/fares?origin=${origin}&destination=${destination}&days=14`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null)).then((d) => setSt({ key: origin + destination, fares: d?.fares ?? [] })).catch(() => {})
    return () => c.abort()
  }, [origin, destination])
  const fares = st.key === key ? st.fares : []
  const prices = fares.map((f) => f.price).filter((p): p is number => p !== null)
  const low = prices.length ? Math.min(...prices) : 0, high = prices.length ? Math.max(...prices) : 1
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <p className="font-semibold text-ink">Lowest all-in fare per day</p>
        <p className="flex items-center gap-3 text-muted"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-clear" />Cheapest</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-amber-glow" />Your date</span></p>
      </div>
      <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
        <div className="flex min-w-[640px] gap-1" role="group" aria-label="Lowest fare for the next 14 days">
          {(fares.length ? fares : Array.from({ length: 14 }, () => null)).map((f, i) => {
            if (!f) return <div key={i} className="skeleton h-[108px] flex-1 !rounded-xl" />
            const on = f.date === depart, cheap = f.price === low
            const h = f.price ? 12 + ((f.price - low) / Math.max(1, high - low)) * 30 : 0
            return (
              <button key={f.date} type="button" disabled={f.price === null} onClick={() => onPick(f.date)} aria-pressed={on}
                aria-label={`${formatDate(f.date, { weekday: "long", day: "numeric", month: "long" })}: ${f.price ? inr(f.price) : "sold out"}`}
                className={`group flex h-[108px] min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-xl border px-0.5 pb-1.5 pt-1 transition-colors ${on ? "border-amber-glow bg-amber-glow/10" : "border-transparent hover:bg-raised/60"}`}>
                <span className={`num text-[12px] font-bold ${cheap ? "text-clear" : on ? "text-accent" : "text-ink"}`}>{f.price ? `${(f.price / 1000).toFixed(1)}k` : "–"}</span>
                <span className={`w-3 shrink-0 rounded-full ${on ? "bg-amber-glow" : cheap ? "bg-clear" : "bg-sky-signal/35 group-hover:bg-sky-signal/60"}`} style={{ height: h }} />
                <span className="text-[11px] leading-tight text-muted">{formatDate(f.date, { weekday: "short" })}</span>
                <span className="text-[12px] font-bold leading-none text-ink">{formatDate(f.date, { day: "numeric" })}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function SearchBox({ initial, onSearch, onRouteChange, onDateChange, fares }: {
  initial?: Partial<SearchState>; onSearch?: () => void; onRouteChange?: (origin: string, destination: string) => void
  onDateChange?: (depart: string) => void; fares?: boolean
}) {
  const router = useRouter()
  const root = useRef<HTMLFormElement>(null)
  const [s, setS] = useState<SearchState>(() => ({
    origin: initial?.origin ?? "DEL", destination: initial?.destination ?? "BLR", depart: initial?.depart ?? dateIST(7),
    ret: initial?.ret ?? null, pax: initial?.pax ?? 1, children: initial?.children ?? 0, infants: initial?.infants ?? 0,
  }))
  const [open, setOpen] = useState<Panel>(null)
  const [pickReturn, setPickReturn] = useState(false)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null) }
    document.addEventListener("mousedown", away)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc) }
  }, [open])

  const route = (origin: string, destination: string) => { setS((v) => ({ ...v, origin, destination })); onRouteChange?.(origin, destination) }
  const round = s.ret !== null
  useEffect(() => { onDateChange?.(s.depart) }, [s.depart, onDateChange])
  const pick = (date: string) => {
    if (!round) { setS({ ...s, depart: date }); setOpen(null); return }
    if (pickReturn && date >= s.depart) { setS({ ...s, ret: date }); setPickReturn(false); setOpen(null); return }
    setS({ ...s, depart: date, ret: s.ret! < date ? addDays(date, 3) : s.ret })
    setPickReturn(true)
  }
  const submit = (e: React.FormEvent) => { e.preventDefault(); setOpen(null); onSearch?.(); router.push(searchUrl(s)) }

  const cell = (id: Exclude<Panel, null>, label: string, icon: ReactNode, main: ReactNode, sub: ReactNode, onOpen?: () => void) => (
    <button type="button" aria-expanded={open === id} onClick={() => { onOpen?.(); setOpen(open === id ? null : id) }}
      className={`flex h-full min-h-[84px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-colors ${open === id ? "border-amber-glow bg-raised/60 ring-4 ring-amber-glow/15" : "border-line bg-canvas/50 hover:border-line-strong hover:bg-raised/40"}`}>
      <span className="text-sky-signal [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-muted">{label}</span>
        <span className="block truncate text-lg font-extrabold leading-snug text-white">{main}</span>
        <span className="block truncate text-[13px] text-muted">{sub}</span>
      </span>
    </button>
  )
  const pop = "dropdown-animate-in pop absolute top-full z-40 mt-2 rounded-2xl p-3"
  const a = cityOf(s.origin), b = cityOf(s.destination)

  return (
    <form ref={root} onSubmit={submit} className="relative rounded-[26px] border border-line bg-surface/95 p-3 shadow-[var(--pop-shadow)] backdrop-blur-xl sm:p-4">
      <div role="radiogroup" aria-label="Trip type" className="mb-3 inline-flex rounded-control bg-canvas/70 p-1">
        {[["One way", false], ["Return", true]].map(([label, r]) => (
          <button key={String(label)} type="button" role="radio" aria-checked={round === r} onClick={() => setS({ ...s, ret: r ? s.ret ?? addDays(s.depart, 4) : null })}
            className={`min-h-9 rounded-[9px] px-4 text-sm font-bold transition-colors ${round === r ? "bg-raised text-white" : "text-muted hover:text-white"}`}>{label as string}</button>
        ))}
      </div>
      <div className="grid gap-2.5 lg:grid-cols-[1fr_1fr_1.15fr_0.8fr_auto]">
        <div className="relative">
          {cell("from", "From", <PlaneTakeoff />, a?.city, <><span className="font-board font-semibold">{s.origin}</span> {a?.name}</>)}
          {open === "from" && <div className={`${pop} left-0 w-full min-w-[300px]`}><AirportList value={s.origin} exclude={s.destination} onPick={(c) => { route(c, s.destination); setOpen(null) }} /></div>}
          <button type="button" aria-label="Swap origin and destination" onClick={() => route(s.destination, s.origin)}
            className="group absolute -bottom-[25px] right-5 z-10 grid h-11 w-11 place-items-center rounded-full border border-line-strong bg-surface text-accent shadow-[var(--panel-shadow)] transition-[transform,border-color] duration-300 hover:border-amber-glow active:scale-90 lg:-right-[27px] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2">
            <ArrowLeftRight className="h-[18px] w-[18px] rotate-90 transition-transform duration-500 [transition-timing-function:var(--ease-spring)] group-hover:rotate-[270deg] lg:rotate-0 lg:group-hover:rotate-180" />
          </button>
        </div>
        <div className="relative lg:[&>button]:pl-8">
          {cell("to", "To", <PlaneLanding />, b?.city, <><span className="font-board font-semibold">{s.destination}</span> {b?.name}</>)}
          {open === "to" && <div className={`${pop} left-0 w-full min-w-[300px]`}><AirportList value={s.destination} exclude={s.origin} onPick={(c) => { route(s.origin, c); setOpen(null) }} /></div>}
        </div>
        <div>
          {cell("dates", round ? "Depart and return" : "Depart", <CalendarDays />,
            <>{formatDate(s.depart, { day: "numeric", month: "short" })}{round && <> – {formatDate(s.ret, { day: "numeric", month: "short" })}</>}</>,
            formatDate(s.depart, { weekday: "long" }) + (round ? ` to ${formatDate(s.ret, { weekday: "long" })}` : ""), () => setPickReturn(false))}
          {open === "dates" && (
            <div className={`${pop} inset-x-0 p-5 lg:left-auto lg:w-[720px]`}>
              {round && <p className="mb-3 text-sm font-semibold text-accent">{pickReturn ? "Now choose your return date" : "Choose your departure date"}</p>}
              <FareCalendar origin={s.origin} destination={s.destination} range={round} depart={s.depart} ret={s.ret} onPick={pick} />
            </div>
          )}
        </div>
        <div className="relative">
          {cell("pax", "Travellers", <Users />, travellersLabel(s.pax, s.children, s.infants), "Pick cabin with your seat")}
          {open === "pax" && (() => {
            const children = s.children ?? 0, infants = s.infants ?? 0, adults = s.pax - children
            // Up to 9 seats; children are seated travellers too; one infant per adult, on their lap.
            const rows: [string, string, number, () => void, () => void, boolean, boolean][] = [
              ["Adults", "12 and over", adults, () => setS({ ...s, pax: s.pax - 1, infants: Math.min(infants, adults - 1) }), () => setS({ ...s, pax: s.pax + 1 }), adults <= 1, s.pax >= 9],
              ["Children", "2 to 11, own seat", children, () => setS({ ...s, pax: s.pax - 1, children: children - 1 }), () => setS({ ...s, pax: s.pax + 1, children: children + 1 }), children <= 0, s.pax >= 9],
              ["Infants", "Under 2, on a lap", infants, () => setS({ ...s, infants: infants - 1 }), () => setS({ ...s, infants: infants + 1 }), infants <= 0, infants >= adults],
            ]
            return (
              <div className={`${pop} right-0 w-full min-w-[280px] space-y-3 !p-4`}>
                {rows.map(([label, note, n, less, more, noLess, noMore]) => (
                  <div key={label} className="flex items-center justify-between gap-4">
                    <span><span className="block font-bold text-ink">{label}</span><span className="text-[12px] text-muted">{note}</span></span>
                    <span className="flex items-center gap-3">
                      <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={noLess} onClick={less} className="btn btn-quiet !px-3"><Minus /></button>
                      <span aria-live="polite" className="num w-5 text-center text-lg font-extrabold">{n}</span>
                      <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={noMore} onClick={more} className="btn btn-quiet !px-3"><Plus /></button>
                    </span>
                  </div>
                ))}
                {infants >= adults && <p className="text-[12px] text-muted">One infant per adult.</p>}
              </div>
            )
          })()}
        </div>
        <button type="submit" className="pill-cta flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl px-8 text-base lg:min-h-[84px]"><Search className="h-5 w-5" /> Search flights</button>
      </div>
      {fares && <InlineFares origin={s.origin} destination={s.destination} depart={s.depart} onPick={(d) => setS((v) => ({ ...v, depart: d, ret: v.ret && v.ret < d ? addDays(d, 3) : v.ret }))} />}
    </form>
  )
}
