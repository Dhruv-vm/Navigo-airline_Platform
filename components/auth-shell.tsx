"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Plane, ScanFace } from "lucide-react"
import Logo from "@/components/logo"
import Navbar from "@/components/navbar"
import SkyScene from "@/components/sky-scene"
import { AirlineLogo } from "@/components/ui/kit"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime, inr, tripFare } from "@/lib/flight-utils"
import type { Selection, StoredFlight } from "@/lib/checkout"

type Route = { origin: string; destination: string; price: number; date: string | null }

const FLAP_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

/** A flight picked before signing in, or null. The departures board is shown instead when there isn't one. */
function useSelected() {
  const [sel, setSel] = useState<Selection | null | undefined>(undefined)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const s = JSON.parse(sessionStorage.getItem("navigo:checkoutSelection") ?? "null") as Selection | null
        setSel(s?.departFlight?.origin ? s : null)
      } catch { setSel(null) }
    }, 0)
    return () => clearTimeout(t)
  }, [])
  return sel
}

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Letters that spin through the alphabet and land, like an airport split-flap board. */
export function Flap({ text, delay = 0, stagger = 90, tile = false, className = "" }: { text: string; delay?: number; stagger?: number; tile?: boolean; className?: string }) {
  const [shown, setShown] = useState(text)
  const prev = useRef("")
  useEffect(() => {
    const before = prev.current
    prev.current = text
    if (reduced()) return
    const start = performance.now()
    const id = setInterval(() => {
      const t = performance.now() - start
      let done = true
      setShown(text.split("").map((ch, i) => {
        if (ch === " " || ch === before[i] || t > delay + 260 + i * stagger) return ch
        done = false
        return FLAP_CHARS[Math.floor(Math.random() * FLAP_CHARS.length)]
      }).join(""))
      if (done) clearInterval(id)
    }, 55)
    return () => clearInterval(id)
  }, [text, delay, stagger])
  if (!tile) return <span className={`font-board ${className}`}>{shown}</span>
  return (
    <span className={`inline-flex gap-[3px] ${className}`} aria-label={text}>
      {shown.split("").map((ch, i) => (
        <span key={i} aria-hidden className="relative grid h-[1.45em] w-[1.05em] place-items-center overflow-hidden rounded-[5px] bg-[#1a2540] font-board text-[#f8fafc] shadow-[inset_0_-2px_0_rgb(255_255_255/0.05)]">
          {ch}
          <span className="absolute inset-x-0 top-1/2 h-px bg-black/60" />
        </span>
      ))}
    </span>
  )
}

/** Bars made from the flight details, so each pass gets its own code. */
export function Barcode({ seed, className = "" }: { seed: string; className?: string }) {
  let h = 2166136261
  const bars: { x: number; w: number }[] = []
  let x = 0
  for (let i = 0; x < 200; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i % seed.length) ^ i, 16777619) >>> 0
    const w = 1 + (h % 3), gap = 1 + ((h >> 3) % 3)
    bars.push({ x, w }); x += w + gap
  }
  return <svg viewBox="0 0 200 40" preserveAspectRatio="none" className={className} aria-hidden>{bars.map((b, i) => <rect key={i} x={b.x} width={b.w} height="40" fill="currentColor" />)}</svg>
}

const minus = (t: string, mins: number) => {
  const [h, m] = t.split(":").map(Number)
  const v = (h * 60 + (m || 0) - mins + 1440) % 1440
  return `${Math.floor(v / 60)}:${v % 60}`
}

function useTilt() {
  const ref = useRef<HTMLDivElement>(null)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const onMouseMove = (e: React.MouseEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r || reduced()) return
    setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -9, y: ((e.clientX - r.left) / r.width - 0.5) * 12 })
  }
  return { ref, tilt, handlers: { onMouseMove, onMouseLeave: () => setTilt({ x: 0, y: 0 }) } }
}

