"use client"

import { useState } from "react"
import Link from "next/link"
import { ScanLine } from "lucide-react"
import { AdminPage, Meter, Panel, Refresh, Status, statusLabel, Table, when, Problem } from "@/components/admin/ui"
import { Empty, Notice } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { cityName } from "@/lib/airports"
import { dateIST, formatDate, formatTime } from "@/lib/flight-utils"

type F = { id: string; gate: string | null; status: string; flightNumber: string; airline: string; origin: string; destination: string; departureTime: string; travellers: number; checkedIn: number; boarded: number }
type E = { id: number; passengerName: string | null; pnr: string | null; gate: string | null; result: string; code: string; at: string; origin: string | null; destination: string | null; [k: string]: unknown }
const CODE: Record<string, string> = { CLEARED: "Cleared", FACE_MISMATCH: "Face didn't match", INVALID_PASS: "Invalid pass", REPLACED: "Old pass", ALREADY_USED: "Already boarded", EXPIRED: "Pass expired", CHECKIN_CANCELLED: "Check-in cancelled", BOOKING_NOT_CONFIRMED: "Booking not active", FLIGHT_CANCELLED: "Flight cancelled", GATE_CLOSED: "Flight departed", NOT_CHECKED_IN: "Not checked in" }
const NEXT: Record<string, [string, string]> = { SCHEDULED: ["CHECK_IN_OPEN", "Open check-in"], CHECK_IN_OPEN: ["BOARDING", "Start boarding"], DELAYED: ["BOARDING", "Start boarding"], BOARDING: ["DEPARTED", "Mark departed"], DEPARTED: ["LANDED", "Mark landed"] }

export default function Gates() {
  const [date, setDate] = useState(dateIST())
  const { data, error, reload } = useAdminData<{ flights: F[]; events: E[]; dates: string[] }>(`/api/admin/gates?date=${date}`, 10_000)
  const [msg, setMsg] = useState<string | null>(null)
  const set = async (f: F, body: object) => { setMsg(null); try { await adminFetch("/api/admin/instances", { method: "PATCH", body: { id: f.id, ...body } }) } catch (e) { setMsg((e as Error).message) } finally { reload() } }
  return (
    <AdminPage title="Gates" sub="Boarding progress and every scan, updated every 10 seconds." action={<><Refresh onClick={reload} /><Link href="/gate-scanner" target="_blank" className="btn btn-primary btn-sm"><ScanLine /> Open scanner</Link></>}>
      {msg && <div className="mb-5"><Notice>{msg}</Notice></div>}{error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      <div className="mb-5 flex flex-wrap items-center gap-2"><input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input input-sm !w-auto" />{data?.dates.map((d) => <button key={d} onClick={() => setDate(d)} aria-pressed={d === date} className={`btn btn-sm ${d === date ? "btn-primary" : "btn-quiet"}`}>{d === dateIST() ? "Today" : formatDate(d, { day: "numeric", month: "short" })}</button>)}</div>
      {!data && !error ? <div className="skeleton h-52 !rounded-2xl" /> : !data?.flights.length ? <Panel><Empty title={`No booked flights on ${formatDate(date)}`}>{data?.dates.length ? "The buttons above show days that have travellers." : "Flights show up here once someone books."}</Empty></Panel> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.flights.map((f) => {
          const next = NEXT[f.status]
          return (
            <Panel key={f.id}>
              <div className="flex items-start justify-between gap-3"><div><p className="font-board text-xl font-bold text-white">{f.origin} → {f.destination}</p><p className="mt-0.5 text-sm text-muted">{cityName(f.origin)} to {cityName(f.destination)}</p></div><Status s={f.status} /></div>
              <dl className="mt-4 flex gap-8 text-sm"><div><dt className="text-muted">Departs</dt><dd className="num font-bold text-ink">{formatTime(f.departureTime)}</dd></div><div><dt className="text-muted">Flight</dt><dd className="font-board font-bold text-ink">{f.flightNumber}</dd></div><div><dt className="text-muted">Gate</dt><dd className="font-board font-bold text-accent">{f.gate ?? "—"}</dd></div></dl>
              <div className="mt-5 flex items-end justify-between text-sm"><span className="num text-muted"><span className="text-3xl font-extrabold text-white">{f.boarded}</span> of {f.travellers} boarded</span><span className="num text-muted">{f.checkedIn} checked in</span></div>
              <div className="mt-2"><Meter value={f.boarded} max={f.travellers} tone="bg-clear" /></div>
              <div className="mt-5 flex gap-2">{next && <button onClick={() => set(f, { status: next[0] })} className="btn btn-quiet btn-sm flex-1">{next[1]}</button>}{["SCHEDULED", "CHECK_IN_OPEN", "BOARDING"].includes(f.status) && <button onClick={() => set(f, { status: "DELAYED" })} className="btn btn-ghost btn-sm">{statusLabel("DELAYED")}</button>}</div>
            </Panel>
          )
        })}</div>
      )}
      <Panel title="Latest scans" className="mt-5" pad={false}>
        <Table rows={data?.events} rowKey={(e) => String(e.id)} empty="No scans yet" emptyHint="Every pass checked at a gate is listed here." columns={[
          { head: "Time", cell: (e) => <span className="num whitespace-nowrap">{when(e.at)}</span> }, { head: "Traveller", cell: (e) => <span className="font-semibold text-ink">{e.passengerName ?? "Unknown"}</span> }, { head: "PNR", cell: (e) => <span className="font-board">{e.pnr ?? "—"}</span> },
          { head: "Flight", cell: (e) => <span className="font-board">{e.origin ? `${e.origin} → ${e.destination}` : "—"}</span> }, { head: "Gate", cell: (e) => <span className="font-board">{e.gate ?? "—"}</span> }, { head: "Result", cell: (e) => <span className="flex items-center gap-2.5"><Status s={e.result} />{e.result === "DENIED" && <span className="text-[13px] text-muted">{CODE[e.code] ?? e.code}</span>}</span> },
        ]} />
      </Panel>
    </AdminPage>
  )
}
