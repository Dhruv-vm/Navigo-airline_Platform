"use client"

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { ArrowRight, ArrowUp, CalendarSearch, Compass, Plane, PlaneTakeoff, ScanFace, Ticket } from "lucide-react"
import { LogoMark } from "@/components/logo"
import { AirlineLogo } from "@/components/ui/kit"
import { authHeaders } from "@/lib/session"
import { saveSelection, type StoredFlight } from "@/lib/checkout"
import { cityName } from "@/lib/airports"
import { allIn, formatDate, formatTime, inr, tripFare, timestamp } from "@/lib/flight-utils"
import type { Ctx, Reply, Trip, Widget } from "@/lib/navibot"

type Msg = { id: number; from: "bot" | "you"; text: string; widget?: Widget; suggestions?: string[] }
type ChatFlight = Extract<Widget, { type: "flights" }>["flights"][number]
const STORE = "navigo:chat"
const ease = [0.23, 1, 0.32, 1] as const

export const START: Msg = { id: 0, from: "bot", text: "Hi, I'm NaviBot. Tell me where and when you'd like to fly, and I'll show live fares you can book right here." }
const QUICK = [
  { icon: <PlaneTakeoff />, label: "Find flights", ask: "Find flights" },
  { icon: <CalendarSearch />, label: "Cheapest day", ask: "Cheapest day to fly" },
  { icon: <Compass />, label: "Trip ideas", ask: "Trip ideas" },
  { icon: <Ticket />, label: "My trips", ask: "Show my trips" },
  { icon: <ScanFace />, label: "Face check-in", ask: "How does face check-in work?" },
]
const short = (d: string) => formatDate(d, { day: "numeric", month: "short" })

// **bold** and "- " lists, rendered as React nodes so replies can never inject HTML.
const bold = (t: string): ReactNode => t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i} className="font-bold text-white">{p}</strong> : <Fragment key={i}>{p}</Fragment>))
const Body = ({ text }: { text: string }) => <>{text.split("\n").map((l, i) => (l.startsWith("- ") ? <p key={i} className="flex gap-2"><span className="text-sky-signal">•</span><span>{bold(l.slice(2))}</span></p> : l ? <p key={i}>{bold(l)}</p> : <div key={i} className="h-1.5" />))}</>

function FlightCards({ w, onBook, onNavigate }: { w: Extract<Widget, { type: "flights" }>; onBook: (f: ChatFlight) => void; onNavigate?: () => void }) {
  return (
    <div className="-mx-4 sm:-mx-5">
      <p className="mb-2 px-4 text-[13px] font-semibold text-muted sm:px-5"><span className="font-board text-ink">{w.origin} → {w.destination}</span>, {formatDate(w.date, { weekday: "short", day: "numeric", month: "short" })}, {w.pax} {w.pax === 1 ? "adult" : "adults"}</p>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:px-5 [scrollbar-width:none]">
        {w.flights.map((f, i) => {
          const tag = (f.tags as string[] | undefined)?.find((t) => t !== "Recommended")
          return (
            <motion.article key={f.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i, duration: 0.35, ease }}
              className="panel relative flex w-[252px] shrink-0 snap-start flex-col !rounded-2xl p-3.5">
              {tag && <span className={`chip absolute right-3 top-3 !px-2 !py-0.5 !text-[11px] ${tag === "Cheapest" ? "chip-clear" : tag === "Fastest" ? "chip-sky" : "chip-amber"}`}>{tag}</span>}
              <div className="flex items-center gap-2.5 pr-16"><AirlineLogo airline={f.airline} size={30} /><div className="min-w-0"><p className="truncate text-[13px] font-bold text-ink">{f.airline}</p><p className="font-board text-[11px] text-muted">{f.flight_number}</p></div></div>
              <div className="mt-3.5 flex items-center gap-2">
                <div><p className="num whitespace-nowrap text-[16px] font-extrabold leading-none tracking-tight text-white">{formatTime(f.departure_time)}</p><p className="font-board mt-1 text-[11px] font-semibold text-sky-signal">{f.origin}</p></div>
                <div className="flex-1 text-center"><p className="text-[11px] text-muted">{f.duration}</p><div className="relative my-1 h-px bg-line-strong"><Plane className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 text-muted" /></div><p className="text-[11px] text-muted">{f.stops ? `${f.stops} stop` : "Non-stop"}</p></div>
                <div className="text-right"><p className="num whitespace-nowrap text-[16px] font-extrabold leading-none tracking-tight text-white">{formatTime(f.arrival_time)}</p><p className="font-board mt-1 text-[11px] font-semibold text-sky-signal">{f.destination}</p></div>
              </div>
              <div className="mt-3.5 flex items-end justify-between gap-2 border-t border-line pt-3">
                <div><p className="num text-lg font-extrabold leading-none text-accent">{inr(allIn(f))}</p><p className="mt-1 text-[11px] text-muted">{f.available_seats <= 20 ? <span className="font-bold text-alert">{f.available_seats} seats left</span> : "per adult"}</p></div>
                <button onClick={() => onBook(f)} className="btn btn-primary btn-sm !min-h-9 !px-4">Book</button>
              </div>
            </motion.article>
          )
        })}
        <Link href={w.href} onClick={onNavigate} className="panel lift flex w-[150px] shrink-0 snap-start flex-col items-center justify-center gap-2 !rounded-2xl p-4 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sky-signal/12 text-sky-signal"><ArrowRight className="h-5 w-5" /></span>
          <span className="text-[13px] font-bold text-ink">See all {w.total} flights</span><span className="text-[11px] text-muted">With filters</span>
        </Link>
      </div>
    </div>
  )
}

