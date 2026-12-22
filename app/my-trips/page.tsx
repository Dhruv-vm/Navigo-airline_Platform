"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, ChevronRight, LogIn, Plane, ScanFace, Search, Ticket, Armchair, BadgeCheck } from "lucide-react"
import Shell from "@/components/shell"
import dynamic from "next/dynamic"
// Loaded after the page shows, so switching tabs doesn't wait for code that only a tap opens.
const BoardingPassModal = dynamic(() => import("@/components/BoardingPassModal"), { ssr: false })
const TripDetailsModal = dynamic(() => import("@/components/TripDetailsModal"), { ssr: false })
import { FlipCountdown, PassCard, Porthole, departsAt } from "@/components/trip-visuals"
import { AirlineLogo, Empty, Notice } from "@/components/ui/kit"
import { formatDate, formatTime } from "@/lib/flight-utils"
import { authHeaders } from "@/lib/session"
import { cityName } from "@/lib/airports"
import { isUpcoming, nextLeg, useTrips, type Trip } from "@/lib/use-trips"

const TABS = [["upcoming", "Upcoming"], ["past", "Past"], ["cancelled", "Cancelled"]] as const
type Tab = (typeof TABS)[number][0]
const tabOf = (t: Trip): Tab => (["cancelled", "refunded"].includes(t.status) ? "cancelled" : isUpcoming(t) ? "upcoming" : "past")

