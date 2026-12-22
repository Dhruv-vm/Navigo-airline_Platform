"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { ArrowRight, LogIn, MessageCircle, Plane, ScanFace, Sparkles, Ticket } from "lucide-react"
import Shell, { PageHeader } from "@/components/shell"
import dynamic from "next/dynamic"
// Loaded after the page shows, so switching tabs doesn't wait for code that only a tap opens.
const BoardingPassModal = dynamic(() => import("@/components/BoardingPassModal"), { ssr: false })
const TripDetailsModal = dynamic(() => import("@/components/TripDetailsModal"), { ssr: false })
const NavPointsModal = dynamic(() => import("@/components/NavPointsModal"), { ssr: false })
import { FlipCountdown, PassCard, PointsRing, Porthole, departsAt } from "@/components/trip-visuals"
import { AirlineLogo, Empty, Notice } from "@/components/ui/kit"
import { authHeaders } from "@/lib/session"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime, inr, dateIST } from "@/lib/flight-utils"
import { pointsToDiscount, useNavPoints } from "@/lib/navpoints"
import { isUpcoming, nextLeg, useTrips, type Trip } from "@/lib/use-trips"


const noSubscribe = () => () => {}
const istHour = () => Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()))

export default function Dashboard() {
  const { status, user, trips, error, reload } = useTrips()
  const points = useNavPoints()
  const [face, setFace] = useState<boolean | null>(null)
  const [pass, setPass] = useState<Trip | null>(null)
  const [details, setDetails] = useState<Trip | null>(null)
  const [showPoints, setShowPoints] = useState(false)
  // Read the clock only in the browser, so the server's HTML and the first render match.
  const hour = useSyncExternalStore(noSubscribe, istHour, () => -1)
  const today = useSyncExternalStore(noSubscribe, dateIST, () => "")
  useEffect(() => {
    if (status === "user") fetch("/api/biometrics/profile", { headers: authHeaders() }).then((r) => r.json()).then((d) => setFace(!!d.hasProfile)).catch(() => {})
  }, [status])

  if (status === "guest") return <Shell width="max-w-5xl"><PageHeader title="Dashboard" /><div className="panel"><Empty icon={<LogIn />} title="Log in to open your dashboard" action={<Link href="/login?next=/dashboard" className="btn btn-primary">Log in</Link>}>Your next flight, points and face check-in all live here.</Empty></div></Shell>

  const upcoming = (trips ?? []).filter(isUpcoming).sort((a, b) => nextLeg(a).travelDate.localeCompare(nextLeg(b).travelDate))
  const next = upcoming[0]
  const leg = next && nextLeg(next)
  const recent = (trips ?? []).filter((t) => t !== next).slice(0, 3)
  const gates = Object.fromEntries((pass ?? details)?.legs.map((l) => [l.flightInstanceId, l.gate ?? "TBA"]) ?? [])

  const hello = hour < 0 ? "Welcome back" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const seats = next && leg ? next.seats.filter((x) => x.flightInstanceId === leg.flightInstanceId).map((x) => x.seatNumber).join(", ") : ""
  const days = leg && today ? Math.max(0, Math.round((Date.parse(`${leg.travelDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)) : 0
  const actions: [React.ReactNode, string, string, string][] = [
    [<Plane key="p" />, "Book a flight", "Live fares on every date", "/"],
    [<ScanFace key="f" />, "Check in", face ? "Your face is saved" : "Set up once, board by face", "/check-in"],
    [<Ticket key="t" />, "My trips", `${(trips ?? []).filter(isUpcoming).length} upcoming`, "/my-trips"],
    [<MessageCircle key="m" />, "Ask NaviBot", "Fares, gates and baggage", "/navibot"],
  ]

  return (
    <Shell width="max-w-6xl">
      <div className="rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">{hello}{user ? `, ${user.name.split(" ")[0]}` : ""}</h1>
          <p className="mt-2 text-[15px] text-muted">{leg ? <>{cityName(leg.destination)} in <b className="text-ink">{days} {days === 1 ? "day" : "days"}</b>. Everything for your trip is in one place.</> : "Plan your next trip and it will show up here."}</p>
        </div>
        <Link href="/" className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><Plane className="h-4 w-4" /> Book a flight</Link>
      </div>
      {error && <div className="mb-6"><Notice>{error}</Notice></div>}
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <section aria-label="Next flight" className="panel rise relative overflow-hidden" style={{ animationDelay: "60ms" }}>
          {!trips && !error ? <div className="p-8"><div className="skeleton h-56" /></div> : !leg || !next ? (
            <Empty icon={<Plane />} title="No flight booked yet" action={<Link href="/" className="btn btn-primary">Find a flight</Link>}>Your next trip will show up here with a countdown.</Empty>
          ) : (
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
          )}
        </section>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <button onClick={() => setShowPoints(true)} className="panel rise group flex items-center gap-4 p-5 text-left transition-transform hover:-translate-y-0.5" style={{ animationDelay: "120ms" }}>
            <PointsRing points={points} />
            <span className="min-w-0"><span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted"><Sparkles className="h-4 w-4 text-accent" /> NavPoints</span><span className="num mt-1 block font-brand text-[26px] font-bold text-accent">{inr(pointsToDiscount(points))}</span><span className="block text-[12px] text-muted">off your next booking</span><span className="mt-2 inline-block text-[12px] font-bold text-sky-signal group-hover:underline">How points work</span></span>
          </button>
          <Link href="/check-in" className="panel rise group flex items-center gap-4 p-5 transition-transform hover:-translate-y-0.5" style={{ animationDelay: "180ms" }}>
            <span className="relative grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-sky-signal/12 text-sky-signal">
              <ScanFace className="h-9 w-9" />
              {!face && <span aria-hidden className="absolute inset-x-2 top-2 h-0.5 rounded-full bg-amber-glow shadow-[0_0_10px_#fbbf24]" style={{ animation: "scan-y-sm 2.2s ease-in-out infinite alternate" }} />}
            </span>
            <span className="min-w-0"><span className="text-[13px] font-semibold text-muted">Face check-in</span><span className="mt-0.5 block text-lg font-extrabold text-white">{face ? "Your face is saved" : "Not set up yet"}</span><span className="block text-[12px] text-muted">{face ? "Check in with one tap, or delete it any time." : "One scan at home, then walk through the gate."}</span></span>
          </Link>
        </div>
      </div>

      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {actions.map(([icon, t, d, href], i) => (
          <li key={t} className="rise" style={{ animationDelay: `${220 + i * 50}ms` }}>
            <Link href={href} className="panel group flex h-full flex-col gap-3 p-5 transition-all hover:-translate-y-1 hover:shadow-[var(--pop-shadow)]">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-signal/12 text-sky-signal transition-colors group-hover:bg-amber-glow group-hover:text-on-fill [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
              <span><span className="block font-bold text-ink">{t}</span><span className="text-[12px] text-muted">{d}</span></span>
            </Link>
          </li>
        ))}
      </ul>

      {recent.length > 0 && (
        <section className="mt-12">
          <div className="mb-5 flex items-center justify-between"><h2 className="text-2xl font-extrabold text-white">Other trips</h2><Link href="/my-trips" className="btn btn-ghost btn-sm">See all</Link></div>
          <div className="space-y-6">{recent.map((t) => <PassCard key={t.id} trip={t} face={face} onPass={() => setPass(t)} onDetails={() => setDetails(t)} />)}</div>
        </section>
      )}
      <BoardingPassModal booking={pass} isOpen={!!pass} onClose={() => setPass(null)} gateMap={gates} />
      <TripDetailsModal booking={details} isOpen={!!details} onClose={() => setDetails(null)} gateMap={gates} onOpenBoardingPass={() => { setPass(details); setDetails(null) }} onChanged={reload} />
      <NavPointsModal open={showPoints} onClose={() => setShowPoints(false)} points={points} />
    </Shell>
  )
}