function FareBars({ w, onPick }: { w: Extract<Widget, { type: "fares" }>; onPick: (d: string) => void }) {
  const prices = w.fares.map((f) => f.price).filter((p): p is number => p !== null)
  const low = Math.min(...prices), high = Math.max(...prices)
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = row.current?.querySelector<HTMLElement>("[data-low]"); if (el && row.current) row.current.scrollTo({ left: el.offsetLeft - row.current.clientWidth / 2, behavior: "smooth" }) }, [])
  return (
    <div className="-mx-4 sm:-mx-5">
      <div ref={row} className="relative flex h-[150px] items-end gap-1.5 overflow-x-auto px-4 pb-1 sm:px-5 [scrollbar-width:none]">
        {w.fares.map((f, i) => (
          <button key={f.date} data-low={f.price === low ? "" : undefined} disabled={f.price === null} onClick={() => onPick(f.date)} aria-label={`${short(f.date)}: ${f.price ? inr(f.price) : "sold out"}`}
            className="group flex h-full w-9 shrink-0 flex-col items-center justify-end gap-1">
            <span className={`num text-[10px] font-bold ${f.price === low ? "text-clear" : "text-muted group-hover:text-white"}`}>{f.price ? `${(f.price / 1000).toFixed(1)}k` : "–"}</span>
            <motion.span initial={{ height: 0 }} animate={{ height: f.price ? `${18 + ((f.price - low) / Math.max(1, high - low)) * 62}%` : "4%" }} transition={{ delay: i * 0.02, duration: 0.45, ease }}
              className={`w-full rounded-t-md transition-colors ${f.price === low ? "bg-clear" : "bg-sky-signal/35 group-hover:bg-sky-signal"}`} />
            <span className="text-center text-[10px] leading-tight text-muted"><span className="block">{formatDate(f.date, { weekday: "narrow" })}</span><span className="block font-bold text-ink">{formatDate(f.date, { day: "numeric" })}</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}

function TripCard({ t, onNavigate }: { t: Trip; onNavigate?: () => void }) {
  return (
    <div className="panel !rounded-2xl p-3.5">
      <div className="flex items-center justify-between gap-3"><p className="font-board font-bold text-white">{t.route}</p><span className={`chip ${t.status === "confirmed" ? "chip-clear" : "chip-alert"}`}>{t.status === "confirmed" ? "Confirmed" : t.status[0].toUpperCase() + t.status.slice(1)}</span></div>
      <p className="mt-1 text-[13px] text-muted">{t.date}, {t.time}. <span className="font-board">{t.flight}</span></p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]"><div><dt className="text-muted">PNR</dt><dd className="font-board font-bold text-accent">{t.pnr}</dd></div><div><dt className="text-muted">Seats</dt><dd className="font-board font-bold text-ink">{t.seats}</dd></div><div><dt className="text-muted">Gate</dt><dd className="font-board font-bold text-ink">{t.gate}</dd></div></dl>
      {t.status === "confirmed" && <div className="mt-3 flex gap-2"><Link href={`/check-in?pnr=${t.pnr}`} onClick={onNavigate} className="btn btn-primary btn-sm flex-1"><ScanFace /> Check in</Link><Link href="/my-trips" onClick={onNavigate} className="btn btn-quiet btn-sm flex-1"><Ticket /> Pass</Link></div>}
    </div>
  )
}

const Typing = () => (
  <div className="flex items-end gap-2.5" role="status" aria-label="NaviBot is typing">
    <LogoMark size={30} />
    <span className="flex gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3.5">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-muted" style={{ animation: `typing 1.1s ease-in-out ${i * 0.15}s infinite` }} />)}</span>
  </div>
)

type Saved = { msgs: Msg[]; ctx: Ctx }
const load = (): Saved => { try { const v = JSON.parse(sessionStorage.getItem(STORE) ?? ""); if (Array.isArray(v.msgs)) return v } catch {} return { msgs: [START], ctx: {} } }

export function resetChat() { try { sessionStorage.removeItem(STORE) } catch {} }

export default function NaviBotChat({ onNavigate, ask, resetKey = 0 }: { onNavigate?: () => void; ask?: string; resetKey?: number }) {
  const router = useRouter()
  const [state, setState] = useState<Saved>({ msgs: [START], ctx: {} })
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const n = useRef(1)
  const lastAsk = useRef<string | undefined>(undefined)
  const ready = useRef(false)
  const ctxRef = useRef<Ctx>({})
  useEffect(() => { ctxRef.current = state.ctx }, [state.ctx])

  // The saved chat lives in sessionStorage, so it can only be read after mount (the server has none).
  useEffect(() => { const t = setTimeout(() => { const s = resetKey ? { msgs: [START], ctx: {} } : load(); n.current = Math.max(...s.msgs.map((m) => m.id)) + 1; setState(s); ready.current = true }, 0); return () => clearTimeout(t) }, [resetKey])
  useEffect(() => { if (ready.current) try { sessionStorage.setItem(STORE, JSON.stringify({ msgs: state.msgs.slice(-40), ctx: state.ctx })) } catch {} }, [state])
  useEffect(() => { const el = log.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }) }, [state.msgs, busy])

  const send = useCallback(async (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    setInput("")
    const ctx = ctxRef.current
    setState((s) => ({ ...s, msgs: [...s.msgs, { id: n.current++, from: "you", text: q }] }))
    setBusy(true)
    const started = Date.now()
    let reply: Reply
    try {
      const r = await fetch("/api/navibot", { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ query: q, ctx }) })
      reply = await r.json()
    } catch { reply = { reply: "I couldn't connect. Check your internet and try again." } }
    await new Promise((res) => setTimeout(res, Math.max(0, 450 - (Date.now() - started)))) // long enough to see the dots
    setState((s) => ({ ctx: reply.ctx ?? s.ctx, msgs: [...s.msgs, { id: n.current++, from: "bot", text: reply.reply, widget: reply.widget, suggestions: reply.suggestions }] }))
    setBusy(false)
  }, [busy])

  useEffect(() => { if (ask && ask !== lastAsk.current) { lastAsk.current = ask; const t = setTimeout(() => void send(ask), 50); return () => clearTimeout(t) } }, [ask, send])

  const book = (f: ChatFlight, pax: number) => {
    saveSelection({ departFlight: f as unknown as StoredFlight, returnFlight: null, passengers: pax, mode: "oneway", totalPrice: tripFare([f as never], pax).base, origin: f.origin, destination: f.destination, savedAt: timestamp() })
    onNavigate?.()
    router.push("/checkout/passengers")
  }
  const last = state.msgs[state.msgs.length - 1]
  const chips = !busy && last.from === "bot" ? last.suggestions : undefined

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-5">
        {state.msgs.map((m) => m.from === "you" ? (
          <motion.p key={m.id} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.25, ease }} style={{ transformOrigin: "bottom right" }}
            className="ml-auto w-fit max-w-[82%] rounded-2xl rounded-br-md bg-amber-glow px-4 py-2.5 text-[15px] font-semibold text-[#10131c] shadow-[0_6px_16px_-10px_rgb(217_119_6/0.7)]">{m.text}</motion.p>
        ) : (
          <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }} className="space-y-3">
            <div className="flex items-end gap-2.5">
              <LogoMark size={30} />
              <div className="min-w-0 max-w-[85%] space-y-1.5 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-[14.5px] leading-relaxed text-slate-300 shadow-[var(--panel-shadow)]"><Body text={m.text} /></div>
            </div>
            {m.widget && (
              <div className="pl-10">
                {m.widget.type === "flights" && <FlightCards w={m.widget} onBook={(f) => book(f, (m.widget as { pax: number }).pax)} onNavigate={onNavigate} />}
                {m.widget.type === "fares" && <FareBars w={m.widget} onPick={(d) => send(`${cityName((m.widget as { origin: string }).origin)} to ${cityName((m.widget as { destination: string }).destination)} on ${short(d)}`)} />}
                {m.widget.type === "deals" && (
                  <div className="grid grid-cols-2 gap-2">{m.widget.deals.map((d, i) => (
                    <motion.button key={d.destination} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, ease }}
                      onClick={() => send(`${cityName((m.widget as { origin: string }).origin)} to ${d.city} on ${short(d.date)}`)} className="panel lift !rounded-2xl p-3 text-left">
                      <span className="block text-[15px] font-bold text-white">{d.city}</span><span className="text-[12px] text-muted">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                      <span className="num mt-1.5 block font-extrabold text-accent">{inr(d.price)}</span>
                    </motion.button>
                  ))}</div>
                )}
                {m.widget.type === "trips" && <div className="space-y-2">{m.widget.trips.map((t) => <TripCard key={t.pnr} t={t} onNavigate={onNavigate} />)}</div>}
                {m.widget.type === "status" && (
                  <div className="panel !rounded-2xl p-3.5">
                    <div className="flex items-center justify-between"><p className="font-board font-bold text-white">{m.widget.flight.number}</p><span className={`chip ${m.widget.flight.status === "DELAYED" ? "chip-amber" : m.widget.flight.status === "CANCELLED" ? "chip-alert" : "chip-clear"}`}>{m.widget.flight.status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</span></div>
                    <dl className="mt-3 grid grid-cols-4 gap-2 text-[12px]">{[["Route", m.widget.flight.route], ["Departs", m.widget.flight.departs], ["Arrives", m.widget.flight.arrives], ["Gate", m.widget.flight.gate]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-board font-bold text-ink">{v}</dd></div>)}</dl>
                  </div>
                )}
                {m.widget.type === "links" && <div className="flex flex-wrap gap-2">{m.widget.links.map((l) => <Link key={l.href} href={l.href} onClick={onNavigate} className="btn btn-primary btn-sm">{l.label}</Link>)}</div>}
              </div>
            )}
          </motion.div>
        ))}
        {state.msgs.length === 1 && !busy && (
          <div className="grid grid-cols-2 gap-2 pl-10">
            {QUICK.map((q, i) => (
              <motion.button key={q.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05, ease }} onClick={() => send(q.ask)}
                className={`panel lift flex items-center gap-2.5 !rounded-2xl p-3 text-left text-[13px] font-bold text-ink [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:text-sky-signal ${i === QUICK.length - 1 ? "col-span-2" : ""}`}>{q.icon}{q.label}</motion.button>
            ))}
          </div>
        )}
        {busy && <Typing />}
      </div>

      <div className="border-t border-line bg-surface/80 backdrop-blur">
        {chips && chips.length > 0 && (
          <div className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none] sm:px-5">
            {chips.map((c, i) => (
              <motion.button key={c + last.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.04, ease }} onClick={() => send(c)}
                className="shrink-0 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-[13px] font-semibold text-ink transition-colors hover:border-sky-signal hover:text-sky-signal">{c}</motion.button>
            ))}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void send(input) }} className="flex items-center gap-2 p-3 sm:px-4">
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} aria-label="Message NaviBot" placeholder="Try “Mumbai to Dubai next Friday”"
            className="min-h-12 flex-1 rounded-full border border-line-strong bg-[var(--field-bg)] px-5 text-[15px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-muted focus:border-amber-glow focus:shadow-[0_0_0_3px_rgb(251_191_36/0.18)]" />
          <motion.button whileTap={{ scale: 0.9 }} disabled={!input.trim() || busy} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-glow text-[#10131c] transition-opacity disabled:opacity-40"><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></motion.button>
        </form>
      </div>
    </div>
  )
}
