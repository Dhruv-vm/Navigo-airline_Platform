"use client"

import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, ScanFace, ShieldCheck, Trash2 } from "lucide-react"
import Shell, { PageHeader } from "@/components/shell"
import dynamic from "next/dynamic"
import type { IssuedPass } from "@/components/face-pass"
// Loaded after the page shows, so switching tabs doesn't wait for code that only a tap opens.
const FaceScan = dynamic(() => import("@/components/face-scan"), { ssr: false, loading: () => <Loading label="Starting the camera" /> })
const FacePass = dynamic(() => import("@/components/face-pass"), { ssr: false })
import { AirlineLogo, Loading, Modal, Notice, Spinner } from "@/components/ui/kit"
import { authHeaders, useSession } from "@/lib/session"
import { cityName } from "@/lib/airports"
import { dateIST, formatDate, formatTime } from "@/lib/flight-utils"

type Leg = { legLabel: string | null; flightInstanceId: string; airline: string; flightNumber: string; origin: string; destination: string; travelDate: string; departureTime: string; gate: string }
type Booking = {
  id: string; pnr: string; legs: Leg[]
  passengers: { id: string; name: string; isPrimary: boolean }[]
  seats: { flightInstanceId: string; passengerId: string; seatNumber: string }[]
  checkIns: { passengerId: string; flightInstanceId: string; status: string }[]
}
type Trip = { id: string; pnr?: string; status: string; legs: Leg[]; passengers: { name: string }[] }
type Choice = { leg: Leg; passenger: Booking["passengers"][number] }

const post = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.")
  return data
}

const STEPS = ["Find booking", "Choose traveller", "Scan face", "Get pass"]
function Progress({ step }: { step: number }) {
  return (
    <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Check-in progress">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === step ? "step" : undefined}>
          <span className={`block h-1.5 rounded-full transition-colors ${i < step ? "bg-clear" : i === step ? "bg-amber-glow" : "bg-white/10"}`} />
          <span className={`mt-2 block text-xs font-semibold sm:text-[13px] ${i === step ? "text-white" : "text-slate-500"}`}>{s}</span>
        </li>
      ))}
    </ol>
  )
}