function Leg({ f, big, delay }: { f: StoredFlight; big?: boolean; delay: number }) {
  return (
    <div className="flex items-center gap-4">
      <div><Flap tile text={f.origin} delay={delay} className={big ? "text-[30px] font-extrabold" : "text-[17px] font-bold"} /><p className="mt-1.5 text-[12px] text-muted">{cityName(f.origin)} <span className="num font-bold text-ink">{formatTime(f.departure_time)}</span></p></div>
      <div className="relative flex min-w-0 flex-1 flex-col items-center">
        {f.duration && <span className="mb-1 text-[11px] font-semibold text-muted">{f.duration}</span>}
        <div className="relative h-px w-full border-t-2 border-dashed border-line-strong">
          <Plane className="absolute -top-[9px] h-4 w-4 rotate-45 fill-amber-glow text-amber-glow" style={{ animation: "fly-across 5s var(--ease-out) infinite" }} />
        </div>
        <span className="mt-1 text-[11px] text-muted">{f.stops ? `${f.stops} stop` : "Non-stop"}</span>
      </div>
      <div className="text-right"><Flap tile text={f.destination} delay={delay + 300} className={big ? "text-[30px] font-extrabold" : "text-[17px] font-bold"} /><p className="mt-1.5 text-[12px] text-muted"><span className="num font-bold text-ink">{formatTime(f.arrival_time)}</span> {cityName(f.destination)}</p></div>
    </div>
  )
}

/** Boarding pass for the flight picked before logging in: a paper pass with a tear-off stub. */
function BoardingPass({ sel }: { sel: Selection }) {
  const { ref, tilt, handlers } = useTilt()
  const f = sel.departFlight, r = sel.returnFlight
  const fare = tripFare([f, r], sel.passengers || 1)
  const flightNo = f.flight_number ?? "—"
  return (
    <div className="[perspective:1400px]" {...handlers}>
      <div ref={ref} className="rise relative flex w-[600px] max-w-full" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transition: "transform 300ms var(--ease-out)", animationDelay: "120ms" }}>
        <div className="pop relative min-w-0 flex-1 rounded-l-[24px] bg-surface p-6">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5"><AirlineLogo airline={f.airline} size={30} /><span><span className="block text-[14px] font-bold text-ink">{f.airline}</span><span className="block font-board text-[12px] text-muted">{flightNo}</span></span></span>
            <span className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold text-muted">{r ? "Round trip" : "One way"}</span>
          </div>
          <div className="mt-6"><Leg f={f} big delay={0} /></div>
          {r && <div className="mt-5 rounded-2xl bg-raised/70 px-4 py-3"><p className="mb-2 text-[11px] font-semibold text-muted">Return {formatDate(r.travel_date, { weekday: "short", day: "numeric", month: "short" })}</p><Leg f={r} delay={700} /></div>}
          <dl className="mt-6 grid grid-cols-4 gap-3 border-t border-line pt-4 text-[12px]">
            <div><dt className="text-muted">Date</dt><dd className="mt-0.5 font-bold text-ink">{formatDate(f.travel_date, { day: "numeric", month: "short" })}</dd></div>
            <div><dt className="text-muted">Boarding</dt><dd className="num mt-0.5 font-bold text-ink">{formatTime(minus(f.departure_time, 45))}</dd></div>
            <div><dt className="text-muted">Travellers</dt><dd className="num mt-0.5 font-bold text-ink">{sel.passengers || 1}</dd></div>
            <div><dt className="text-muted">Total</dt><dd className="num mt-0.5 font-bold text-accent">{inr(fare.total)}</dd></div>
          </dl>
        </div>
        <div className="scheme-dark pop relative flex w-[150px] shrink-0 flex-col items-center justify-between rounded-r-[24px] border-l-2 border-dashed border-white/25 bg-[#0b1730] px-4 py-6 text-white">
          <div aria-hidden className="absolute right-3 top-3 h-9 w-9 rounded-full opacity-90" style={{ background: "conic-gradient(from 0deg, #fbbf24, #34d399, #38bdf8, #a78bfa, #f472b6, #fbbf24)", transform: `rotate(${tilt.y * 14}deg)`, transition: "transform 300ms var(--ease-out)" }} />
          <div className="text-center pt-8"><p className="font-board text-[22px] font-extrabold tracking-wide">{f.origin}</p><Plane className="mx-auto my-1 h-4 w-4 rotate-90 text-amber-glow" /><p className="font-board text-[22px] font-extrabold tracking-wide">{f.destination}</p></div>
          <div className="w-full"><Barcode seed={`${flightNo}${f.travel_date}${f.departure_time}`} className="h-14 w-full text-white/90" /><p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-300"><ScanFace className="h-3.5 w-3.5 text-sky-300" /> Board by face</p></div>
        </div>
      </div>
    </div>
  )
}

// Kept for the whole visit: going from login to signup (or back) shows the board at once, no second fetch.
let boardRoutes: Route[] | null = null
let boardLoad: Promise<Route[]> | null = null
function loadBoard(): Promise<Route[]> {
  boardLoad ??= fetch("/api/explore")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (boardRoutes = (d?.routes ?? []).slice(0, 6) as Route[]))
    .catch(() => { boardLoad = null; return [] as Route[] })
  return boardLoad
}

