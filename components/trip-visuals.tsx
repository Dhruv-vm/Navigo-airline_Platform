"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, ChevronRight, Plane, ReceiptText, ScanFace, Ticket } from "lucide-react"
import { AirlineLogo } from "@/components/ui/kit"
import SkyScene from "@/components/sky-scene"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime } from "@/lib/flight-utils"
import { isUpcoming, nextLeg, type Trip } from "@/lib/use-trips"

type Leg = Trip["legs"][number]
const STATUS: Record<string, [string, string]> = {
  CHECK_IN_OPEN: ["Check-in open", "chip-sky"], BOARDING: ["Boarding", "chip-clear"], DELAYED: ["Delayed", "chip-amber"],
  DEPARTED: ["Departed", ""], LANDED: ["Landed", ""], CANCELLED: ["Flight cancelled", "chip-alert"],
}

export const departsAt = (l: Pick<Leg, "travelDate" | "departureTime">) => Date.parse(`${l.travelDate}T${(l.departureTime ?? "00:00:00").slice(0, 8)}+05:30`)

function useNow() {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => { const tick = () => setNow(Date.now()); const first = setTimeout(tick, 0); const t = setInterval(tick, 1000); return () => { clearTimeout(first); clearInterval(t) } }, [])
  return now
}

/** Departure-board countdown: each pair of digits sits on its own tile and flips when it changes. */
export function FlipCountdown({ at, size = "md" }: { at: number; size?: "sm" | "md" | "lg" }) {
  const now = useNow()
  const box = size === "lg" ? "h-[68px] min-w-[62px] text-[38px]" : size === "md" ? "h-[52px] min-w-[48px] text-[28px]" : "h-[38px] min-w-[36px] text-[19px]"
  if (now === null) return <div className={box.split(" ")[0]} />
  const s = Math.max(0, Math.floor((at - now) / 1000))
  if (!s) return <p className="text-xl font-extrabold text-clear">Departing now</p>
  const parts: [number, string][] = [[Math.floor(s / 86400), "days"], [Math.floor(s / 3600) % 24, "hrs"], [Math.floor(s / 60) % 60, "min"], [s % 60, "sec"]]
  return (
    <div className="flex items-start gap-2" role="timer" aria-label={`${parts[0][0]} days ${parts[1][0]} hours ${parts[2][0]} minutes`}>
      {parts.map(([n, l], i) => (
        <div key={l} className="flex items-start gap-2">
          <div className="text-center">
            <span key={n} className={`flip-tile relative grid place-items-center overflow-hidden rounded-xl px-2 font-board font-extrabold leading-none ${box}`}>
              {String(n).padStart(2, "0")}
              <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-black/25" />
            </span>
            <span className="mt-1.5 block text-[11px] font-semibold text-muted">{l}</span>
          </div>
          {i < 3 && <span className={`font-board font-extrabold text-muted/60 ${size === "lg" ? "pt-4 text-3xl" : size === "md" ? "pt-3 text-2xl" : "pt-1.5 text-lg"}`}>:</span>}
        </div>
      ))}
    </div>
  )
}

/** The route between two airports, with the plane waiting at the start (it hasn't left yet). */
function RouteArc({ id, done }: { id: string; done?: boolean }) {
  return (
    <svg viewBox="0 0 300 70" className="h-[70px] w-full overflow-visible" aria-hidden>
      <defs><linearGradient id={`ra-${id}`} x1="0" x2="1"><stop offset="0" stopColor="var(--color-sky-signal)" /><stop offset="1" stopColor="var(--color-amber-glow)" /></linearGradient></defs>
      <path id={`rp-${id}`} d="M 12 58 Q 150 -14 288 58" fill="none" stroke={`url(#ra-${id})`} strokeWidth="2.4" strokeDasharray="3 7" strokeLinecap="round" style={{ animation: "march 1.4s linear infinite" }} />
      <circle cx="12" cy="58" r="5.5" className="fill-sky-signal" /><circle cx="288" cy="58" r="5.5" className="fill-amber-glow" />
      <g>
        <path d="M21.5 11.2 14 9.6 9.9 2.6H7.8l2 7.2-4.6-.5-1.6-2.3H2.2l1 4-1 4h1.4l1.6-2.3 4.6-.5-2 7.2h2.1L14 14.4l7.5-1.6c.7-.2.7-1.4 0-1.6Z" transform="translate(-14 -14) scale(1.2)" className="fill-ink" />
        <animateMotion dur={done ? "6s" : "3.2s"} repeatCount="indefinite" rotate="auto" keyPoints={done ? "0;1;1" : "0;0.14;0"} keyTimes={done ? "0;0.8;1" : "0;0.5;1"} calcMode="linear"><mpath href={`#rp-${id}`} /></animateMotion>
      </g>
    </svg>
  )
}

