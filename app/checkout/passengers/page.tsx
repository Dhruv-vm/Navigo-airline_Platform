"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, ChevronDown, Plane, Plus, Ticket, Trash2, UserRound, UsersRound } from "lucide-react"
import CheckoutShell, { CheckoutGate, FareSummary } from "@/components/checkout-shell"
import RouteBanner, { Stat } from "@/components/route-banner"
import { Barcode, Flap } from "@/components/auth-shell"
import { Notice, Spinner } from "@/components/ui/kit"
import { authHeaders, useSession } from "@/lib/session"
import { api, totals, useSelection, type Selection } from "@/lib/checkout"
import { searchUrl } from "@/components/searchbox"
import { dateIST, formatDate, inr, tripFare, travellersLabel, INFANT_FARE } from "@/lib/flight-utils"

type Kind = "adult" | "child" | "infant"
type Pax = { type?: Kind; title: string; firstName: string; lastName: string; dob: string; gender: string; nationality: string; email: string; mobile: string; frequentFlyer: string; savedId?: string }
type Saved = { id: string; title: string; first_name: string; last_name: string; date_of_birth: string | null; gender: string; nationality: string; frequent_flyer: string | null }
type Errors = Partial<Record<keyof Pax, string>>

const DRAFT = "navigo:paxDraft"
const MAX_PAX = 9
const COUNTRIES = ["India", "United Arab Emirates", "Singapore", "United States", "United Kingdom", "Australia", "Canada", "Germany", "Japan", "Sri Lanka", "Nepal", "Other"]
const TITLES = ["Mr", "Ms", "Mrs", "Mx", "Dr"]
const KID_TITLES = ["Mstr", "Miss"]
const KINDS: [Kind, string, string][] = [["adult", "Adult", "12+"], ["child", "Child", "2 to 11"], ["infant", "Infant", "under 2, on a lap"]]
/** Age in whole years on a given day (both YYYY-MM-DD). */
const ageOn = (dob: string, day: string) => { const [by, bm, bd] = dob.split("-").map(Number), [ty, tm, td] = day.split("-").map(Number); return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0) }
/** The last flight's date: ages are checked against it, as on the server. */
const lastDay = (s: Selection) => (s.returnFlight?.travel_date ?? s.departFlight.travel_date).slice(0, 10)
const GENDERS: [string, string][] = [["male", "Male"], ["female", "Female"], ["other", "Other"]]
const AVATARS = ["linear-gradient(135deg,#38bdf8,#2563eb)", "linear-gradient(135deg,#fbbf24,#f97316)", "linear-gradient(135deg,#34d399,#0d9488)", "linear-gradient(135deg,#f472b6,#a855f7)", "linear-gradient(135deg,#a3e635,#16a34a)", "linear-gradient(135deg,#fb7185,#e11d48)"]
const blank = (): Pax => ({ title: "", firstName: "", lastName: "", dob: "", gender: "", nationality: "India", email: "", mobile: "", frequentFlyer: "" })
const MAX_DOB = `${Number(dateIST().slice(0, 4)) - 12}${dateIST().slice(4)}` // fares on sale are adult fares (12+)
const titleCase = (v: string) => v.replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
const initials = (a: string, b: string) => (a.trim()[0] ?? "") + (b.trim()[0] ?? "")
const fromSaved = (x: Saved): Partial<Pax> => ({ title: x.title ?? "", firstName: titleCase(x.first_name), lastName: titleCase(x.last_name), dob: x.date_of_birth?.slice(0, 10) ?? "", gender: (x.gender ?? "").toLowerCase(), nationality: x.nationality || "India", frequentFlyer: x.frequent_flyer ?? "", savedId: x.id })

