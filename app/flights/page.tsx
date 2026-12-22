"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, BadgeIndianRupee, Briefcase, CalendarDays, Check, ChevronDown, Clock, Info, PencilLine, Plane, PlaneTakeoff, ShieldCheck, SlidersHorizontal, Sparkles, Star, TrendingUp, Users, Zap } from "lucide-react"
import { cabinSeatPrice, type PriceWhy } from "@/lib/pricing"
import { motion } from "framer-motion"
import Shell from "@/components/shell"
import SearchBox, { searchUrl, type SearchState } from "@/components/searchbox"
import { AirlineLogo, Empty, Loading, Notice, Spinner } from "@/components/ui/kit"
import { cityName } from "@/lib/airports"
import { useSession } from "@/lib/session"
import { BAGGAGE, CABIN_LABEL, CABIN_ORDER, aircraftConfig, type CabinClass } from "@/lib/cabins"
import { allIn, dateIST, formatDate, formatTime, inr, tripFare, travellersLabel, timestamp } from "@/lib/flight-utils"

type Flight = {
  id: string; flight_instance_id: string; flight_number: string; airline: string; origin: string; destination: string
  departure_time: string; arrival_time: string; duration: string; duration_minutes: number; aircraft: string; travel_date: string
  stops: number; stop_airport: string | null; final_price: number; tax_amount: number; fee_amount: number; gate: string | null
  available_seats: number; on_time_pct: number | null; tags?: string[]; why?: PriceWhy; rating?: number | null; rating_count?: number | null; status: string; seats_premium_economy: number; seats_business: number; seats_first: number; seats_economy: number
}
type Sort = "best" | "price" | "early" | "fast"
const SLOTS = [{ id: "morning", label: "Before noon", test: (h: number) => h < 12 }, { id: "afternoon", label: "Noon to 6 PM", test: (h: number) => h >= 12 && h < 18 }, { id: "evening", label: "After 6 PM", test: (h: number) => h >= 18 }]
const hour = (f: Flight) => Number(f.departure_time.slice(0, 2))
const nextDay = (f: Flight) => f.arrival_time <= f.departure_time

