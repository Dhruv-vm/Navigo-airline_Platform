"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Armchair, Check, CreditCard, Lock, Luggage, Plane, UsersRound } from "lucide-react"
import Shell from "@/components/shell"
import { AirlineLogo, Empty, Loading, Spinner } from "@/components/ui/kit"
import { formatDate, formatTime, inr } from "@/lib/flight-utils"
import { totals, type Selection, type StoredFlight } from "@/lib/checkout"

const STEPS: [string, typeof Plane][] = [["Flights", Plane], ["Travellers", UsersRound], ["Seats", Armchair], ["Extras", Luggage], ["Payment", CreditCard]]

/** Progress capsule: done steps turn green, the current one glows, and the track fills as you go. */
export function CheckoutSteps({ step }: { step: number }) {
  return (
    <ol aria-label="Booking progress" className="relative flex items-center gap-1 rounded-full border border-line bg-surface/80 p-1.5 shadow-[var(--panel-shadow)] backdrop-blur-xl">
      {STEPS.map(([s, Icon], i) => {
        const done = i < step, on = i === step
        return (
          <li key={s} aria-current={on ? "step" : undefined} className="relative">
            <span className={`relative flex h-9 items-center gap-2 rounded-full px-2.5 text-[13px] font-bold transition-all duration-500 ${on ? "bg-amber-glow pr-4 text-on-fill shadow-[0_8px_20px_-8px_rgb(245_158_11/0.9)]" : done ? "text-clear" : "text-muted"}`}>
              <span className={`grid h-6 w-6 place-items-center rounded-full ${done ? "bg-clear text-on-fill" : on ? "bg-[#fff]/40" : "bg-raised"}`}>
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Icon className="h-3.5 w-3.5" />}
              </span>
              <span className={on ? "" : "max-lg:sr-only"}>{s}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function Hold({ until }: { until: string }) {
  const router = useRouter()
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 1000)))
    const first = setTimeout(tick, 0); const t = setInterval(tick, 1000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [until])
  useEffect(() => { if (left === 0) router.replace("/checkout/seats?expired=1") }, [left, router])
  if (left === null) return null
  return <p className={`chip num !px-3 !py-1.5 !text-sm ${left < 120 ? "chip-alert" : "chip-amber"}`}><Lock className="h-4 w-4" /> Fare and seats held {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
}

export default function CheckoutShell({ step, back, hold, children }: { step: number; back: { href: string; label: string }; hold?: string; children: ReactNode }) {
  return (
    <Shell footer={false}>
      {/* One checkout bar on every step: back link, steps in the middle, the fare lock on the right. */}
      <div className="mb-8 grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 lg:grid-cols-[1fr_auto_1fr]">
        <Link href={back.href} className="btn btn-ghost btn-sm -ml-3 w-fit"><ArrowLeft /> {back.label}</Link>
        <div className="col-span-2 row-start-2 justify-self-center lg:col-span-1 lg:row-start-auto"><CheckoutSteps step={step} /></div>
        <div className="justify-self-end">{hold && <Hold until={hold} />}</div>
      </div>
      {children}
    </Shell>
  )
}

export const CheckoutGate = ({ state }: { state: null | undefined }) =>
  state === undefined ? <Shell footer={false}><Loading label="Opening your booking" /></Shell>
    : <Shell width="max-w-3xl"><div className="panel"><Empty icon={<Plane />} title="No trip in progress" action={<Link href="/" className="btn btn-primary">Search flights</Link>}>Choose your flights first, then come back here to finish booking.</Empty></div></Shell>

export function FlightLine({ f, label }: { f: StoredFlight; label?: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <AirlineLogo airline={f.airline} size={38} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="flex items-baseline justify-between gap-2"><span className="font-board font-bold text-white">{f.origin} <span className="text-sky-signal">→</span> {f.destination}</span><span className="text-[13px] text-muted">{label}</span></p>
        <p className="truncate text-muted">{formatDate(f.travel_date, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(f.departure_time)} <span className="font-board">{f.flight_number}</span></p>
      </div>
    </div>
  )
}

const TINTS = ["linear-gradient(135deg,#38bdf8,#2563eb)", "linear-gradient(135deg,#fbbf24,#f97316)", "linear-gradient(135deg,#34d399,#0d9488)", "linear-gradient(135deg,#f472b6,#a855f7)"]

/** One leg as a small boarding-pass strip: big airport codes, when, which flight, and the seats picked so far. */
function RailLeg({ f, label, seats }: { f: StoredFlight; label: string; seats?: string[] }) {
  return (
    <div className="rounded-2xl border border-line bg-raised/50 p-3.5">
      <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
        <span className="flex items-center gap-2"><AirlineLogo airline={f.airline} size={22} /><span className="font-semibold text-ink">{label}</span></span>
        <span>{formatDate(f.travel_date, { weekday: "short", day: "numeric", month: "short" })}</span>
      </div>
      <div className="mt-2.5 grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <div><p className="font-brand text-[26px] font-bold leading-none text-ink">{f.origin}</p><p className="num mt-1 text-[12px] text-muted">{formatTime(f.departure_time)}</p></div>
        <div className="relative h-px border-t-2 border-dashed border-line-strong"><Plane className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 fill-current text-sky-signal" /></div>
        <div className="text-right"><p className="font-brand text-[26px] font-bold leading-none text-ink">{f.destination}</p><p className="num mt-1 text-[12px] text-muted">{formatTime(f.arrival_time)}</p></div>
      </div>
      <div className="mt-2.5 flex items-center justify-between text-[12px] text-muted">
        <span className="font-board">{f.flight_number}</span>
        <span>{seats?.length ? <>Seat{seats.length > 1 ? "s" : ""} <b className="font-board text-accent">{seats.join(", ")}</b></> : "Seats next"}</span>
      </div>
    </div>
  )
}

/** The right-hand rail on every checkout step: the trip, who's flying, what's being paid for, and the next action. */
export function FareSummary({ s, cta, onContinue, busy, disabled, error, discount = 0, children }: {
  s: Selection; cta: string; onContinue: () => void; busy?: boolean; disabled?: boolean; error?: string | null; discount?: number; children?: ReactNode
}) {
  const t = totals(s)
  const seatList = [s.departFlight, s.returnFlight].flatMap((f) => (f && s.seatNumbers?.[f.flight_instance_id]) || [])
  const rows: [string, number, string?][] = [[`Fare for ${s.passengers} ${s.passengers === 1 ? "adult" : "adults"}`, t.base], ["Taxes and fees", t.taxes]]
  if (seatList.length || t.seats) rows.push([`Seat${seatList.length > 1 ? "s" : ""} ${seatList.join(", ")}`.trim(), t.seats, t.seats ? undefined : "Included"])
  for (const a of s.addons ?? []) rows.push([`${a.title}, ${a.variant}`, a.price])
  return (
    <aside className="panel h-fit lg:sticky lg:top-[96px]">
      <div className="space-y-2.5 p-4">
        <RailLeg f={s.departFlight} label={s.returnFlight ? "Outbound" : "Your flight"} seats={s.seatNumbers?.[s.departFlight.flight_instance_id]} />
        {s.returnFlight && <RailLeg f={s.returnFlight} label="Return" seats={s.seatNumbers?.[s.returnFlight.flight_instance_id]} />}
      </div>
      {!!s.savedPassengers?.length && (
        <ul className="flex flex-wrap gap-2 px-5 pb-4" aria-label="Travellers">
          {s.savedPassengers.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-[13px]">
              <span className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-extrabold text-[#fff]" style={{ background: TINTS[i % TINTS.length] }}>{(p.first_name?.[0] ?? "") + (p.last_name?.[0] ?? "")}</span>
              <span className="font-semibold text-ink">{[p.first_name, p.last_name].filter(Boolean).join(" ")}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="perforation" />
      <dl className="space-y-2.5 p-5 text-[15px]">
        {rows.map(([k, v, note]) => <div key={k} className="flex justify-between gap-4"><dt className="min-w-0 text-muted">{k}</dt><dd className={`num shrink-0 font-semibold ${note ? "text-clear" : "text-ink"}`}>{note ?? inr(v)}</dd></div>)}
        {discount > 0 && <div className="flex justify-between gap-4 text-clear"><dt>NavPoints</dt><dd className="num font-semibold">−{inr(discount)}</dd></div>}
        <div className="flex items-end justify-between border-t border-line pt-4"><dt className="font-bold text-ink">Total</dt><dd className="num text-3xl font-extrabold text-accent">{inr(t.grand - discount)}</dd></div>
        <p className="text-[12px] text-muted">All taxes and fees included. Nothing is added at payment.</p>
      </dl>
      <div className="space-y-3 px-5 pb-5">
        {children}
        {error && <p role="alert" className="text-sm font-semibold text-alert">{error}</p>}
        <button onClick={onContinue} disabled={busy || disabled} className="pill-cta flex min-h-[52px] w-full items-center justify-center gap-2 rounded-control text-[15px]">{busy && <Spinner />} {cta}</button>
      </div>
    </aside>
  )
}