function Barcode({ seed, className = "" }: { seed: string; className?: string }) {
  let h = 2166136261, x = 0
  const bars: [number, number][] = []
  for (let i = 0; x < 200; i++) { h = Math.imul(h ^ seed.charCodeAt(i % seed.length) ^ i, 16777619) >>> 0; const w = 1 + (h % 3); bars.push([x, w]); x += w + 1 + ((h >> 3) % 3) }
  return <svg viewBox="0 0 200 40" preserveAspectRatio="none" className={className} aria-hidden>{bars.map(([bx, w], i) => <rect key={i} x={bx} width={w} height="40" fill="currentColor" />)}</svg>
}

const Detail = ({ k, v, accent }: { k: string; v: ReactNode; accent?: boolean }) => (
  <div className="min-w-0 rounded-2xl bg-raised/60 px-3.5 py-2.5"><dt className="text-[11px] font-semibold text-muted">{k}</dt><dd className={`mt-0.5 truncate font-board text-[15px] font-extrabold ${accent ? "text-accent" : "text-ink"}`}>{v}</dd></div>
)

/** A trip as a boarding pass: the next flight large, any return as a strip, and a stub with the next action. */
export function PassCard({ trip, onPass, onDetails, face, countdown = true }: { trip: Trip; onPass: () => void; onDetails: () => void; face?: boolean | null; countdown?: boolean }) {
  const now = useNow()
  const upcoming = isUpcoming(trip)
  const dead = ["cancelled", "refunded"].includes(trip.status)
  const [main, ...rest] = trip.legs
  const seatsOf = (l: Leg) => trip.seats.filter((s) => s.flightInstanceId === l.flightInstanceId).map((s) => s.seatNumber)
  const st = !dead && main.operationalStatus ? STATUS[main.operationalStatus] : undefined
  const primary = trip.passengers.find((p) => p.isPrimary) ?? trip.passengers[0]
  const showCountdown = countdown && now !== null && departsAt(main) > now
  return (
    <article className={`pass-card relative grid overflow-hidden rounded-[28px] border border-line bg-surface/90 shadow-[var(--panel-shadow)] backdrop-blur-xl md:grid-cols-[1fr_250px] ${dead ? "opacity-70" : ""}`}>
      <div className="min-w-0 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <AirlineLogo airline={main.airline} size={40} />
          <div className="mr-auto min-w-0"><p className="font-bold text-ink">{main.airline} <span className="font-board text-[13px] text-muted">{main.flightNumber}</span></p><p className="text-[12px] text-muted">{main.legLabel === "Return" ? "Return" : rest.length ? "Outbound" : "One way"}{main.aircraft ? `, ${main.aircraft}` : ""}</p></div>
          {st && <span className={`chip ${st[1]}`}>{st[0]}</span>}
          {dead && <span className="chip chip-alert">{trip.status === "refunded" ? "Refunded" : "Cancelled"}</span>}
          <span className="chip chip-sky">{formatDate(main.travelDate, { weekday: "short", day: "numeric", month: "short" })}</span>
        </div>
        <div className="mt-5 grid grid-cols-[auto_1fr_auto] items-end gap-3">
          <div><p className="font-brand text-[44px] font-bold leading-none tracking-tight text-ink sm:text-[54px]">{main.origin}</p><p className="mt-1.5 text-[13px] text-muted">{cityName(main.origin)}, <span className="font-bold text-ink">{formatTime(main.departureTime)}</span></p></div>
          <div className="pb-6"><RouteArc id={trip.id} /></div>
          <div className="text-right"><p className="font-brand text-[44px] font-bold leading-none tracking-tight text-ink sm:text-[54px]">{main.destination}</p><p className="mt-1.5 text-[13px] text-muted"><span className="font-bold text-ink">{formatTime(main.arrivalTime)}</span>, {cityName(main.destination)}</p></div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Detail k="Gate" v={main.gate ?? "TBA"} accent />
          <Detail k={seatsOf(main).length > 1 ? "Seats" : "Seat"} v={seatsOf(main).join(", ") || "Not chosen"} accent />
          <Detail k="Travellers" v={trip.passengers.length} />
          <Detail k="PNR" v={trip.pnr} />
        </dl>
        {upcoming && showCountdown && <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2"><span className="text-[13px] font-semibold text-muted">Departs in</span><FlipCountdown at={departsAt(main)} size="sm" /></div>}
        {rest.map((l) => (
          <div key={l.flightInstanceId} className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-line bg-raised/50 px-4 py-3">
            <AirlineLogo airline={l.airline} size={30} />
            <span className="text-[12px] text-muted">Return <span className="font-board text-ink">{l.flightNumber}</span><br />{formatDate(l.travelDate, { weekday: "short", day: "numeric", month: "short" })}</span>
            <span className="flex flex-1 items-center gap-3 font-brand text-[22px] font-bold text-ink">{l.origin}<span className="h-px min-w-8 flex-1 border-t-2 border-dashed border-line-strong" />{l.destination}</span>
            <span className="text-[12px] text-muted">{formatTime(l.departureTime)}</span>
            <span className="text-[12px] text-muted">Gate <b className="font-board text-ink">{l.gate ?? "TBA"}</b></span>
            <span className="text-[12px] text-muted">Seat <b className="font-board text-accent">{seatsOf(l).join(", ") || "—"}</b></span>
          </div>
        ))}
      </div>

      <div className="pass-stub relative flex flex-col gap-3 border-t-2 border-dashed border-line-strong p-5 md:border-l-2 md:border-t-0">
        <span aria-hidden className="absolute -left-3 -top-3 hidden h-6 w-6 rounded-full bg-canvas md:block" />
        <span aria-hidden className="absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full bg-canvas md:block" />
        <p className="text-[12px] text-muted">Passenger{trip.passengers.length > 1 ? "s" : ""}</p>
        <p className="-mt-2 font-bold leading-snug text-ink">{primary?.name}{trip.passengers.length > 1 && <span className="font-semibold text-muted"> +{trip.passengers.length - 1}</span>}</p>
        <Barcode seed={`${trip.pnr}${main.flightNumber}`} className="h-12 w-full text-ink/80" />
        {!dead && upcoming && (face === false ? (
          <Link href={`/check-in?pnr=${trip.pnr}`} className="pill-cta flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px]"><ScanFace className="h-4 w-4" /> Set up face check-in</Link>
        ) : (
          <Link href={`/check-in?pnr=${trip.pnr}`} className="pill-cta flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px]"><ScanFace className="h-4 w-4" /> Check in</Link>
        ))}
        {!dead && <button onClick={onPass} className="btn btn-quiet btn-sm w-full"><Ticket /> Boarding pass</button>}
        <button onClick={onDetails} className="btn btn-ghost btn-sm w-full"><ReceiptText /> Trip details</button>
      </div>
    </article>
  )
}

/** The next flight seen through an aircraft window: the shared sky, a wing with a blinking nav light, and a half-raised blind. */
export function Porthole() {
  return (
    <div className="porthole relative h-[230px] w-[180px] shrink-0 rounded-[90px] p-3 shadow-[var(--pop-shadow)]" aria-hidden>
      <div className="relative h-full w-full overflow-hidden rounded-[78px] shadow-[inset_0_6px_18px_rgb(0_0_0/0.35)]">
        <SkyScene seed={21} height={230} deck={90} puffs={1} orb={{ right: 18, top: 26 }} jets={0} />
        <svg viewBox="0 0 160 210" className="absolute inset-0 h-full w-full">
          <path d="M-10 150 L120 118 L170 124 L170 136 L-10 186 Z" fill="var(--wing, #cbd5e1)" />
          <path d="M-10 150 L120 118 L170 124" fill="none" stroke="rgb(255 255 255 / 0.6)" strokeWidth="1.5" />
          <circle cx="118" cy="120" r="3" fill="#ef4444"><animate attributeName="opacity" values="1;0.15;1" dur="1.3s" repeatCount="indefinite" /></circle>
        </svg>
        <div className="porthole-blind absolute inset-x-0 top-0 h-[22%] rounded-t-[78px]" />
        <div className="absolute inset-0 rounded-[78px] bg-gradient-to-br from-white/25 via-transparent to-transparent" />
      </div>
    </div>
  )
}

/** NavPoints as a gauge towards the next 1,000. */
export function PointsRing({ points }: { points: number }) {
  const goal = Math.max(1000, Math.ceil((points + 1) / 1000) * 1000)
  const r = 44, c = 2 * Math.PI * r, pct = Math.min(1, points / goal)
  return (
    <div className="relative h-[112px] w-[112px] shrink-0">
      <svg viewBox="0 0 112 112" className="absolute inset-0 -rotate-90">
        <circle cx="56" cy="56" r={r} fill="none" strokeWidth="9" className="stroke-line" />
        <circle cx="56" cy="56" r={r} fill="none" strokeWidth="9" strokeLinecap="round" stroke="url(#pr-g)" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset 900ms var(--ease-out)" }} />
        <defs><linearGradient id="pr-g" x1="0" x2="1"><stop offset="0" stopColor="#fcd34d" /><stop offset="1" stopColor="#f59e0b" /></linearGradient></defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center"><span><span className="num block font-brand text-[24px] font-bold leading-none text-ink">{points.toLocaleString("en-IN")}</span><span className="text-[11px] text-muted">of {goal.toLocaleString("en-IN")}</span></span></div>
    </div>
  )
}

export const FlightIcon = Plane

/** The next flight seen through the aircraft window, with a live departure-board countdown. Used on Trips and Overview. */
export function NextTripHero({ trip, onPass, onDetails, face }: { trip: Trip; onPass: () => void; onDetails: () => void; face?: boolean | null }) {
  const now = useNow()
  const leg = trip.legs.find((l) => now === null || departsAt(l) > now - 3 * 3600_000) ?? trip.legs[0]
  const seats = trip.seats.filter((x) => x.flightInstanceId === leg.flightInstanceId).map((x) => x.seatNumber).join(", ")
  const st = leg.operationalStatus ? STATUS[leg.operationalStatus] : undefined
  const days = now === null ? null : Math.max(0, Math.ceil((departsAt(leg) - now) / 86400000))
  return (
    <section aria-label="Next flight" className="panel relative overflow-hidden">
      <div className="flex flex-col gap-7 p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="mx-auto sm:mx-0"><Porthole /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-muted">Your next flight{days !== null && days > 0 ? `, in ${days} ${days === 1 ? "day" : "days"}` : ""}</span>
            {st && <span className={`chip ${st[1]}`}>{st[0]}</span>}
          </div>
          <h2 className="mt-1 flex flex-wrap items-center gap-x-3 text-3xl font-extrabold tracking-tight text-ink sm:text-[36px]">{cityName(leg.origin)} <ArrowRight className="h-6 w-6 text-sky-signal" /> {cityName(leg.destination)}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-muted"><AirlineLogo airline={leg.airline} size={20} /> {leg.airline} <span className="font-board">{leg.flightNumber}</span><span aria-hidden>·</span>{formatDate(leg.travelDate, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(leg.departureTime)}</p>
          <div className="mt-6"><FlipCountdown at={departsAt(leg)} size="md" /></div>
          <dl className="mt-6 grid grid-cols-3 gap-2.5">
            <Detail k={seats.includes(",") ? "Seats" : "Seat"} v={seats || "Not chosen"} accent />
            <Detail k="Gate" v={leg.gate ?? "TBA"} accent />
            <Detail k="PNR" v={trip.pnr} />
          </dl>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href={`/check-in?pnr=${trip.pnr}`} className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><ScanFace className="h-4 w-4" /> {face === false ? "Set up face check-in" : "Check in"}</Link>
            <button onClick={onPass} className="btn btn-quiet"><Ticket /> Boarding pass</button>
            <button onClick={onDetails} className="btn btn-ghost"><ReceiptText /> Trip details</button>
          </div>
        </div>
      </div>
    </section>
  )
}

/** A later trip as one slim row, so the next flight keeps the stage. */
export function TripRow({ trip, onPass, onDetails }: { trip: Trip; onPass: () => void; onDetails: () => void }) {
  const l = nextLeg(trip)
  const ret = trip.legs.length > 1
  const seats = trip.seats.filter((x) => x.flightInstanceId === l.flightInstanceId).map((x) => x.seatNumber).join(", ")
  const dead = ["cancelled", "refunded"].includes(trip.status)
  return (
    <article className={`panel lift grid items-center gap-4 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-5 ${dead ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-3">
        <AirlineLogo airline={l.airline} size={40} />
        <div className="w-[88px] text-center"><p className="num text-[13px] font-bold text-ink">{formatDate(l.travelDate, { day: "numeric", month: "short" })}</p><p className="text-[12px] text-muted">{formatDate(l.travelDate, { weekday: "long" })}</p></div>
      </div>
      <div className="min-w-0">
        <p className="flex items-center gap-2.5 font-brand text-[22px] font-bold leading-none text-ink">{l.origin}<span className="h-px w-8 border-t-2 border-dashed border-line-strong" />{l.destination}{ret && <span className="chip chip-sky !text-[11px]">Return {formatDate(trip.legs[trip.legs.length - 1].travelDate, { day: "numeric", month: "short" })}</span>}{dead && <span className="chip chip-alert !text-[11px]">{trip.status === "refunded" ? "Refunded" : "Cancelled"}</span>}</p>
        <p className="mt-1.5 truncate text-[13px] text-muted">{l.airline} <span className="font-board">{l.flightNumber}</span>, {formatTime(l.departureTime)} · PNR <span className="font-board text-ink">{trip.pnr}</span>{seats && <> · Seat <span className="font-board text-accent">{seats}</span></>} · {trip.passengers.length} {trip.passengers.length === 1 ? "traveller" : "travellers"}</p>
      </div>
      <div className="flex gap-2">
        {!dead && <button onClick={onPass} className="btn btn-quiet btn-sm"><Ticket /> Pass</button>}
        <button onClick={onDetails} className="btn btn-ghost btn-sm">Details <ChevronRight /></button>
      </div>
    </article>
  )
}