function CheckIn() {
  const params = useSearchParams()
  const { status, user } = useSession()
  const [pnr, setPnr] = useState(params.get("pnr")?.toUpperCase() ?? "")
  const [lastName, setLastName] = useState("")
  const [trips, setTrips] = useState<Trip[]>([])
  const [booking, setBooking] = useState<Booking | null>(null)
  const [owner, setOwner] = useState(false)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [consent, setConsent] = useState(false)
  const [remember, setRemember] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [pass, setPass] = useState<IssuedPass | null>(null)
  const [hasProfile, setHasProfile] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const auto = useRef(false)

  const find = useCallback(async (code: string, name: string) => {
    setBusy(true); setError(null); setNote(null)
    try {
      const d = await post("/api/checkin/verify-pnr", { pnr: code, lastName: name })
      setBooking(d.booking); setOwner(d.isOwner); setPnr(code)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [])

  useEffect(() => {
    if (status !== "user") return
    fetch("/api/bookings", { headers: authHeaders() }).then((r) => (r.ok ? r.json() : [])).then((list: Trip[]) =>
      setTrips(list.filter((t) => t.status === "confirmed" && t.legs.some((l) => l.travelDate >= dateIST())))).catch(() => {})
    fetch("/api/biometrics/profile", { headers: authHeaders() }).then((r) => (r.ok ? r.json() : null)).then((d) => setHasProfile(!!d?.hasProfile)).catch(() => {})
    const linked = params.get("pnr")
    if (linked && !auto.current) { auto.current = true; void Promise.resolve().then(() => find(linked.toUpperCase(), "")) }
  }, [status, params, find])

  const issue = async (face: { descriptor: number[] } | { useSavedProfile: true }) => {
    if (!choice || !booking) return
    setBusy(true); setError(null)
    try {
      const d = await post("/api/checkin/smart", {
        bookingId: booking.id, passengerId: choice.passenger.id, flightInstanceId: choice.leg.flightInstanceId, consent: true, pnr, lastName,
        saveProfile: owner && choice.passenger.isPrimary && remember, ...face,
      })
      if ("descriptor" in face && owner && choice.passenger.isPrimary && remember) setHasProfile(true)
      setPass(d)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false); setScanning(false) }
  }
  const removeProfile = async () => {
    setBusy(true)
    try {
      const res = await fetch("/api/biometrics/profile", { method: "DELETE", headers: authHeaders() })
      if (!res.ok) throw new Error()
      setHasProfile(false); setNote("Your saved face and any unused face passes were deleted.")
      if (booking) setBooking({ ...booking, checkIns: booking.checkIns.filter((c) => c.status === "boarded") })
    } catch { setError("Your face profile couldn't be deleted. Please try again.") } finally { setBusy(false); setConfirmDelete(false) }
  }
  const again = () => { setPass(null); setChoice(null); setConsent(false); setError(null); void find(pnr, lastName) }
  const step = pass ? 3 : choice ? 2 : booking ? 1 : 0
  const canUseSaved = hasProfile && owner && choice?.passenger.isPrimary

  return (
    <Shell>
      <PageHeader title="Check in with your face">Do this once at home. At the airport, the gate recognises you.</PageHeader>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
      <Progress step={step} />
      {error && <div className="mb-5"><Notice>{error}</Notice></div>}
      {note && <div className="mb-5"><Notice tone="clear">{note}</Notice></div>}

      {step === 0 && (
        <div className="space-y-6">
          <form onSubmit={(e) => { e.preventDefault(); void find(pnr.trim().toUpperCase(), lastName.trim()) }} className="panel grid gap-4 p-5 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end sm:p-6">
            <div><label className="label" htmlFor="pnr">PNR</label><input id="pnr" required minLength={6} maxLength={6} autoComplete="off" value={pnr} onChange={(e) => setPnr(e.target.value.toUpperCase())} className="input font-board text-lg font-bold tracking-widest" placeholder="6 characters" /></div>
            <div><label className="label" htmlFor="ln">Last name</label><input id="ln" required autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} className="input" placeholder="As on the booking" /></div>
            <button disabled={busy} className="btn btn-primary">{busy ? <Spinner /> : null} Find booking</button>
          </form>
          {trips.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold text-white">Your upcoming trips</h2>
              <ul className="space-y-3">
                {[...trips].sort((a, b) => (a.legs[0].travelDate ?? "").localeCompare(b.legs[0].travelDate ?? "")).slice(0, showAll ? undefined : 4).map((t) => (
                  <li key={t.id}>
                    <button disabled={busy} onClick={() => find(t.pnr!, "")} className="panel card-interactive flex w-full items-center gap-4 p-4 text-left sm:p-5">
                      <AirlineLogo airline={t.legs[0].airline} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-bold text-white">{cityName(t.legs[0].origin)} to {cityName(t.legs[0].destination)}</span><span className="block text-sm text-muted">{formatDate(t.legs[0].travelDate)}, {t.passengers.length} {t.passengers.length === 1 ? "traveller" : "travellers"}</span></span>
                      <span className="font-board text-[15px] font-bold text-sky-signal">{t.pnr}</span>
                      <ArrowRight className="h-5 w-5 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
              {trips.length > 4 && <button onClick={() => setShowAll(!showAll)} className="btn btn-ghost btn-sm mt-3">{showAll ? "Show fewer" : `Show all ${trips.length} trips`}</button>}
            </section>
          )}
          {status === "guest" && <p className="text-sm text-muted">Booked with an account? <Link href="/login?next=/check-in" className="font-bold text-accent hover:underline">Log in</Link> to see your trips here.</p>}
          {hasProfile && (
            <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
              <p className="flex items-center gap-3 text-sm text-slate-300"><ScanFace className="h-5 w-5 text-clear" /> Your face is saved to {user?.name.split(" ")[0]}&apos;s account for faster check-in.</p>
              <button onClick={() => setConfirmDelete(true)} className="btn btn-danger btn-sm"><Trash2 /> Delete it</button>
            </div>
          )}
        </div>
      )}

      {step === 1 && booking && (
        <div className="space-y-6">
          {booking.legs.map((leg) => {
            const past = leg.travelDate < dateIST()
            return (
              <section key={leg.flightInstanceId} className="panel overflow-hidden">
                <header className="flex flex-wrap items-center gap-4 border-b border-line p-5">
                  <AirlineLogo airline={leg.airline} />
                  <div className="min-w-0 flex-1"><h2 className="text-lg font-bold text-white">{cityName(leg.origin)} to {cityName(leg.destination)}</h2><p className="text-sm text-muted">{formatDate(leg.travelDate, { weekday: "short", day: "numeric", month: "short" })} at {formatTime(leg.departureTime)}</p></div>
                  <span className="font-board text-sm font-bold text-sky-signal">{leg.flightNumber}</span>
                </header>
                <ul className="divide-y divide-line">
                  {booking.passengers.map((p) => {
                    const c = booking.checkIns.find((x) => x.passengerId === p.id && x.flightInstanceId === leg.flightInstanceId && x.status !== "cancelled")
                    const seat = booking.seats.find((s) => s.passengerId === p.id && s.flightInstanceId === leg.flightInstanceId)?.seatNumber
                    return (
                      <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
                        <div className="min-w-0 flex-1"><p className="truncate font-bold text-ink">{p.name}</p><p className="text-sm text-muted">Seat <span className="font-board font-semibold text-slate-300">{seat ?? "assigned at gate"}</span></p></div>
                        {c?.status === "boarded" ? <span className="chip chip-clear"><CheckCircle2 className="h-3.5 w-3.5" /> Boarded</span> : past ? <span className="chip">Departed</span> : (
                          <button onClick={() => { setChoice({ leg, passenger: p }); setError(null) }} className={`btn btn-sm ${c ? "btn-quiet" : "btn-primary"}`}>{c ? "Get a new pass" : "Check in"}</button>
                        )}
                        {c?.status === "registered" && <span className="chip chip-clear order-first sm:order-none"><CheckCircle2 className="h-3.5 w-3.5" /> Checked in</span>}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
          <button onClick={() => setBooking(null)} className="btn btn-ghost"><ArrowLeft /> Use a different booking</button>
        </div>
      )}

      {step === 2 && choice && (
        <div className="panel p-5 sm:p-8">
          <h2 className="text-xl font-bold text-white">{choice.passenger.name}</h2>
          <p className="mt-1 text-sm text-muted">{cityName(choice.leg.origin)} to {cityName(choice.leg.destination)}, {formatDate(choice.leg.travelDate)}</p>
          {scanning ? (
            <div className="mt-6">
              {busy ? <Loading label="Creating your pass" /> : <FaceScan autoStart onComplete={(descriptor) => issue({ descriptor })} />}
              {!busy && <button onClick={() => setScanning(false)} className="btn btn-ghost mx-auto mt-3 flex">Cancel</button>}
            </div>
          ) : (
            <>
              <div className="mt-6 flex gap-4 rounded-2xl bg-canvas/60 p-5">
                <ShieldCheck className="h-6 w-6 shrink-0 text-clear" />
                <ul className="space-y-2 text-sm leading-relaxed text-slate-300">
                  <li>The scan runs on this device. Photos and video are never uploaded or saved.</li>
                  <li>We store an encrypted pattern of 128 numbers that can only be compared with another scan.</li>
                  <li>It&apos;s erased 12 hours after your flight leaves, so nobody else can board with it. You can delete it sooner from this page.</li>
                </ul>
              </div>
              <label className="mt-5 flex cursor-pointer items-start gap-3 text-[15px] text-ink"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400" />{choice.passenger.isPrimary && owner ? "I agree to Navigo using my face for this flight." : `${choice.passenger.name} is here and agrees to Navigo using their face for this flight.`}</label>
              {owner && choice.passenger.isPrimary && !hasProfile && <label className="mt-3 flex cursor-pointer items-start gap-3 text-[15px] text-slate-300"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400" />Save it to my account so I can skip the scan next time.</label>}
              <div className="mt-7 flex flex-wrap gap-3">
                {canUseSaved && <button disabled={!consent || busy} onClick={() => issue({ useSavedProfile: true })} className="btn btn-primary">{busy ? <Spinner /> : <ScanFace />} Use my saved face</button>}
                <button disabled={!consent || busy} onClick={() => { setError(null); setScanning(true) }} className={`btn ${canUseSaved ? "btn-quiet" : "btn-primary"}`}><ScanFace /> {canUseSaved ? "Scan again" : "Start face scan"}</button>
                <button onClick={() => { setChoice(null); setConsent(false) }} className="btn btn-ghost"><ArrowLeft /> Back</button>
              </div>
            </>
          )}
        </div>
      )}

      {step === 3 && pass && (
        <div>
          <div className="mb-6 text-center"><h2 className="text-2xl font-extrabold text-white">You&apos;re checked in</h2><p className="mt-1.5 text-[15px] text-muted">Save this pass. Checking in again replaces it.</p></div>
          <FacePass pass={pass} />
          <div className="mt-4 flex flex-wrap justify-center gap-3"><button onClick={again} className="btn btn-ghost">Check in someone else</button><Link href={`/gate-scanner?token=${encodeURIComponent(pass.qrToken)}`} className="btn btn-ghost">Try it at the demo gate <ArrowRight /></Link></div>
        </div>
      )}

      </div>
      <aside className="h-fit lg:sticky lg:top-[96px]"><HowItWorks /></aside>
      </div>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your saved face?" footer={<><button onClick={() => setConfirmDelete(false)} className="btn btn-quiet">Keep it</button><button disabled={busy} onClick={removeProfile} className="btn btn-danger">{busy ? <Spinner /> : <Trash2 />} Delete permanently</button></>}>
        <p className="text-[15px] leading-relaxed text-slate-300">This erases your face pattern now. Face passes you haven&apos;t used yet will stop working, so you&apos;ll need to check in again for those flights.</p>
      </Modal>
    </Shell>
  )
}

/** Three steps, with a live face-scan so first-timers see what will happen. */
function HowItWorks() {
  const steps: [string, string][] = [["Find your booking", "PNR and last name, or pick one of your trips."], ["Scan your face", "A few seconds with your camera. Only an encrypted face pattern is kept, never a photo."], ["Walk through the gate", "The gate recognises you. No paper, no phone."]]
  return (
    <section className="scheme-dark pop relative overflow-hidden rounded-panel bg-[#0b1730] p-6 text-white sm:p-7">
      <div aria-hidden className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" />
      <h2 className="relative mb-4 text-lg font-extrabold">How face check-in works</h2>
      <div className="relative grid items-center gap-6 sm:grid-cols-[180px_1fr] lg:grid-cols-1">
        <div className="relative mx-auto h-[170px] w-[170px]" aria-hidden>
          <svg viewBox="0 0 170 170" className="h-full w-full">
            <circle cx="85" cy="85" r="78" fill="none" stroke="rgb(56 189 248 / 0.25)" strokeWidth="2" strokeDasharray="4 8" style={{ animation: "spin 18s linear infinite", transformOrigin: "85px 85px" }} />
            {[[22, 22, 1, 1], [148, 22, -1, 1], [22, 148, 1, -1], [148, 148, -1, -1]].map(([x, y, dx, dy], i) => <path key={i} d={`M${x} ${y + dy * 18} V${y} H${x + dx * 18}`} fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />)}
            <circle cx="85" cy="74" r="24" fill="none" stroke="#e2e8f0" strokeWidth="3" />
            <path d="M47 132c6-20 22-30 38-30s32 10 38 30" fill="none" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
            <circle cx="77" cy="72" r="2.5" fill="#e2e8f0" /><circle cx="93" cy="72" r="2.5" fill="#e2e8f0" /><path d="M78 83q7 5 14 0" fill="none" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="28" y="40" width="114" height="3" rx="1.5" fill="#fbbf24" style={{ animation: "scan-y 2.6s ease-in-out infinite alternate" }} />
          </svg>
        </div>
        <ol className="space-y-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-glow text-[13px] font-extrabold text-on-fill">{i + 1}</span>
              <span><span className="block font-bold">{t}</span><span className="text-[14px] text-slate-300">{d}</span></span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function CheckInPage() {
  return <Suspense fallback={<Loading label="Opening check-in" />}><CheckIn /></Suspense>
}
