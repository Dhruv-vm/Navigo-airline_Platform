"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Lock, LockOpen } from "lucide-react"
import { AdminPage, Panel, Problem } from "@/components/admin/ui"
import { Empty, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { CABIN_LABEL, CABIN_ORDER, type CabinClass } from "@/lib/cabins"
import { dateIST, formatDate, formatTime } from "@/lib/flight-utils"
import type { Instance } from "../flights/instances/page"

type Seat = { seatNumber: string; row: number; col: string; cabinClass: CabinClass; isAisle: boolean; state: "free" | "sold" | "held" | "blocked"; passenger: string | null; pnr: string | null; blockedBy: string | null; reason: string | null }
type MapData = { flight: { id: string; flightNumber: string; airline: string; aircraft: string; route: string; travelDate: string; departureTime: string }; seats: Seat[] }
const LOOK: Record<Seat["state"], string> = { free: "border-slate-600 bg-raised text-slate-300 hover:border-sky-signal", sold: "border-clear/50 bg-clear/20 text-emerald-200", held: "border-amber-glow/60 bg-amber-glow/15 text-amber-200", blocked: "border-alert/60 bg-alert/20 text-rose-200 hover:border-alert" }
const NAME: Record<Seat["state"], string> = { free: "Free", sold: "Sold", held: "On hold", blocked: "Blocked" }

function Seats() {
  const params = useSearchParams()
  const router = useRouter()
  const id = params.get("flightInstanceId")
  const [chosen, setDate] = useState<string | null>(null)
  const { data, error, reload, loading } = useAdminData<MapData>(id ? `/api/admin/seats?flightInstanceId=${encodeURIComponent(id)}` : null)
  const date = chosen ?? data?.flight.travelDate ?? dateIST(1)
  const { data: list } = useAdminData<{ instances: Instance[] }>(!id || chosen || data ? `/api/admin/instances?date=${date}` : null)
  const [pick, setPick] = useState<{ id: string | null; seats: string[] }>({ id: null, seats: [] })
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const picked = pick.id === id ? pick.seats : []
  const byNumber = useMemo(() => new Map(data?.seats.map((s) => [s.seatNumber, s])), [data])
  const mode = picked.length ? byNumber.get(picked[0])?.state : null
  const last = picked.length === 1 ? byNumber.get(picked[0]) : null

  const toggle = (s: Seat) => setPick(picked.includes(s.seatNumber) ? { id, seats: picked.filter((x) => x !== s.seatNumber) } : mode === s.state && (s.state === "free" || s.state === "blocked") ? { id, seats: [...picked, s.seatNumber] } : { id, seats: [s.seatNumber] })
  const apply = async (action: "BLOCK" | "UNBLOCK") => {
    setBusy(true); setMsg(null)
    try { await adminFetch("/api/admin/seats", { method: "POST", body: { flightInstanceId: id, seats: picked, action, reason } }); setMsg({ tone: "clear", text: `${picked.join(", ")} ${action === "BLOCK" ? "can no longer be booked" : "can be booked again"}.` }); setPick({ id, seats: [] }); setReason("") }
    catch (e) { setMsg({ tone: "alert", text: (e as Error).message }) } finally { setBusy(false); reload() }
  }
  // Open the busiest flight on the chosen date, so the page never starts empty.
  const { data: booked } = useAdminData<{ instances: Instance[] }>(!id && !chosen ? "/api/admin/instances?booked=1" : null)
  useEffect(() => {
    if (id) return
    const next = !chosen ? booked?.instances[0] : list?.instances.length ? [...list.instances].sort((a, b) => Number(b.sold) - Number(a.sold))[0] : undefined
    if (next) router.replace(`/admin/seats?flightInstanceId=${encodeURIComponent(next.id)}`)
    else if (!chosen && booked && list?.instances.length) router.replace(`/admin/seats?flightInstanceId=${encodeURIComponent(list.instances[0].id)}`)
  }, [id, chosen, booked, list, router])
  const counts = data?.seats.reduce<Record<string, number>>((n, s) => ({ ...n, [s.state]: (n[s.state] ?? 0) + 1 }), {})

  return (
    <AdminPage title="Seats" sub="See who sits where, and keep seats back for crew or repairs.">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="d">Date</label><input id="d" type="date" min={dateIST()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input input-sm !w-auto" /></div>
        <div className="min-w-[260px] flex-1"><label className="label" htmlFor="f">Flight</label><select id="f" value={list?.instances.some((i) => i.id === id) ? id! : ""} onChange={(e) => router.replace(`/admin/seats?flightInstanceId=${encodeURIComponent(e.target.value)}`)} className="input input-sm"><option value="">{list ? (list.instances.length ? `Choose from ${list.instances.length} flights` : "No flights open on this date") : "Loading flights"}</option>{list?.instances.map((i) => <option key={i.id} value={i.id}>{i.origin} → {i.destination}, {formatTime(i.departureTime)}, {i.airline} {i.flightNumber} ({i.sold} sold)</option>)}</select></div>
      </div>
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      {!id ? <Panel><Empty title="Choose a flight to see its seats">Pick a date and a flight above.</Empty></Panel> : loading || !data ? !error && <div className="skeleton h-[480px] !rounded-2xl" /> : (
        <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
          <Panel title={`${data.flight.route}, ${formatDate(data.flight.travelDate)}`} action={<span className="text-sm text-muted">{data.flight.aircraft}</span>}>
            <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">{(Object.keys(NAME) as Seat["state"][]).map((s) => <span key={s} className="flex items-center gap-2"><span className={`h-4 w-4 rounded-[5px] border ${LOOK[s]}`} />{NAME[s]} <span className="num font-bold text-ink">{counts?.[s] ?? 0}</span></span>)}</div>
            <div className="space-y-8 overflow-x-auto pb-2">
              {CABIN_ORDER.slice().reverse().map((c) => {
                const seats = data.seats.filter((s) => s.cabinClass === c)
                if (!seats.length) return null
                const rows = [...new Set(seats.map((s) => s.row))]
                return (
                  <div key={c}><h3 className="mb-3 font-bold text-ink">{CABIN_LABEL[c]}</h3>
                    <div className="w-max space-y-1.5">{rows.map((r) => <div key={r} className="flex items-center gap-1.5"><span className="num w-7 pr-1 text-right text-xs text-slate-500">{r}</span>{seats.filter((s) => s.row === r).map((s) => <button key={s.seatNumber} onClick={() => toggle(s)} aria-pressed={picked.includes(s.seatNumber)} aria-label={`${s.seatNumber}, ${NAME[s.state]}${s.passenger ? `, ${s.passenger}` : ""}`} title={s.passenger ?? undefined} className={`h-8 w-8 rounded-[8px] border text-xs font-bold transition-colors ${LOOK[s.state]} ${s.isAisle ? "mr-6" : ""} ${picked.includes(s.seatNumber) ? "ring-2 ring-amber-glow ring-offset-2 ring-offset-surface" : ""}`}>{s.col}</button>)}</div>)}</div>
                  </div>
                )
              })}
            </div>
          </Panel>
          <Panel title={picked.length ? (picked.length === 1 ? `Seat ${picked[0]}` : `${picked.length} seats`) : "Selection"} className="h-fit xl:sticky xl:top-[92px]">
            {!picked.length ? <p className="text-sm leading-relaxed text-muted">Click a seat to see who&apos;s in it. Click several free seats to block them together.</p> : (
              <div className="space-y-4">
                {picked.length > 1 && <p className="font-board text-sm text-ink">{picked.join(", ")}</p>}
                {last && (last.state === "sold" || last.state === "held") && <dl className="space-y-3 text-sm"><div><dt className="text-muted">Passenger</dt><dd className="text-base font-bold text-white">{last.passenger || "Not named"}</dd></div>{last.pnr && <div><dt className="text-muted">PNR</dt><dd className="font-board font-bold text-accent">{last.pnr}</dd></div>}{last.state === "held" && <p className="text-muted">This traveller is still paying. The hold ends by itself after 15 minutes.</p>}</dl>}
                {mode === "blocked" && <>{last?.reason && <p className="text-sm text-muted">Reason: <span className="text-ink">{last.reason}</span>{last.blockedBy && `, by ${last.blockedBy}`}</p>}<button disabled={busy} onClick={() => apply("UNBLOCK")} className="btn btn-primary w-full">{busy ? <Spinner /> : <LockOpen />} Unblock</button></>}
                {mode === "free" && <><div><label className="label" htmlFor="r">Reason (optional)</label><input id="r" maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Crew rest, broken tray" className="input input-sm" /></div><button disabled={busy} onClick={() => apply("BLOCK")} className="btn btn-danger w-full">{busy ? <Spinner /> : <Lock />} Block {picked.length > 1 ? `${picked.length} seats` : "seat"}</button></>}
              </div>
            )}
          </Panel>
        </div>
      )}
    </AdminPage>
  )
}
export default function Page() { return <Suspense><Seats /></Suspense> }
