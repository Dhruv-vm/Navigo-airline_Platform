"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CreditCard, Download, Plane, ScanFace, ShieldCheck, Smartphone, Sparkles } from "lucide-react"
import SuccessBurst from "@/components/success-burst"
import CheckoutShell, { CheckoutGate, FareSummary } from "@/components/checkout-shell"
import Shell from "@/components/shell"
import { BoardingPassCard } from "./BoardingPassCard"
import { PaymentCard } from "./PaymentCard"
import { detectCardBrand, formatCardNumber, sanitizeCardNumberInput, sanitizeCvvInput, sanitizeExpiryInput, validateCardForm } from "./cardUtils"
import { exportPassesToPdf } from "./pdfExport"
import { airlineLogoSrc, Notice, Spinner } from "@/components/ui/kit"
import { api, clearSelection, totals, useSelection, type Selection } from "@/lib/checkout"
import { formatDate, formatTime, inr } from "@/lib/flight-utils"
import { pointsToDiscount, POINTS_PER_RUPEE, setNavPointsFromServer, useNavPoints } from "@/lib/navpoints"

type Method = "upi" | "card"
type Done = { pnr: string; paid: number; earned: number; trip: Selection; seats: Record<string, string>; gates: Record<string, string> }

function Confirmed({ d }: { d: Done }) {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const flights = [d.trip.departFlight, d.trip.returnFlight].filter((f) => !!f)
  const passes = flights.flatMap((f, i) => (d.trip.savedPassengers ?? []).map((p) => ({
    pnr: d.pnr, passengerName: [p.title, p.first_name, p.last_name].filter(Boolean).join(" "), airline: f.airline, logoSrc: airlineLogoSrc(f.airline), origin: f.origin, destination: f.destination,
    dateLabel: formatDate(f.travel_date, { day: "numeric", month: "short" }), timeLabel: formatTime(f.departure_time), gate: d.gates[f.flight_instance_id] ?? f.gate ?? "TBA", flightNumber: f.flight_number ?? "",
    seat: d.seats[`${f.flight_instance_id}:${p.id}`], legLabel: flights.length > 1 ? (i ? "Return" : "Departure") : undefined,
  })))
  const pdf = async () => { setBusy(true); setFailed(false); try { await exportPassesToPdf(refs.current.filter((x): x is HTMLDivElement => !!x), `navigo-boarding-pass-${d.pnr}.pdf`) } catch { setFailed(true) } finally { setBusy(false) } }
  const first = flights[0]
  const steps: [React.ReactNode, string, string, React.ReactNode][] = [
    [<ScanFace key="f" />, "Check in with your face", "Save your face once, then walk through the gate without papers.", <Link key="a" href={`/check-in?pnr=${d.pnr}`} className="btn btn-quiet btn-sm"><ScanFace /> Check in</Link>],
    [<Download key="d" />, "Keep your boarding pass", passes.length > 1 ? `${passes.length} passes, one per traveller and flight.` : "Save it as a PDF or find it in Trips.", <button key="b" onClick={pdf} disabled={busy} className="btn btn-quiet btn-sm">{busy ? <Spinner /> : <Download />} Download PDF</button>],
    [<Plane key="p" />, "Be at the gate on time", "Gates close 40 minutes before departure. We'll show your gate in Trips.", <Link key="c" href="/my-trips" className="btn btn-quiet btn-sm">Open Trips</Link>],
  ]
  return (
    <Shell>
      <div className="mb-8 flex flex-wrap items-center gap-x-8 gap-y-5">
        <SuccessBurst />
        <div className="min-w-0 flex-1">
          <h1 className="rise text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">You&apos;re booked</h1>
          <p className="mt-2 text-[15px] text-muted">{first && <>{first.origin} to {first.destination}{flights.length > 1 ? " and back" : ""}, </>}{inr(d.paid)} paid in test mode. You earned <strong className="text-accent">{d.earned} NavPoints</strong>.</p>
        </div>
        <div className="text-right max-sm:text-left">
          <p className="text-sm text-muted">Your PNR</p>
          <p className="font-board text-5xl font-extrabold tracking-[0.12em] text-accent [perspective:600px]" aria-label={d.pnr}>{d.pnr.split("").map((ch, i) => <span key={i} aria-hidden className="inline-block" style={{ animation: `flip-in 450ms var(--ease-out) ${700 + i * 70}ms both` }}>{ch}</span>)}</p>
        </div>
      </div>
      {failed && <div className="mb-5"><Notice>The PDF couldn&apos;t be created. Your passes are also in Trips.</Notice></div>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">{passes.map((p, i) => <div key={i} className="rise pb-2 max-md:overflow-x-auto" style={{ animationDelay: `${1100 + i * 120}ms` }}><div className="max-md:min-w-[680px]"><BoardingPassCard {...p} index={i} ref={(el) => { refs.current[i] = el }} /></div></div>)}</div>
        <aside className="h-fit space-y-5 lg:sticky lg:top-[96px]">
          <section className="panel p-5">
            <h2 className="text-lg font-extrabold text-ink">What happens next</h2>
            <ol className="mt-4 space-y-4">
              {steps.map(([icon, t, sub, action], i) => (
                <li key={t} className="flex gap-3">
                  <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-signal/12 text-sky-signal [&_svg]:h-5 [&_svg]:w-5">{icon}<span className="num absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-amber-glow text-[10px] font-extrabold text-on-fill">{i + 1}</span></span>
                  <div className="min-w-0 flex-1"><p className="font-bold text-ink">{t}</p><p className="text-[13px] text-muted">{sub}</p><div className="mt-2">{action}</div></div>
                </li>
              ))}
            </ol>
          </section>
          <section className="panel p-5">
            <dl className="space-y-2 text-[14px]">
              <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd className="num font-bold text-ink">{inr(d.paid)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Travellers</dt><dd className="font-bold text-ink">{d.trip.savedPassengers?.length ?? d.trip.passengers}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">NavPoints earned</dt><dd className="num font-bold text-accent">+{d.earned}</dd></div>
            </dl>
            {d.trip.bookingId && <a href={`/api/bookings/${d.trip.bookingId}/receipt`} target="_blank" rel="noopener" className="btn btn-quiet mt-4 w-full justify-center">Download receipt</a>}
            <Link href="/" className="pill-cta mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px]"><Plane className="h-4 w-4" /> Book another flight</Link>
          </section>
        </aside>
      </div>
    </Shell>
  )
}

function PayField({ id, label, error, className = "", children }: { id: string; label: string; error?: string; className?: string; children: React.ReactNode }) {
  return <div className={className}><label htmlFor={id} className="label">{label}</label>{children}{error && <p className="mt-1.5 text-[13px] font-semibold text-alert">{error}</p>}</div>
}


export default function PaymentPage() {
  const router = useRouter()
  const [s] = useSelection()
  const [method, setMethod] = useState<Method>("card")
  const [card, setCard] = useState({ name: "", num: "", expiry: "", cvv: "" })
  const [upi, setUpi] = useState("")
  const [focus, setFocus] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const brand = detectCardBrand(card.num)
  const points = useNavPoints()
  const [usePoints, setUsePoints] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  if (done) return <Confirmed d={done} />
  if (!s || !s.bookingId) return <CheckoutGate state={s === undefined ? undefined : null} />

  const t = totals(s)
  const spend = usePoints ? Math.min(points, Math.max(0, (t.grand - 50) * POINTS_PER_RUPEE)) : 0
  const discount = pointsToDiscount(spend)
  const due = t.grand - discount

  const cardErrors = validateCardForm({ name: card.name, numberDigits: card.num, brand, expiry: card.expiry, cvv: card.cvv })
  const upiError = /^[\w.-]{2,}@[a-z]{2,}$/i.test(upi.trim()) ? undefined : "Enter a UPI ID like name@bank"
  const pay = async () => {
    setTried(true)
    if (method === "card" ? Object.keys(cardErrors).length : upiError) { setError(method === "card" ? "Check the card details." : "Check the UPI ID."); return }
    setBusy(true); setError(null)
    try {
      const d = await api(`/api/bookings/${s.bookingId}/confirm`, "POST", { amountPaid: due, paymentMethod: method, redeemedPoints: spend, addons: s.addons })
      const ids = [s.departFlight.flight_instance_id, s.returnFlight?.flight_instance_id].filter(Boolean).join(",")
      const [seats, gates] = await Promise.all([api(`/api/bookings/${s.bookingId}/seats`, "GET").catch(() => ({ seats: [] })), api(`/api/flights/gate?ids=${ids}`, "GET").catch(() => ({ gates: {} }))])
      // The server decided how many points were spent and earned; show its numbers.
      setNavPointsFromServer(Number(d.pointsBalance) || 0)
      clearSelection()
      setDone({ pnr: d.pnr, paid: Number(d.amountPaid) || due, earned: Number(d.pointsEarned) || 0, trip: s, gates: gates.gates, seats: Object.fromEntries(seats.seats.map((x: { flightInstanceId: string; passengerId: string; seatNumber: string }) => [`${x.flightInstanceId}:${x.passengerId}`, x.seatNumber])) })
      window.scrollTo(0, 0)
    } catch (e) {
      if ((e as { status?: number }).status === 401) return router.push("/login?next=/checkout/payment")
      setError((e as Error).message); setBusy(false)
    }
  }
  const options: { id: Method; icon: React.ReactNode; title: string; body: string }[] = [
    { id: "card", icon: <CreditCard />, title: "Card", body: "" },
    { id: "upi", icon: <Smartphone />, title: "UPI", body: "" },
  ]
  return (
    <CheckoutShell step={4} back={{ href: "/checkout/addons", label: "Back to extras" }} hold={s.holdExpiresAt}>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Pay and get your tickets</h1>
          <p className="mt-2 text-[15px] text-muted">Test mode: no real money moves. Your card details stay in this browser.</p>

          <div role="tablist" aria-label="Payment method" className="mt-6 inline-flex gap-1 rounded-full border border-line bg-surface/80 p-1 shadow-[var(--panel-shadow)] backdrop-blur-xl">
            {options.map((o) => (
              <button key={o.id} role="tab" aria-selected={method === o.id} onClick={() => { setMethod(o.id); setError(null) }} className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px] font-bold transition-all [&_svg]:h-[18px] [&_svg]:w-[18px] ${method === o.id ? "bg-ink text-surface shadow" : "text-muted hover:text-ink"}`}>{o.icon}{o.title}</button>
            ))}
          </div>

          {method === "card" ? (
            <section className="panel slide-up mt-4 grid items-center gap-7 p-5 sm:p-7 xl:grid-cols-[minmax(0,380px)_1fr]">
              <PaymentCard name={card.name} numberDigits={card.num} expiry={card.expiry} cvv={card.cvv} brand={brand} flipped={focus === "cvv"} />
              <div className="grid gap-4 sm:grid-cols-2">
                <PayField id="cc-name" label="Name on card" error={tried ? cardErrors.name : undefined} className="sm:col-span-2">
                  <input id="cc-name" className="input uppercase" autoComplete="cc-name" placeholder="As printed on the card" value={card.name} onFocus={() => setFocus("name")} onBlur={() => setFocus(null)} onChange={(e) => setCard({ ...card, name: e.target.value })} />
                </PayField>
                <PayField id="cc-num" label="Card number" error={tried ? cardErrors.number : undefined} className="sm:col-span-2">
                  <input id="cc-num" className="input font-board tracking-[0.08em]" inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" value={formatCardNumber(card.num, brand)} onFocus={() => setFocus("num")} onBlur={() => setFocus(null)} onChange={(e) => setCard({ ...card, num: sanitizeCardNumberInput(e.target.value) })} />
                </PayField>
                <PayField id="cc-exp" label="Expiry" error={tried ? cardErrors.expiry : undefined}>
                  <input id="cc-exp" className="input font-board" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" value={card.expiry} onFocus={() => setFocus("expiry")} onBlur={() => setFocus(null)} onChange={(e) => setCard({ ...card, expiry: sanitizeExpiryInput(e.target.value) })} />
                </PayField>
                <PayField id="cc-cvv" label="CVV" error={tried ? cardErrors.cvv : undefined}>
                  <input id="cc-cvv" className="input font-board tracking-[0.3em]" inputMode="numeric" type="password" autoComplete="cc-csc" placeholder={brand === "amex" ? "••••" : "•••"} value={card.cvv} onFocus={() => setFocus("cvv")} onBlur={() => setFocus(null)} onChange={(e) => setCard({ ...card, cvv: sanitizeCvvInput(e.target.value, brand) })} />
                </PayField>
                <p className="text-[12px] leading-relaxed text-muted sm:col-span-2">Test cards: <span className="font-board text-ink">4111 1111 1111 1111</span> (Visa) with any future expiry and any CVV. Visa, Mastercard, RuPay and Amex are recognised from the first digits.</p>
              </div>
            </section>
          ) : (
            <section className="panel slide-up mt-4 p-5 sm:p-7">
              <PayField id="upi" label="UPI ID" error={tried ? upiError : undefined}>
                <input id="upi" className="input" autoComplete="off" placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value)} />
              </PayField>
              <p className="mt-3 text-[12px] text-muted">Test mode: use <button type="button" onClick={() => setUpi("success@navigo")} className="font-board font-bold text-sky-signal hover:underline">success@navigo</button>. You&apos;d normally approve the request in your UPI app.</p>
            </section>
          )}

          {points >= POINTS_PER_RUPEE && (
            <label className={`panel mt-8 flex cursor-pointer items-center gap-4 p-5 ${usePoints ? "!border-clear/60" : ""}`}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${usePoints ? "bg-clear text-on-fill" : "bg-amber-glow/15 text-accent"}`}><Sparkles className="h-6 w-6" /></span><span className="flex-1"><span className="block font-bold text-white">Use {points.toLocaleString("en-IN")} NavPoints</span><span className="text-sm text-muted">Takes {inr(pointsToDiscount(Math.min(points, Math.max(0, (t.grand - 50) * POINTS_PER_RUPEE))))} off this booking</span></span>
              <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} />
            </label>
          )}
          <p className="mt-8 flex items-center gap-2 text-[13px] text-muted"><ShieldCheck className="h-4 w-4 text-clear" /> Your seats stay held while you pay. Tickets and boarding passes arrive the moment payment goes through.</p>
        </div>
        <FareSummary s={s} discount={discount} cta={`Pay ${inr(due)}`} onContinue={pay} busy={busy} error={error} />
      </div>
    </CheckoutShell>
  )
}