/** What's left before the next trip, worked out from the booking itself. */
function ReadyToFly({ trip, face, onPass }: { trip: Trip; face: boolean | null; onPass: () => void }) {
  const seatsDone = trip.legs.every((l) => trip.passengers.every((p) => trip.seats.some((s) => s.flightInstanceId === l.flightInstanceId && s.passengerId === p.id)))
  const items: { done: boolean; title: string; sub: string; icon: React.ReactNode; href?: string; onClick?: () => void }[] = [
    { done: true, title: "Booking confirmed", sub: `PNR ${trip.pnr}`, icon: <BadgeCheck /> },
    { done: seatsDone, title: seatsDone ? "Seats chosen" : "Seats not chosen yet", sub: seatsDone ? trip.seats.map((s) => s.seatNumber).join(", ") : "Free seats are given at check-in", icon: <Armchair /> },
    { done: !!face, title: face ? "Face check-in ready" : "Set up face check-in", sub: face ? "The gate will recognise you" : "Takes about a minute", icon: <ScanFace />, href: face ? undefined : `/check-in?pnr=${trip.pnr}` },
    { done: false, title: "Boarding passes", sub: `${trip.legs.length * trip.passengers.length} ready to download`, icon: <Ticket />, onClick: onPass },
  ]
  const done = items.slice(0, 3).filter((i) => i.done).length
  const r = 17, c = 2 * Math.PI * r
  return (
    <section className="panel p-5">
      <div className="flex items-center gap-3">
        <span className="relative grid h-11 w-11 place-items-center">
          <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90"><circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" className="stroke-line" /><circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-clear" strokeDasharray={c} strokeDashoffset={c * (1 - done / 3)} /></svg>
          <span className="num text-[12px] font-extrabold text-ink">{done}/3</span>
        </span>
        <div><h2 className="font-extrabold text-ink">Ready to fly</h2><p className="text-[12px] text-muted">{cityName(nextLeg(trip).destination)} trip, {trip.pnr}</p></div>
      </div>
      <ul className="mt-4 space-y-1">
        {items.map((it) => {
          const body = (
            <>
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl [&_svg]:h-[18px] [&_svg]:w-[18px] ${it.done ? "bg-clear/15 text-clear" : "bg-amber-glow/15 text-accent"}`}>{it.done ? <Check strokeWidth={3} /> : it.icon}</span>
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold text-ink">{it.title}</span><span className="block truncate text-[12px] text-muted">{it.sub}</span></span>
              {(it.href || it.onClick) && <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />}
            </>
          )
          const cls = "group flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-raised/70"
          return <li key={it.title}>{it.href ? <Link href={it.href} className={cls}>{body}</Link> : it.onClick ? <button onClick={it.onClick} className={cls}>{body}</button> : <div className={cls}>{body}</div>}</li>
        })}
      </ul>
    </section>
  )
}

export default function MyTrips() {
  const { status, trips, error, reload } = useTrips()
  const [tab, setTab] = useState<Tab>("upcoming")
  const [pass, setPass] = useState<Trip | null>(null)
  const [details, setDetails] = useState<Trip | null>(null)
  const [face, setFace] = useState<boolean | null>(null)
  useEffect(() => {
    if (status === "user") fetch("/api/biometrics/profile", { headers: authHeaders() }).then((r) => r.json()).then((d) => setFace(!!d.hasProfile)).catch(() => {})
  }, [status])
  const list = (trips ?? []).filter((t) => tabOf(t) === tab).sort((a, b) => (tab === "upcoming" ? 1 : -1) * (a.travelDate ?? "").localeCompare(b.travelDate ?? ""))
  const next = (trips ?? []).filter(isUpcoming).sort((a, b) => nextLeg(a).travelDate.localeCompare(nextLeg(b).travelDate))[0]
  const gates = Object.fromEntries((pass ?? details)?.legs.map((l) => [l.flightInstanceId, l.gate ?? "TBA"]) ?? [])

  return (
    <Shell width="max-w-6xl">
      <div className="rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">My trips</h1>
          <p className="mt-2 text-[15px] text-muted">Boarding passes, seats and check-in for every booking.</p>
        </div>
        <div className="flex gap-2.5">
          <Link href="/check-in" className="btn btn-quiet bg-surface/70 backdrop-blur"><Search /> Find a booking</Link>
          <Link href="/" className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><Plane className="h-4 w-4" /> Book a flight</Link>
        </div>
      </div>
      {status === "guest" ? (
        <div className="panel"><Empty icon={<LogIn />} title="Log in to see your trips" action={<Link href="/login?next=/my-trips" className="btn btn-primary">Log in</Link>}>No account? You can still <Link className="font-bold text-sky-signal hover:underline" href="/check-in">look up a booking</Link> with its PNR.</Empty></div>
      ) : (
        <>
          {next && (() => {
            const leg = nextLeg(next)
            const seats = next.seats.filter((s) => s.flightInstanceId === leg.flightInstanceId).map((s) => s.seatNumber).join(", ")
            return (
              <section aria-label="Next flight" className="panel rise relative mb-8 overflow-hidden" style={{ animationDelay: "60ms" }}>
                <div className="flex flex-col gap-6 p-6 sm:flex-row sm:p-7">
                  <div className="mx-auto sm:mx-0"><Porthole /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-semibold text-muted">Your next flight</span>{leg.operationalStatus === "DELAYED" ? <span className="chip chip-amber">Delayed</span> : leg.operationalStatus === "CHECK_IN_OPEN" ? <span className="chip chip-sky">Check-in open</span> : null}</div>
                    <h2 className="mt-1 flex flex-wrap items-center gap-x-3 text-3xl font-extrabold tracking-tight text-white sm:text-[34px]">{cityName(leg.origin)} <ArrowRight className="h-6 w-6 text-sky-signal" /> {cityName(leg.destination)}</h2>
                    <p className="mt-1 flex items-center gap-2 text-[13px] text-muted"><AirlineLogo airline={leg.airline} size={20} /> {leg.airline} <span className="font-board">{leg.flightNumber}</span>, {formatDate(leg.travelDate, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(leg.departureTime)}</p>
                    <div className="mt-5"><FlipCountdown at={departsAt(leg)} size="md" /></div>
                    <dl className="mt-5 grid grid-cols-3 gap-2.5">
                      {[["Seat", seats || "—"], ["Gate", leg.gate ?? "TBA"], ["PNR", next.pnr]].map(([k, v]) => <div key={k} className="rounded-2xl bg-raised/60 px-3.5 py-2.5"><dt className="text-[11px] font-semibold text-muted">{k}</dt><dd className="truncate font-board text-[16px] font-extrabold text-accent">{v}</dd></div>)}
                    </dl>
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <button onClick={() => setPass(next)} className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><Ticket className="h-4 w-4" /> Boarding pass</button>
                      <button onClick={() => setDetails(next)} className="btn btn-quiet">Manage trip</button>
                    </div>
                  </div>
                </div>
              </section>
            )
          })()}
          <div role="tablist" aria-label="Trips" className="mb-6 inline-flex gap-1 rounded-full border border-line bg-surface/80 p-1 shadow-[var(--panel-shadow)] backdrop-blur-xl">
            {TABS.map(([id, label]) => {
              const n = trips?.filter((t) => tabOf(t) === id).length
              return <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold transition-all sm:px-5 ${tab === id ? "bg-ink text-surface shadow" : "text-muted hover:text-ink"}`}>{label}{n !== undefined && <span className={`num grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] ${tab === id ? "bg-amber-glow text-on-fill" : "bg-raised"}`}>{n}</span>}</button>
            })}
          </div>
          {error ? <Notice>{error}</Notice> : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
              <div className="min-w-0 space-y-6">
                {!trips ? [0, 1].map((i) => <div key={i} className="skeleton h-72 !rounded-[28px]" />)
                  : list.length === 0 ? <div className="panel"><Empty icon={<Plane />} title={tab === "upcoming" ? "No upcoming trips" : tab === "past" ? "No past trips yet" : "Nothing cancelled"} action={tab === "upcoming" && <Link href="/" className="btn btn-primary">Find a flight</Link>} /></div>
                  : list.map((t, i) => <div key={t.id} className="rise" style={{ animationDelay: `${i * 80}ms` }}><PassCard trip={t} face={face} onPass={() => setPass(t)} onDetails={() => setDetails(t)} /></div>)}
              </div>
              <aside className="space-y-5 lg:sticky lg:top-24 lg:h-fit">
                {next && <ReadyToFly trip={next} face={face} onPass={() => setPass(next)} />}
                <Link href="/navibot" className="panel group flex items-center gap-3 p-4 transition-transform hover:-translate-y-0.5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-signal/15 text-sky-signal"><Plane className="h-5 w-5" /></span>
                  <span className="flex-1"><span className="block text-[14px] font-bold text-ink">Questions about a trip?</span><span className="text-[12px] text-muted">Ask NaviBot about baggage, gates or check-in</span></span>
                  <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              </aside>
            </div>
          )}
        </>
      )}
      <BoardingPassModal booking={pass} isOpen={!!pass} onClose={() => setPass(null)} gateMap={gates} />
      <TripDetailsModal booking={details} isOpen={!!details} onClose={() => setDetails(null)} gateMap={gates} onOpenBoardingPass={() => { setPass(details); setDetails(null) }} onChanged={reload} />
    </Shell>
  )
}