/** Two weeks of lowest fares around the chosen date. */
function DateRibbon({ s, date, onPick }: { s: SearchState; date: string; onPick: (d: string) => void }) {
  const from = useMemo(() => { const d = new Date(Date.parse(`${date}T00:00:00Z`) - 3 * 86_400_000).toISOString().slice(0, 10); const t = dateIST(); return d < t ? t : d }, [date])
  const key = s.origin + s.destination + from
  const [state, setState] = useState<{ key: string; fares: { date: string; price: number | null }[] }>({ key: "", fares: [] })
  useEffect(() => {
    const c = new AbortController()
    fetch(`/api/fares?origin=${s.origin}&destination=${s.destination}&days=7&from=${from}`, { signal: c.signal }).then((r) => r.json()).then((d) => setState({ key: s.origin + s.destination + from, fares: d.fares ?? [] })).catch(() => {})
    return () => c.abort()
  }, [s.origin, s.destination, from])
  const fares = state.key === key ? state.fares : []
  const low = Math.min(...fares.map((f) => f.price ?? Infinity))
  const high = Math.max(...fares.map((f) => f.price ?? 0))
  return (
    <div className="mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface/70 p-1.5" aria-label="Fares on nearby dates">
      {(fares.length ? fares : Array.from({ length: 7 }, () => null)).map((f, i) => f ? (
        <button key={f.date} onClick={() => onPick(f.date)} aria-pressed={f.date === date} className={`relative min-w-[92px] flex-1 rounded-[11px] px-2 py-2 text-center transition-colors ${f.date === date ? "" : "hover:bg-white/[0.05]"}`}>
          {f.date === date && <motion.span layoutId="date-pill" transition={{ type: "spring", duration: 0.45, bounce: 0.2 }} className="absolute inset-0 -z-0 rounded-[11px] bg-raised ring-1 ring-amber-glow" />}
          <span className="relative block text-[13px] font-semibold text-muted">{formatDate(f.date, { weekday: "short", day: "numeric", month: "short" })}</span>
          <span className={`num relative block text-[15px] font-extrabold ${f.price === low ? "text-clear" : "text-ink"}`}>{f.price ? inr(f.price) : "Sold out"}</span>
          {f.price !== null && <span aria-hidden className="relative mx-auto mt-1.5 block h-1 w-12 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full transition-[width] duration-500 ${f.price === low ? "bg-clear" : "bg-sky-signal/60"}`} style={{ width: `${high > low ? 30 + (1 - (f.price - low) / (high - low)) * 70 : 100}%` }} /></span>}
        </button>
      ) : <div key={i} className="skeleton h-[58px] min-w-[92px] flex-1" />)}
    </div>
  )
}

/** Seat price per cabin for this flight, from the same rule the server uses (upgrades rise as a cabin fills). */
function cabinPrices(f: Flight): { cabin: CabinClass; seat: number; free: number; layout: string }[] {
  const cfg = aircraftConfig(f.aircraft)
  return CABIN_ORDER.map((c) => {
    const free = Number(f[`seats_${c}`]) || 0
    return { cabin: c, free, layout: cfg[c].layout, seat: cabinSeatPrice(cfg[c].price, free, cfg[c].total) }
  }).filter((x) => cfg[x.cabin].total > 0)
}

const SHORT: Record<CabinClass, string> = { economy: "Economy", premium_economy: "Premium", business: "Business", first: "First" }

const TAG_STYLE: Record<string, [string, React.ReactNode]> = {
  Best: ["chip-amber", <Sparkles key="b" className="h-3.5 w-3.5" />],
  Cheapest: ["chip-clear", <BadgeIndianRupee key="c" className="h-3.5 w-3.5" />],
  Fastest: ["chip-sky", <Zap key="f" className="h-3.5 w-3.5" />],
  "Top rated": ["chip-sky", <Star key="t" className="h-3.5 w-3.5" />],
}

function FlightRow({ f, pax, selected, cabin, onSelect, onContinue, continueLabel }: {
  f: Flight; pax: number; selected: boolean; cabin: CabinClass; onSelect: (cabin: CabinClass) => void; onContinue: () => void; continueLabel: string | null
}) {
  const [open, setOpen] = useState(false)
  const cabins = cabinPrices(f)
  const base = allIn(f)
  const pick = (c: CabinClass) => { onSelect(c); setOpen(true) }
  return (
    <article className={`panel group overflow-hidden transition-[border-color,box-shadow] ${selected ? "!border-amber-glow ring-4 ring-amber-glow/15" : "hover:border-line-strong"}`}>
      <div className="grid items-center gap-x-6 gap-y-5 p-5 sm:p-6 md:grid-cols-[190px_1fr_auto]">
        <div className="flex min-w-0 items-center gap-3"><AirlineLogo airline={f.airline} size={44} /><div className="min-w-0"><p className="font-bold leading-tight text-white">{f.airline}</p><p className="font-board mt-0.5 truncate text-[13px] text-muted">{f.flight_number} · {(f.aircraft ?? "").replace(/^(Airbus|Boeing)\s+/, "")}</p></div></div>
        <div className="flex items-center gap-4">
          <div><p className="num text-xl font-extrabold text-white sm:text-2xl">{formatTime(f.departure_time)}</p><p className="font-board text-sm font-semibold text-sky-signal">{f.origin}</p></div>
          <div className="min-w-16 flex-1 text-center">
            <p className="text-[13px] font-semibold text-muted">{f.duration}</p>
            <div className="relative my-1.5 h-px border-t border-dashed border-line-strong"><span className="absolute -left-0.5 -top-[4px] h-[7px] w-[7px] rounded-full bg-sky-signal" /><span className="absolute -right-0.5 -top-[4px] h-[7px] w-[7px] rounded-full bg-amber-glow" /><Plane className="absolute left-[8%] top-1/2 h-4 w-4 -translate-y-1/2 rotate-45 fill-current text-sky-signal transition-[left] duration-700 [transition-timing-function:var(--ease-out)] group-hover:left-[84%]" /></div>
            <p className={`text-[13px] font-semibold ${f.stops ? "text-muted" : "text-clear"}`}>{f.stops ? `${f.stops} stop${f.stop_airport ? ` in ${f.stop_airport}` : ""}` : "Non-stop"}</p>
          </div>
          <div className="text-right"><p className="num text-xl font-extrabold text-white sm:text-2xl">{formatTime(f.arrival_time)}{nextDay(f) && <sup className="ml-0.5 text-xs font-bold text-accent">+1</sup>}</p><p className="font-board text-sm font-semibold text-sky-signal">{f.destination}</p></div>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-line pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          <div className="md:text-right"><p className="num text-2xl font-extrabold text-accent">{inr(base)}</p><p className="text-[13px] text-muted">{pax > 1 ? "per traveller, all-in" : "all-in, seat included"}</p></div>
          <button onClick={() => pick(selected ? cabin : "economy")} aria-pressed={selected} className={`btn min-w-[112px] ${selected ? "btn-dark" : "btn-primary"}`}>{selected ? <><Check className="seat-pop" /> Selected</> : "Select"}</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-5 py-2.5 text-[13px] text-muted sm:px-6">
        {(f.tags ?? []).filter((t) => TAG_STYLE[t]).map((t) => <span key={t} className={`chip ${TAG_STYLE[t][0]}`}>{TAG_STYLE[t][1]}{t}</span>)}
        {f.status === "DELAYED" && <span className="chip chip-amber">Delayed</span>}
        {f.on_time_pct != null && <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{f.on_time_pct}% on time</span>}
        {f.rating ? <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-current text-amber-glow" />{Number(f.rating).toFixed(1)}{f.rating_count ? <span className="opacity-70">({f.rating_count})</span> : null}</span> : null}
        <span className="flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5" />{BAGGAGE.checkInKg} + {BAGGAGE.cabinKg} kg</span>
        {f.available_seats <= 20 && <span className="font-bold text-alert">{f.available_seats} seats left</span>}
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="ml-auto flex min-h-9 items-center gap-1 font-semibold text-sky-signal hover:underline">{open ? "Hide" : "Cabins and price details"} <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} /></button>
      </div>
      {open && (
        <div className="grid gap-6 border-t border-line bg-canvas/40 p-5 sm:p-6 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <h3 className="font-bold text-white">Choose a cabin</h3>
            <p className="mt-1 text-[13px] text-muted">All-in price per adult. You pick the exact seat at the next step. A standard economy seat is included.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {cabins.map((c) => {
                const on = selected && cabin === c.cabin
                return (
                  <button key={c.cabin} disabled={c.free <= 0} onClick={() => pick(c.cabin)} aria-pressed={on}
                    className={`relative rounded-2xl border p-4 text-left transition-colors disabled:opacity-50 ${on ? "border-amber-glow bg-amber-glow/10" : "border-line bg-surface hover:border-line-strong"}`}>
                    <span className="flex items-center justify-between gap-2"><span className="font-bold text-ink">{SHORT[c.cabin]}</span><span className={`grid h-5 w-5 place-items-center rounded-full border ${on ? "border-amber-glow bg-amber-glow text-[#1a1306]" : "border-line-strong"}`}>{on && <Check className="h-3 w-3" />}</span></span>
                    <span className="num mt-2 block text-xl font-extrabold text-white">{inr(base + c.seat)}</span>
                    <span className="mt-1 block text-[12px] leading-snug text-muted">{c.seat ? `fare + seat ${inr(c.seat)}` : "seat included"}</span>
                    <span className="mt-2 block text-[12px] font-semibold text-ink">{c.free > 0 ? `${c.free} free · ${c.layout}` : "Sold out"}</span>
                  </button>
                )
              })}
            </div>
            {selected && continueLabel && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
                <p className="flex items-center gap-2 text-[13px] text-muted"><ShieldCheck className="h-4 w-4 text-clear" />Your fare is held for 15 minutes once you continue.</p>
                <button onClick={onContinue} className="pill-cta flex min-h-11 items-center gap-2 rounded-control px-5 text-[14px]">{continueLabel} <ArrowRight className="h-4 w-4" /></button>
              </div>
            )}
          </div>
          <aside className="rounded-2xl border border-line bg-surface p-5 text-sm">
            <h3 className="flex items-center justify-between font-bold text-white">Why this price <span className="chip">live</span></h3>
            <dl className="mt-3 space-y-2">
              {f.why?.reasons.map((r) => <div key={r.label} className="flex justify-between gap-3"><dt className="text-muted">{r.label}</dt><dd className={`num font-semibold ${r.pct > 0 ? "text-alert" : r.pct < 0 ? "text-clear" : "text-ink"}`}>{r.pct > 0 ? `+${r.pct}%` : `${r.pct}%`}</dd></div>)}
              <div className="flex justify-between gap-3 border-t border-line pt-2"><dt className="font-semibold text-ink">Fare</dt><dd className="num font-semibold text-ink">{inr(f.final_price)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Taxes</dt><dd className="num text-ink">{inr(f.tax_amount)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Airport fee</dt><dd className="num text-ink">{inr(f.fee_amount)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-line pt-2"><dt className="font-bold text-ink">All-in fare</dt><dd className="num font-extrabold text-accent">{inr(base)}</dd></div>
            </dl>
            <p className="mt-3 text-[12px] leading-relaxed text-muted">Fares follow how full the flight is, how soon it leaves and the weekday. Gate {f.gate ?? "to be announced"}.</p>
          </aside>
        </div>
      )}
    </article>
  )
}

function Results() {
  const params = useSearchParams()
  const router = useRouter()
  const dep = params.get("depart") ?? ""
  const s: SearchState = {
    origin: params.get("origin") ?? "DEL", destination: params.get("destination") ?? "BLR",
    depart: dep >= dateIST() ? dep : dateIST(7), ret: params.get("mode") === "roundtrip" ? params.get("return") : null,
    pax: Math.min(9, Math.max(1, Number(params.get("pax") ?? params.get("passengers")) || 1)),
  }
  s.children = Math.min(s.pax - 1, Math.max(0, Number(params.get("children")) || 0))
  s.infants = Math.min(s.pax - s.children, Math.max(0, Number(params.get("infants")) || 0))
  const key = `${s.origin}${s.destination}${s.depart}${s.ret}`
  type Pick = { key: string; out: Flight | null; back: Flight | null; cabinOut: CabinClass; cabinBack: CabinClass }
  const [data, setData] = useState<{ key: string; out: Flight[]; back: Flight[]; error: string | null }>({ key: "", out: [], back: [], error: null })
  const [picked, setPicked] = useState<Pick>({ key: "", out: null, back: null, cabinOut: "economy", cabinBack: "economy" })
  const [legTab, setLegTab] = useState<"out" | "back">("out")
  const [editing, setEditing] = useState(false)
  const [filters, setFilters] = useState(false)
  const [sort, setSort] = useState<Sort>("best")
  const [airlines, setAirlines] = useState<string[]>([])
  const [slots, setSlots] = useState<string[]>([])
  const [going, setGoing] = useState(false)
  const session = useSession()

  useEffect(() => {
    const c = new AbortController()
    const get = async (o: string, d: string, date: string) => {
      const r = await fetch(`/api/flights?origin=${o}&destination=${d}&depart=${date}`, { signal: c.signal })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      return j as Flight[]
    }
    Promise.all([get(s.origin, s.destination, s.depart), s.ret ? get(s.destination, s.origin, s.ret) : Promise.resolve([])])
      .then(([out, back]) => setData({ key, out, back, error: null }))
      .catch((e) => { if (!c.signal.aborted) setData({ key, out: [], back: [], error: e.message || "Flights couldn't be loaded. Please try again." }) })
    return () => c.abort()
  }, [key, s.origin, s.destination, s.depart, s.ret])

  const loading = data.key !== key
  const chosen: Pick = picked.key === key ? picked : { key, out: null, back: null, cabinOut: "economy", cabinBack: "economy" }
  const leg = s.ret ? legTab : "out"
  const all = leg === "out" ? data.out : data.back
  const rank = useMemo(() => new Map(all.map((f, i) => [f.id, i])), [all])
  const list = useMemo(() => all
    .filter((f) => (!airlines.length || airlines.includes(f.airline)) && (!slots.length || SLOTS.some((x) => slots.includes(x.id) && x.test(hour(f)))))
    .sort((a, b) => sort === "best" ? rank.get(a.id)! - rank.get(b.id)! : sort === "price" ? allIn(a) - allIn(b) : sort === "early" ? a.departure_time.localeCompare(b.departure_time) : a.duration_minutes - b.duration_minutes), [all, airlines, slots, sort, rank])
  const names = [...new Set(all.map((f) => f.airline))]
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  const select = (f: Flight, cabin: CabinClass) => {
    if (leg === "back") return setPicked({ ...chosen, back: f, cabinBack: cabin })
    const fresh = chosen.out?.id !== f.id
    setPicked({ ...chosen, out: f, cabinOut: cabin })
    if (fresh && s.ret && !chosen.back) { setLegTab("back"); window.scrollTo({ top: 0, behavior: "smooth" }) }
  }
  const hasBar = !!chosen.out
  useEffect(() => {
    if (!hasBar) return
    document.body.dataset.bar = "1"
    return () => { delete document.body.dataset.bar }
  }, [hasBar])
  const complete = chosen.out && (!s.ret || chosen.back)
  const fare = tripFare([chosen.out, chosen.back], s.pax, s.infants)
  const seatFor = (f: Flight | null, c: CabinClass) => (f ? cabinPrices(f).find((x) => x.cabin === c)?.seat ?? 0 : 0)
  const upgrades = (seatFor(chosen.out, chosen.cabinOut) + seatFor(chosen.back, chosen.cabinBack)) * s.pax
  const total = fare.total + upgrades
  const continueLabel = complete ? (session.status === "guest" ? `Log in to book · ${inr(total)}` : `Continue · ${inr(total)}`) : s.ret && leg === "out" ? "Choose return" : null
  const proceed = () => {
    if (!complete) { setLegTab("back"); window.scrollTo({ top: 0, behavior: "smooth" }); return }
    setGoing(true)
    sessionStorage.setItem("navigo:checkoutSelection", JSON.stringify({
      departFlight: chosen.out, returnFlight: s.ret ? chosen.back : null, passengers: s.pax, children: s.children, infants: s.infants, mode: s.ret ? "roundtrip" : "oneway",
      totalPrice: fare.base, origin: s.origin, destination: s.destination, savedAt: timestamp(), cabin: chosen.cabinOut,
    }))
    // Browse freely, but sign in once a flight is chosen, so saved travellers fill in and the booking is saved to the account.
    router.push(session.status === "user" ? "/checkout/passengers" : "/login?next=/checkout/passengers&reason=book")
  }
  const changeDate = (d: string) => {
    if (leg === "back") return router.replace(searchUrl({ ...s, ret: d < s.depart ? s.depart : d }), { scroll: false })
    router.replace(searchUrl({ ...s, depart: d, ret: s.ret && s.ret < d ? d : s.ret }), { scroll: false })
  }
  const [o, d] = leg === "out" ? [s.origin, s.destination] : [s.destination, s.origin]
  const date = leg === "out" ? s.depart : s.ret!

  // Sort tabs show the value behind each choice.
  const best = all[0]
  const cheapest = all.length ? all.reduce((a, b) => (allIn(b) < allIn(a) ? b : a)) : null
  const fastest = all.length ? all.reduce((a, b) => (b.duration_minutes < a.duration_minutes ? b : a)) : null
  const earliest = all.length ? all.reduce((a, b) => (b.departure_time < a.departure_time ? b : a)) : null
  const nFast = fastest ? all.filter((f) => f.duration_minutes === fastest.duration_minutes).length : 0
  const TABS: [Sort, string, string][] = [
    ["best", "Best", best ? `${inr(allIn(best))} · ${best.duration}` : ""],
    ["price", "Cheapest", cheapest ? `${inr(allIn(cheapest))} · ${cheapest.airline}` : ""],
    ["fast", "Fastest", fastest ? `${fastest.duration}${nFast > 1 ? ` · ${nFast} flights` : ` · ${fastest.airline}`}` : ""],
    ["early", "Earliest", earliest ? `${formatTime(earliest.departure_time)} · ${earliest.airline}` : ""],
  ]
  const stepUp = all[0]?.why?.stepUp

  const Filters = (
    <div className="space-y-7">
      <fieldset><legend className="mb-3 text-[13px] font-bold text-muted">Departure time</legend>{SLOTS.map((x) => { const n = all.filter((f) => x.test(hour(f))).length; return <label key={x.id} className={`flex min-h-10 items-center gap-3 text-[15px] ${n ? "cursor-pointer text-ink" : "text-muted opacity-60"}`}><input type="checkbox" disabled={!n} checked={slots.includes(x.id)} onChange={() => toggle(slots, setSlots, x.id)} className="h-[18px] w-[18px] accent-amber-400" /><span className="flex-1">{x.label}</span><span className="num text-sm text-muted">{n}</span></label> })}</fieldset>
      {names.length > 1 && <fieldset><legend className="mb-3 text-[13px] font-bold text-muted">Airline</legend>{names.map((n) => <label key={n} className="flex min-h-10 cursor-pointer items-center gap-3 text-[15px] text-ink"><input type="checkbox" checked={airlines.includes(n)} onChange={() => toggle(airlines, setAirlines, n)} className="h-[18px] w-[18px] accent-amber-400" /><span className="flex-1 truncate">{n}</span><span className="num text-sm text-muted">{inr(Math.min(...all.filter((f) => f.airline === n).map(allIn)))}</span></label>)}</fieldset>}
      {(airlines.length > 0 || slots.length > 0) && <button onClick={() => { setAirlines([]); setSlots([]) }} className="btn btn-ghost btn-sm !px-0 text-sky-signal">Reset filters</button>}
    </div>
  )

  return (
    <Shell>
      <div className="mb-4">
        {editing ? <SearchBox key={key} initial={s} onSearch={() => { setEditing(false); setLegTab("out") }} /> : (
          <div className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-6">
            <h1 className="flex min-w-0 items-center gap-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              <span className="truncate">{cityName(s.origin)}</span><ArrowRight className="h-5 w-5 shrink-0 text-sky-signal" /><span className="truncate">{cityName(s.destination)}</span>
              <span className="font-board text-[13px] font-semibold text-muted max-sm:hidden">{s.origin}–{s.destination}</span>
            </h1>
            <span className="flex items-center gap-2.5 border-line sm:border-l sm:pl-6"><CalendarDays className="h-[18px] w-[18px] text-sky-signal" /><span><span className="block text-[12px] text-muted">{s.ret ? "Depart and return" : "Depart"}</span><span className="block text-[15px] font-bold text-ink">{formatDate(s.depart, { weekday: "short", day: "numeric", month: "short" })}{s.ret && ` – ${formatDate(s.ret, { weekday: "short", day: "numeric", month: "short" })}`}</span></span></span>
            <span className="flex items-center gap-2.5 border-line sm:border-l sm:pl-6"><Users className="h-[18px] w-[18px] text-sky-signal" /><span><span className="block text-[12px] text-muted">Travellers</span><span className="block text-[15px] font-bold text-ink">{travellersLabel(s.pax, s.children, s.infants)}</span></span></span>
            <button onClick={() => setEditing(true)} className="btn btn-quiet ml-auto"><PencilLine /> Modify</button>
          </div>
        )}
      </div>

      {s.ret && (
        <div role="tablist" aria-label="Flight direction" className="mb-4 grid grid-cols-2 gap-2">
          {(["out", "back"] as const).map((t) => {
            const f = chosen[t]
            return (
              <button key={t} role="tab" aria-selected={leg === t} onClick={() => setLegTab(t)} className={`rounded-2xl border px-4 py-3 text-left transition-colors ${leg === t ? "border-amber-glow bg-surface" : "border-line bg-surface/60 hover:border-line-strong"}`}>
                <span className="block text-[13px] font-semibold text-muted">{t === "out" ? `Departing, ${s.origin} to ${s.destination}` : `Return, ${s.destination} to ${s.origin}`}</span>
                <span className="block truncate font-bold text-white">{f ? <>{f.airline}, {formatTime(f.departure_time)} <span className="num text-accent">{inr(allIn(f))}</span></> : `Choose for ${formatDate(t === "out" ? s.depart : s.ret, { day: "numeric", month: "short" })}`}</span>
              </button>
            )
          })}
        </div>
      )}
      <DateRibbon s={{ ...s, origin: o, destination: d }} date={date} onPick={changeDate} />

      {!loading && stepUp && all[0] && (
        <div className="mb-6 flex items-start gap-3.5 rounded-2xl border border-amber-glow/50 bg-surface px-5 py-4 text-sm text-ink shadow-sm">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-glow text-[#1a1306]"><TrendingUp className="h-[18px] w-[18px]" /></span>
          <span><b className="block text-[15px]">Fares on this date step up in {stepUp.inDays === 1 ? "1 day" : `${stepUp.inDays} days`}</b><span className="text-muted">Navigo fares rise as departure gets closer. If no more seats sell, they go up about <b className="text-ink">{stepUp.pct}%</b>. Your price holds for 15 minutes once you start booking.</span></span>
        </div>
      )}

      <div className="grid gap-6 pb-28 lg:grid-cols-[260px_1fr]">
        <aside className="max-lg:hidden"><div className="panel sticky top-[100px] p-6"><h2 className="mb-5 text-lg font-bold text-white">Filters</h2>{Filters}</div></aside>
        <section aria-live="polite" aria-busy={loading} className="min-w-0">
          {!loading && all.length > 0 && (
            <div role="tablist" aria-label="Sort flights" className="mb-3 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface/70 p-1 md:grid-cols-4">
              {TABS.map(([v, l, sub]) => (
                <button key={v} role="tab" aria-selected={sort === v} onClick={() => setSort(v)} className={`relative rounded-[12px] px-4 py-2.5 text-left transition-colors ${sort === v ? "" : "hover:bg-raised/60"}`}>
                  {sort === v && <motion.span layoutId="sort-pill" transition={{ type: "spring", duration: 0.4, bounce: 0.15 }} className="absolute inset-0 rounded-[12px] bg-surface shadow-[var(--panel-shadow)] ring-1 ring-line" />}
                  <span className={`relative block text-[15px] font-bold ${sort === v ? "text-accent" : "text-ink"}`}>{l}</span>
                  <span className="num relative block truncate text-[12px] text-muted">{sub}</span>
                </button>
              ))}
            </div>
          )}
          {!loading && list.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
              <p><b className="text-ink">{list.length} {list.length === 1 ? "flight" : "flights"}</b>{all.every((f) => !f.stops) ? ", all non-stop" : ""}. Prices are per adult, all-in.</p>
              <p className="flex items-center gap-1.5"><Info className="h-3.5 w-3.5" />Standard seat included. Pick it at the seat step.</p>
            </div>
          )}
          <button onClick={() => setFilters(!filters)} aria-expanded={filters} className="btn btn-quiet btn-sm mb-4 lg:hidden"><SlidersHorizontal /> Filters</button>
          {filters && <div className="panel mb-5 p-5 lg:hidden">{Filters}</div>}
          {loading ? (
            <div className="space-y-4" role="status">
              <div className="panel flex items-center gap-4 px-5 py-4">
                <span className="font-board text-sm font-bold text-sky-signal">{o}</span>
                <div className="relative h-6 flex-1"><div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-line-strong" /><PlaneTakeoff className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 text-accent" style={{ animation: "fly-across 1.6s var(--ease-out) infinite" }} /></div>
                <span className="font-board text-sm font-bold text-accent">{d}</span>
                <span className="text-sm font-semibold text-muted max-sm:hidden">Finding the best fares</span>
              </div>
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-[148px] !rounded-panel" style={{ animationDelay: `${i * 120}ms` }} />)}
            </div>
          )
            : data.error ? <Notice>{data.error}</Notice>
            : all.length === 0 ? <div className="panel"><Empty icon={<PlaneTakeoff />} title="No flights left on this date">Pick another date above, or change your cities.</Empty></div>
            : list.length === 0 ? <div className="panel"><Empty icon={<Clock />} title="No flights match your filters" action={<button onClick={() => { setAirlines([]); setSlots([]) }} className="btn btn-quiet">Clear filters</button>}>There are {all.length} flights on this date without them.</Empty></div>
            : <div className="space-y-4">{list.map((f, i) => {
              const sel = chosen[leg]?.id === f.id
              return <div key={f.id + key} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 55}ms` }}><FlightRow f={f} pax={s.pax} selected={sel} cabin={leg === "out" ? chosen.cabinOut : chosen.cabinBack} onSelect={(c) => select(f, c)} onContinue={proceed} continueLabel={sel ? continueLabel : null} /></div>
            })}</div>}
        </section>
      </div>

      {chosen.out && (
        <div className="slide-up fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surface/95 shadow-[0_-12px_30px_-18px_rgb(15_23_42/0.35)] backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1248px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm text-muted">{chosen.out.airline} {chosen.out.flight_number}{chosen.cabinOut !== "economy" && ` (${CABIN_LABEL[chosen.cabinOut]})`}{chosen.back && `, then ${chosen.back.airline} ${chosen.back.flight_number}${chosen.cabinBack !== "economy" ? ` (${CABIN_LABEL[chosen.cabinBack]})` : ""}`}</p>
              <p className="num text-xl font-extrabold text-white sm:text-2xl">{inr(total)} <span className="text-[13px] font-semibold text-muted max-sm:hidden">for {travellersLabel(s.pax, s.children, s.infants)}, all-in{upgrades ? `, with ${inr(upgrades)} in seat upgrades` : ""}</span></p>
            </div>
            <button onClick={proceed} disabled={going} className="pill-cta flex min-h-12 shrink-0 items-center gap-2 rounded-control px-6 sm:px-8">{going && <Spinner className="h-4 w-4" />}{complete ? (session.status === "guest" ? "Log in to book" : `Continue ${inr(total)}`) : "Choose return"}{complete && <ArrowRight className="h-4 w-4" />}</button>
          </div>
        </div>
      )}
    </Shell>
  )
}

export default function FlightsPage() {
  return <Suspense fallback={<Shell><Loading label="Finding flights" /></Shell>}><Results /></Suspense>
}