/** For anyone who opens login directly: a live departures board of real routes and fares. */
function DeparturesBoard() {
  const [routes, setRoutes] = useState<Route[] | null>(boardRoutes)
  const [now, setNow] = useState<Date | null>(null)
  const { ref, tilt, handlers } = useTilt()
  useEffect(() => {
    if (!boardRoutes) loadBoard().then(setRoutes)
    const tick = () => setNow(new Date())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [])
  if (routes && routes.length === 0) return null
  return (
    <div className="[perspective:1400px]" {...handlers}>
      <div ref={ref} className="scheme-dark rise pop relative w-[560px] max-w-full overflow-hidden rounded-[24px] bg-[#070d1a] p-5 text-white" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transition: "transform 300ms var(--ease-out)", animationDelay: "120ms" }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ background: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)" }} />
        <div className="relative flex items-center justify-between px-1">
          <span className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-glow text-[#0b1730]"><Plane className="h-5 w-5 -rotate-45" /></span><span><span className="block text-[15px] font-bold">Departures</span><span className="block text-[12px] text-slate-400">Lowest fares in the next 30 days</span></span></span>
          <span className="num font-board text-[22px] font-bold text-amber-glow">{now ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" }) : "--:--:--"}</span>
        </div>
        <div className="relative mt-4 grid grid-cols-[150px_1fr_70px_80px] gap-x-4 px-3 pb-2 text-[11px] font-semibold text-slate-500"><span>Route</span><span>To</span><span>Date</span><span className="text-right">Fare</span></div>
        <ul className="relative space-y-1.5">
          {(routes ?? Array.from({ length: 5 }, () => null)).map((r, i) => r ? (
            <li key={r.origin + r.destination}>
              <Link href={`/flights?${new URLSearchParams({ origin: r.origin, destination: r.destination, ...(r.date ? { depart: r.date } : {}), pax: "1", mode: "oneway" })}`} className="group grid grid-cols-[150px_1fr_70px_80px] items-center gap-x-4 rounded-xl bg-white/[0.04] px-3 py-2.5 transition-colors hover:bg-white/[0.1]">
                <Flap tile text={`${r.origin} ${r.destination}`} delay={i * 80} stagger={45} className="text-[15px] font-bold" />
                <span className="truncate text-[14px] text-slate-300">{cityName(r.destination)}</span>
                <span className="num text-[13px] text-slate-400">{r.date ? formatDate(r.date, { day: "numeric", month: "short" }) : "—"}</span>
                <span className="num text-right font-board text-[16px] font-bold text-amber-glow transition-transform group-hover:-translate-x-1">{inr(r.price)}</span>
              </Link>
            </li>
          ) : <li key={i} className="h-[46px] animate-pulse rounded-xl bg-white/[0.04]" />)}
        </ul>
        <p className="relative mt-4 px-1 text-[12px] text-slate-400">Pick a route to see its flights. Log in to save trips and travellers.</p>
      </div>
    </div>
  )
}

/** Sign-in, sign-up and password pages: a glass card over Navigo's day or night sky, with your pass or today's departures. */
export default function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  const sel = useSelected()
  const staff = usePathname().startsWith("/admin")
  return (
    <div className="hero-sky relative isolate min-h-dvh overflow-hidden">
      <div className="absolute inset-0 -z-10"><SkyScene seed={11} height={900} deck={300} puffs={4} orb={{ right: "12%", top: 90 }} /></div>

      {staff ? <header className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-5 sm:px-6"><Link href="/" aria-label="Navigo home"><Logo size={40} /></Link></header> : <Navbar />}

      <main className="mx-auto grid max-w-[1248px] items-center gap-12 px-4 pb-16 pt-28 sm:px-6 lg:min-h-dvh lg:grid-cols-[minmax(0,420px)_1fr] lg:pt-24">
        <div className="rise pop rounded-[28px] bg-surface/85 p-6 backdrop-blur-xl sm:p-9">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-[34px]">{title}</h1>
          <p className="mb-7 mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>
          {children}
          {footer && <p className="mt-7 text-center text-[15px] text-muted">{footer}</p>}
        </div>
        <div className="hidden flex-col items-center gap-6 lg:flex">
          {staff ? <DeparturesBoard /> : sel === undefined ? null : sel ? (
            <>
              <BoardingPass sel={sel} />
              <p className="rise text-center text-[15px] text-slate-300" style={{ animationDelay: "300ms" }}>Log in and this trip goes straight to traveller details.</p>
            </>
          ) : <DeparturesBoard />}
        </div>
      </main>
    </div>
  )
}