function check(p: Pax, primary: boolean, travelDay: string): Errors {
  const e: Errors = {}
  const kind = p.type ?? "adult"
  if (!p.title) e.title = "Choose a title"
  if (!/^[\p{L} .'-]+$/u.test(p.firstName.trim())) e.firstName = "Enter the first name as on the ID"
  if (!/^[\p{L} .'-]+$/u.test(p.lastName.trim())) e.lastName = "Enter the last name as on the ID"
  if (!p.dob) e.dob = "Enter a date of birth"
  else if (p.dob < "1905-01-01" || p.dob > dateIST()) e.dob = "Check the date"
  else {
    const age = ageOn(p.dob, travelDay)
    if (kind === "adult" && age < 12) e.dob = "Under 12 on the travel date: book as a child or infant"
    if (kind === "child" && (age < 2 || age > 11)) e.dob = "Children are 2 to 11 on the travel date"
    if (kind === "infant" && age >= 2) e.dob = "Infants are under 2 on the travel date"
  }
  if (!p.gender) e.gender = "Choose an option"
  if (primary && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) e.email = "Enter an email for the tickets"
  if (primary && !/^\+?\d{10,14}$/.test(p.mobile.replace(/[\s-]/g, ""))) e.mobile = "Enter a 10-digit mobile number"
  return e
}
const required = (primary: boolean) => (primary ? 7 : 5)
const progress = (p: Pax, primary: boolean, day: string) => required(primary) - Object.keys(check(p, primary, day)).length
const isDone = (p: Pax, primary: boolean, day: string) => progress(p, primary, day) >= required(primary)

function Avatar({ p, i, size = 44 }: { p: { firstName: string; lastName: string }; i: number; size?: number }) {
  const txt = initials(p.firstName, p.lastName).toUpperCase()
  return <span className="grid shrink-0 place-items-center rounded-full font-extrabold text-[#fff] shadow-[0_6px_16px_-6px_rgb(15_23_42/0.5)]" style={{ width: size, height: size, background: AVATARS[i % AVATARS.length], fontSize: size * 0.36 }}>{txt || <UserRound style={{ width: size * 0.45, height: size * 0.45 }} />}</span>
}

function Ring({ value, max }: { value: number; max: number }) {
  const r = 17, c = 2 * Math.PI * r
  return (
    <span className="relative grid h-11 w-11 shrink-0 place-items-center" aria-label={`${value} of ${max} details filled`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90"><circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" className="stroke-line" /><circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-amber-glow" strokeDasharray={c} strokeDashoffset={c - (c * value) / max} style={{ transition: "stroke-dashoffset 500ms var(--ease-out)" }} /></svg>
      <span className="num text-[11px] font-bold text-muted">{value}/{max}</span>
    </span>
  )
}

/** Segmented pills instead of a dropdown: one tap, and every option is visible. */
function Pills({ id, label, value, options, error, onPick }: { id: string; label: string; value: string; options: [string, string][]; error?: string; onPick: (v: string) => void }) {
  return (
    <div>
      <p className="label" id={id}>{label}</p>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {options.map(([v, t]) => {
          const on = value === v
          return <button key={v} type="button" role="radio" aria-checked={on} onClick={() => onPick(v)} className={`h-11 min-w-[52px] rounded-xl border px-3.5 text-[14px] font-bold transition-all duration-200 active:scale-95 ${on ? "border-transparent bg-amber-glow text-on-fill shadow-[0_8px_18px_-8px_rgb(245_158_11/0.8)]" : error ? "border-alert/60 bg-[var(--field-bg)] text-ink hover:border-alert" : "border-line bg-[var(--field-bg)] text-ink hover:border-sky-signal/60 hover:bg-raised"}`}>{t}</button>
        })}
      </div>
      {error && <p className="mt-1.5 text-[13px] font-semibold text-alert">{error}</p>}
    </div>
  )
}

function Form({ i, p, errors, primary, onChange }: { i: number; p: Pax; errors: Errors; primary: boolean; onChange: (patch: Partial<Pax>) => void }) {
  const f = (k: keyof Pax, label: string, input: (common: Record<string, unknown>) => React.ReactNode, span = "") => (
    <div className={span}>
      <label className="label" htmlFor={`${k}-${i}`}>{label}</label>
      {input({ id: `${k}-${i}`, className: "input", value: p[k] ?? "", "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-${i}-e` : undefined, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ [k]: e.target.value }) })}
      {errors[k] && <p id={`${k}-${i}-e`} className="mt-1.5 text-[13px] font-semibold text-alert">{errors[k]}</p>}
    </div>
  )
  return (
    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-6">
      <div className="sm:col-span-6"><Pills id={`title-${i}`} label="Title" value={p.title} options={((p.type ?? "adult") === "adult" ? TITLES : KID_TITLES).map((t) => [t, t])} error={errors.title} onPick={(v) => onChange({ title: v })} /></div>
      {f("firstName", "First name", (c) => <input {...c} autoComplete={primary ? "given-name" : "off"} placeholder="As on the ID" onBlur={() => onChange({ firstName: titleCase(p.firstName.trim()) })} />, "sm:col-span-3")}
      {f("lastName", "Last name", (c) => <input {...c} autoComplete={primary ? "family-name" : "off"} placeholder="As on the ID" onBlur={() => onChange({ lastName: titleCase(p.lastName.trim()) })} />, "sm:col-span-3")}
      {f("dob", "Date of birth", (c) => <input {...c} type="date" max={(p.type ?? "adult") === "adult" ? MAX_DOB : dateIST()} min="1905-01-01" />, "sm:col-span-2")}
      <div className="sm:col-span-2"><Pills id={`gender-${i}`} label="Gender" value={p.gender} options={GENDERS} error={errors.gender} onPick={(v) => onChange({ gender: v })} /></div>
      {f("nationality", "Nationality", (c) => <select {...c}>{COUNTRIES.map((o) => <option key={o}>{o}</option>)}</select>, "sm:col-span-2")}
      {primary && f("email", "Email for tickets", (c) => <input {...c} type="email" autoComplete="email" placeholder="you@example.com" />, "sm:col-span-3")}
      {primary && f("mobile", "Mobile number", (c) => <input {...c} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" />, "sm:col-span-3")}
      {f("frequentFlyer", "Frequent flyer number (optional)", (c) => <input {...c} autoComplete="off" />, "sm:col-span-3")}
    </div>
  )
}

/** The pass fills in as names are typed, so the traveller sees exactly what will be printed. */
function PassPreview({ s, pax }: { s: Selection; pax: Pax[] }) {
  const f = s.departFlight
  return (
    <div className="scheme-dark pop relative overflow-hidden rounded-[22px] bg-[#0b1730] text-white">
      <div aria-hidden className="absolute -right-12 -top-16 h-40 w-40 rounded-full bg-sky-500/25 blur-2xl" />
      <div className="relative flex items-center justify-between px-5 pt-5">
        <span className="flex items-center gap-2 text-[13px] font-bold text-slate-300"><Ticket className="h-4 w-4 text-amber-glow" /> Your boarding pass</span>
        <span className="text-[12px] text-slate-400">{formatDate(f.travel_date, { day: "numeric", month: "short" })}</span>
      </div>
      <div className="relative flex items-center gap-3 px-5 pt-3">
        <Flap tile text={f.origin} className="text-[20px] font-extrabold" />
        <span className="relative h-px flex-1 border-t-2 border-dashed border-white/25"><Plane className="absolute -top-[9px] h-4 w-4 rotate-45 fill-amber-glow text-amber-glow" style={{ animation: "fly-across 5s var(--ease-out) infinite" }} /></span>
        <Flap tile text={f.destination} delay={250} className="text-[20px] font-extrabold" />
      </div>
      <ul className="relative mt-4 max-h-[260px] space-y-2 overflow-y-auto px-5">
        {pax.map((p, i) => {
          const name = `${p.title} ${p.firstName} ${p.lastName}`.trim().toUpperCase()
          return (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-white/[0.06] px-3 py-2.5">
              <Avatar p={p} i={i} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-slate-400">Passenger {i + 1}</span>
                {p.firstName || p.lastName ? <Flap text={name} stagger={0} delay={-200} className="block truncate text-[14px] font-bold tracking-wide text-amber-glow" /> : <span className="block text-[14px] text-slate-500">Name appears here</span>}
              </span>
              {isDone(p, i === 0, lastDay(s)) && <Check className="pop-in h-4 w-4 text-emerald-400" strokeWidth={3} />}
            </li>
          )
        })}
      </ul>
      <div className="relative mt-4 border-t-2 border-dashed border-white/15 px-5 pb-4 pt-3">
        <Barcode seed={`${f.flight_number}${pax.map((p) => p.firstName + p.lastName).join("")}`} className="h-9 w-full text-white/80" />
      </div>
    </div>
  )
}

export default function PassengersPage() {
  const router = useRouter()
  const { status, user } = useSession()
  const [s, setS] = useSelection()
  const [pax, setPax] = useState<Pax[]>([])
  const [open, setOpen] = useState(0)
  const [errors, setErrors] = useState<Errors[]>([])
  const [saved, setSaved] = useState<Saved[]>([])
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const count = (s?.passengers ?? 0) + (s?.infants ?? 0)

  // Restore what was typed if the traveller went to log in or pressed back.
  if (count && !pax.length && s) {
    let draft: Pax[] = []
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? "[]") } catch {}
    const children = s.children ?? 0, adults = s.passengers - children
    const kindAt = (i: number): Kind => (i < adults ? "adult" : i < adults + children ? "child" : "infant")
    setPax(Array.from({ length: count }, (_, i) => ({ ...blank(), ...draft[i], type: draft[i]?.type ?? kindAt(i) })))
  }
  useEffect(() => { if (pax.length) sessionStorage.setItem(DRAFT, JSON.stringify(pax)) }, [pax])
  useEffect(() => {
    if (status === "user") fetch("/api/saved-passengers", { headers: authHeaders() }).then((r) => r.json()).then((d) => setSaved(d.passengers ?? [])).catch(() => {})
  }, [status])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t) }, [toast])
  const used = useMemo(() => new Set(pax.map((p) => p.savedId).filter(Boolean)), [pax])
  if (!s || !pax.length) return <CheckoutGate state={s === null ? null : undefined} />

  const day = lastDay(s)
  const perAdult = tripFare([s.departFlight, s.returnFlight], 1).total
  const patch = (i: number, v: Partial<Pax>) => {
    setPax((all) => all.map((p, k) => (k === i ? { ...p, ...v } : p)))
    setErrors((all) => all.map((e, k) => (k === i ? Object.fromEntries(Object.entries(e).filter(([key]) => !(key in v))) : e)))
  }
  // After a card is complete, fold it and open the next traveller who still needs details.
  const advance = (list: Pax[], from: number) => {
    if (!isDone(list[from], from === 0, day)) return
    const next = list.findIndex((p, k) => k !== from && !isDone(p, k === 0, day))
    setTimeout(() => setOpen(next), 450)
  }
  const fill = (i: number, v: Partial<Pax>) => {
    const extra = i === 0 && user && !pax[0].email ? { email: user.email } : {}
    const next = pax.map((p, k) => (k === i ? { ...p, ...v, ...extra } : p))
    patch(i, { ...v, ...extra })
    advance(next, i)
  }
  const me = (): Partial<Pax> => {
    const [first, ...rest] = (user?.name ?? "").trim().split(/\s+/)
    return { firstName: titleCase(first ?? ""), lastName: titleCase(rest.join(" ")), email: user?.email ?? "", savedId: undefined }
  }
  /** Keeps the booking's counts and fare in step with the cards: seated travellers pay the fare, infants the lap fare. */
  const sync = (list: Pax[]) => {
    const infants = list.filter((p) => p.type === "infant").length, children = list.filter((p) => p.type === "child").length
    const seated = list.length - infants
    setS({ ...s, passengers: seated, children, infants, totalPrice: tripFare([s.departFlight, s.returnFlight], seated, infants).total })
    return tripFare([s.departFlight, s.returnFlight], seated, infants).total
  }
  const setKind = (i: number, type: Kind) => {
    const list = pax.map((p, k) => (k === i ? { ...p, type, title: type === "adult" ? (TITLES.includes(p.title) ? p.title : "") : KID_TITLES.includes(p.title) ? p.title : "" } : p))
    const adults = list.filter((p) => (p.type ?? "adult") === "adult").length, infants = list.filter((p) => p.type === "infant").length
    if (infants > adults) { setToast("Each infant sits on an adult's lap, so add an adult first."); return }
    setPax(list); setErrors((e) => e.map((x, k) => (k === i ? {} : x)))
    setToast(`Fare is now ${inr(sync(list))}.`)
  }
  const addTraveller = (from?: Saved) => {
    if (pax.length >= MAX_PAX) return
    const p = { ...blank(), ...(from ? fromSaved(from) : {}) }
    const list = [...pax, { ...p, type: "adult" as Kind }]
    setPax(list); setErrors((e) => [...e, {}])
    const total = sync(list)
    setOpen(from && isDone(p, false, day) ? -1 : list.length - 1)
    setToast(`${from ? titleCase(`${from.first_name} ${from.last_name}`) : "Traveller " + list.length} added. Fare is now ${inr(total)}.`)
    setTimeout(() => document.getElementById(`pax-${list.length - 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60)
  }
  const removeTraveller = (i: number) => {
    const name = pax[i].firstName || `Traveller ${i + 1}`
    const list = pax.filter((_, k) => k !== i)
    const adults = list.filter((p) => (p.type ?? "adult") === "adult").length, infants = list.filter((p) => p.type === "infant").length
    if (infants > adults) { setToast("Each infant sits on an adult's lap. Remove an infant first."); return }
    setPax(list); setErrors((e) => e.filter((_, k) => k !== i)); setOpen(-1)
    setToast(`${name} removed. Fare is now ${inr(sync(list))}.`)
  }

  const submit = async () => {
    const all = pax.map((p, i) => check(p, i === 0, day))
    setErrors(all)
    const bad = all.findIndex((e) => Object.keys(e).length)
    if (bad >= 0) {
      setOpen(bad); setError("Some details still need attention.")
      setTimeout(() => document.getElementById(`pax-${bad}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
      return
    }
    if (status !== "user") { router.push("/login?next=/checkout/passengers"); return }
    setBusy(true); setError(null)
    const t = totals({ ...s, seatSelectionPrice: 0, addons: [] })
    try {
      const d = await api("/api/bookings", "POST", {
        bookingId: s.bookingId, departFlightInstanceId: s.departFlight.flight_instance_id, returnFlightInstanceId: s.returnFlight?.flight_instance_id ?? null,
        passengers: pax.map((p, i) => ({ ...p, firstName: titleCase(p.firstName.trim()), lastName: titleCase(p.lastName.trim()), type: p.type ?? "adult", countryCode: "+91", isPrimaryContact: i === 0 })),
        baseFare: t.base, taxesAndFees: t.taxes, seatSelectionPrice: 0, mealsPrice: 0, totalPrice: t.total, saveForNextTime: remember,
      })
      setS({ ...s, bookingId: d.bookingId, savedPassengers: d.passengers, seatSelectionPrice: 0, holdExpiresAt: undefined, addons: [] })
      router.push("/checkout/seats")
    } catch (e) {
      // The fare moved since search: show the live price everywhere, then let them continue.
      const c = (e as { conflict?: { fares?: Record<string, { final_price: number; tax_amount: number; fee_amount: number }> } }).conflict
      if (c?.fares) {
        const upd = <T extends { flight_instance_id: string } | null | undefined>(f: T): T => (f && c.fares![f.flight_instance_id] ? { ...f, ...c.fares![f.flight_instance_id] } : f)
        setS({ ...s, departFlight: upd(s.departFlight), returnFlight: upd(s.returnFlight) })
      }
      setError((e as Error).message); setBusy(false)
    }
  }
  const back = searchUrl({ origin: s.origin, destination: s.destination, depart: s.departFlight.travel_date, ret: s.returnFlight?.travel_date ?? null, pax: s.passengers, children: s.children, infants: s.infants })
  const ready = pax.filter((p, i) => isDone(p, i === 0, day)).length
  const grand = totals({ ...s, seatSelectionPrice: 0, addons: [] }).grand
  const dayLabel = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short" })
  const spare = saved.filter((x) => !used.has(x.id))
  const cta = status === "guest" ? "Log in and continue" : "Continue to seats"

  return (
    <CheckoutShell step={1} back={{ href: back, label: "Change flights" }}>
      <div className="mb-8">
        <RouteBanner origin={s.departFlight.origin} destination={s.departFlight.destination}
          sub={<>{dayLabel(s.departFlight.travel_date)}{s.returnFlight && ` to ${dayLabel(s.returnFlight.travel_date)}`}, {travellersLabel(s.passengers, s.children, s.infants)}</>}
          stats={<>
            <Stat icon={<UsersRound className="text-sky-signal" />}>{ready} of {count} {count === 1 ? "traveller" : "travellers"} ready</Stat>
            <Stat icon={<Ticket className="text-accent" />}>{s.returnFlight ? "Round trip" : "One way"} {inr(grand)}</Stat>
            <Stat icon={<Plane className="text-clear" />}>{s.departFlight.stops ? `${s.departFlight.stops} stop` : "Non-stop"}{s.departFlight.duration ? `, ${s.departFlight.duration}` : ""}</Stat>
          </>} />
      </div>
      <div className="grid gap-8 pb-24 lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white">Who&apos;s travelling?</h1>
              <p className="mt-2 text-[15px] text-muted">Enter names exactly as they appear on the Aadhaar or passport.</p>
            </div>
            <div className="w-40" aria-label={`${ready} of ${count} travellers ready`}>
              <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gradient-to-r from-sky-signal to-clear transition-[width] duration-500" style={{ width: `${(ready / Math.max(1, count)) * 100}%` }} /></div>
              <p className="num mt-1.5 text-right text-[12px] font-semibold text-muted">{ready}/{count} ready</p>
            </div>
          </div>
          {status === "guest" && <div className="mt-5"><Notice tone="sky"><Link href="/login?next=/checkout/passengers" className="font-bold underline">Log in</Link> to fill in saved travellers. You&apos;ll need an account to finish booking.</Notice></div>}

          <div className="mt-6 space-y-4">
            {pax.map((p, i) => {
              const isOpen = open === i, primary = i === 0, got = progress(p, primary, day), max = required(primary), done = got >= max
              const bad = errors[i] && Object.keys(errors[i]).length
              const choices = saved.filter((x) => !used.has(x.id) || p.savedId === x.id)
              const mine = primary && status === "user" && user?.name
              return (
                <section id={`pax-${i}`} key={i} className={`panel rise relative scroll-mt-28 overflow-hidden transition-shadow ${bad ? "!border-alert/50" : ""} ${isOpen ? "shadow-[var(--pop-shadow)]" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
                  {isOpen && <span aria-hidden className="absolute inset-y-0 left-0 w-1 rounded-r" style={{ background: AVATARS[i % AVATARS.length] }} />}
                  <div className="flex items-center gap-2 pr-3">
                    <h2 className="min-w-0 flex-1"><button onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex w-full items-center gap-4 p-5 text-left">
                      <Avatar p={p} i={i} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-bold text-white">{p.firstName ? `${p.title ? p.title + " " : ""}${titleCase(p.firstName)} ${titleCase(p.lastName)}` : `Traveller ${i + 1}`}</span>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                          <span>{KINDS.find(([k]) => k === (p.type ?? "adult"))?.[1]}</span>
                          {primary && <span className="chip chip-sky !py-0.5 !text-[11px]">Gets the tickets</span>}
                          {p.savedId && <span className="chip chip-clear !py-0.5 !text-[11px]">Saved traveller</span>}
                          {!isOpen && done && <span className="text-[13px]">{GENDERS.find(([g]) => g === p.gender)?.[1]}, born {formatDate(p.dob, { day: "numeric", month: "short", year: "numeric" })}, {p.nationality}</span>}
                          {!isOpen && !done && bad ? <span className="text-[13px] font-semibold text-alert">Details missing</span> : null}
                        </span>
                      </span>
                      {done ? <span className="pop-in grid h-11 w-11 shrink-0 place-items-center rounded-full bg-clear/15 text-clear"><Check className="h-5 w-5" strokeWidth={3} /></span> : <Ring value={got} max={max} />}
                      <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                    </button></h2>
                    {!primary && <button onClick={() => removeTraveller(i)} aria-label={`Remove ${p.firstName || `traveller ${i + 1}`}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-alert/10 hover:text-alert"><Trash2 className="h-4 w-4" /></button>}
                  </div>
                  {isOpen && (
                    <div className="slide-up border-t border-line p-5 sm:p-6">
                      {(mine || choices.length > 0) && (
                        <div className="mb-6 rounded-2xl bg-raised/60 p-4">
                          <p className="mb-3 text-sm font-semibold text-muted">Quick fill</p>
                          <div className="flex flex-wrap gap-2">
                            {mine && (
                              <button onClick={() => fill(i, me())} className="flex items-center gap-2.5 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-4 text-[14px] font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-signal/60 active:scale-95">
                                <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-sky-signal text-[#fff]"><UserRound className="h-4 w-4" /></span>It&apos;s me
                              </button>
                            )}
                            {choices.map((x, k) => {
                              const on = p.savedId === x.id
                              return (
                                <button key={x.id} onClick={() => fill(i, fromSaved(x))} className={`flex items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-4 text-[14px] font-semibold transition-all duration-200 active:scale-95 ${on ? "border-amber-glow bg-amber-glow/15 text-ink" : "border-line bg-surface text-ink hover:-translate-y-0.5 hover:border-sky-signal/60"}`}>
                                  <Avatar p={{ firstName: x.first_name, lastName: x.last_name }} i={k + 2} size={30} />
                                  <span>{titleCase(`${x.first_name} ${x.last_name}`)}</span>
                                  {on && <Check className="h-4 w-4 text-accent" strokeWidth={3} />}
                                </button>
                              )
                            })}
                          </div>
                          {mine && <p className="mt-2.5 text-[12px] text-muted">&ldquo;It&apos;s me&rdquo; fills your name and email. Add the rest once and it&apos;s saved for next time.</p>}
                        </div>
                      )}
                      {!primary && (
                        <div role="radiogroup" aria-label="Traveller type" className="mb-5 flex flex-wrap gap-2">
                          {KINDS.map(([k, label, note]) => {
                            const on = (p.type ?? "adult") === k
                            return <button key={k} type="button" role="radio" aria-checked={on} onClick={() => !on && setKind(i, k)} className={`rounded-xl border px-3.5 py-2 text-left text-[14px] font-bold transition-colors ${on ? "border-transparent bg-amber-glow text-on-fill" : "border-line bg-[var(--field-bg)] text-ink hover:border-sky-signal/60"}`}>{label}<span className={`ml-1.5 text-[12px] font-semibold ${on ? "" : "text-muted"}`}>{note}</span></button>
                          })}
                        </div>
                      )}
                      {p.type === "infant" && <p className="mb-5 rounded-2xl bg-raised/60 px-4 py-3 text-[13px] text-muted">Flies on an adult&apos;s lap, no seat, {inr(INFANT_FARE)} per flight.</p>}
                      <Form i={i} p={p} primary={primary} errors={errors[i] ?? {}} onChange={(v) => patch(i, v)} />
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        {i < pax.length - 1 && <button onClick={() => { const e = check(p, primary, day); setErrors((all) => { const n = pax.map((_, k) => all[k] ?? {}); n[i] = e; return n }); if (!Object.keys(e).length) setOpen(i + 1) }} className="btn btn-quiet">Next traveller</button>}
                        {i === pax.length - 1 && done && <button onClick={() => setOpen(-1)} className="btn btn-quiet"><Check className="h-4 w-4" /> Done</button>}
                      </div>
                    </div>
                  )}
                </section>
              )
            })}

            {pax.length < MAX_PAX ? (
              <div className="rounded-panel border-2 border-dashed border-line-strong p-5 transition-colors hover:border-sky-signal/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button onClick={() => addTraveller()} className="group flex items-center gap-3 text-left">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-sky-signal/15 text-sky-signal transition-transform duration-300 group-hover:rotate-90"><Plus className="h-5 w-5" /></span>
                    <span><span className="block font-bold text-ink">Add another traveller</span><span className="num block text-[13px] text-muted">{inr(perAdult)} more per adult{s.returnFlight ? ", both ways" : ""}</span></span>
                  </button>
                  {spare.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] text-muted">or add</span>
                      {spare.slice(0, 4).map((x, k) => (
                        <button key={x.id} onClick={() => addTraveller(x)} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-[13px] font-semibold text-ink transition-all hover:-translate-y-0.5 hover:border-sky-signal/60 active:scale-95">
                          <Avatar p={{ firstName: x.first_name, lastName: x.last_name }} i={k + 2} size={24} />{titleCase(x.first_name)}<Plus className="h-3.5 w-3.5 text-muted" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : <p className="text-center text-[13px] text-muted">You can book up to {MAX_PAX} travellers at a time.</p>}
          </div>

          {status === "user" && <label className="mt-5 flex cursor-pointer items-center gap-3 text-[15px] text-slate-300"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-5 w-5 accent-amber-400" />Save new travellers to my account for next time</label>}
        </div>
        <div className="h-fit space-y-4 lg:sticky lg:top-[96px]">
          <div className="max-lg:hidden"><PassPreview s={s} pax={pax} /></div>
          <FareSummary s={{ ...s, seatSelectionPrice: 0, addons: [] }} cta={cta} onContinue={submit} busy={busy} error={error} />
        </div>
      </div>

      {/* Phones: total and Continue always in reach. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 py-3 shadow-[var(--pop-shadow)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-4">
          <div className="min-w-0 flex-1"><p className="num text-xl font-extrabold text-accent">{inr(grand)}</p><p className="text-[12px] text-muted">{ready} of {count} ready</p></div>
          <button onClick={submit} disabled={busy} className="pill-cta flex min-h-[48px] items-center gap-2 rounded-control px-5 text-[15px]">{busy && <Spinner />}{cta}</button>
        </div>
      </div>

      {toast && <div role="status" className="slide-up fixed bottom-24 left-1/2 z-[70] w-max max-w-[92vw] -translate-x-1/2 rounded-full border border-line bg-surface/95 px-4 py-2.5 text-[14px] font-semibold text-ink shadow-[var(--pop-shadow)] backdrop-blur-xl lg:bottom-6">{toast}</div>}
    </CheckoutShell>
  )
}
