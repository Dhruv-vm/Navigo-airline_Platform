"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Armchair, CalendarPlus } from "lucide-react"
import { AdminPage, Meter, Pager, Panel, SearchInput, statusLabel, Table, usePaged } from "@/components/admin/ui"
import { Modal, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { cityName } from "@/lib/airports"
import { dateIST, formatDate, formatTime } from "@/lib/flight-utils"

export type Instance = { id: string; travelDate: string; airline: string; flightNumber: string; origin: string; destination: string; departureTime: string; aircraft: string; gate: string | null; status: string; capacity: number; available: number; sold: number; blocked: number; checkedIn: number; [k: string]: unknown }
const STATUSES = ["SCHEDULED", "CHECK_IN_OPEN", "BOARDING", "DELAYED", "DEPARTED", "LANDED", "CANCELLED"]

function Schedule() {
  const flightId = useSearchParams().get("flightId")
  const [date, setDate] = useState(flightId ? "" : dateIST())
  const [booked, setBooked] = useState(false)
  const [q, setQ] = useState("")
  const url = `/api/admin/instances?${new URLSearchParams({ ...(date ? { date } : {}), ...(flightId ? { flightId } : {}), ...(booked ? { booked: "1" } : {}) })}`
  const { data, error, reload } = useAdminData<{ instances: Instance[] }>(url)
  const { data: fl } = useAdminData("/api/admin/flights")
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState<Instance | null>(null)
  const [form, setForm] = useState({ flightId: flightId ?? "", startDate: dateIST(1), endDate: dateIST(30) })
  const all = data?.instances.filter((i) => `${i.airline} ${i.flightNumber} ${i.origin} ${i.destination} ${cityName(i.origin)} ${cityName(i.destination)}`.toLowerCase().includes(q.toLowerCase()))
  const paged = usePaged(all, 25, `${url}|${q}`)
  const rows = paged.rows

  const update = async (i: Instance, body: { status?: string; gate?: string }) => {
    try { await adminFetch("/api/admin/instances", { method: "PATCH", body: { id: i.id, ...body } }); setMsg({ tone: "clear", text: `${i.flightNumber} on ${formatDate(i.travelDate)}: ${body.status ? statusLabel(body.status).toLowerCase() : `gate ${body.gate!.toUpperCase()}`}. Passengers see this straight away.` }) }
    catch (e) { setMsg({ tone: "alert", text: (e as Error).message }) } finally { reload() }
  }
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try { const d = await adminFetch("/api/admin/instances", { method: "POST", body: form }); setMsg({ tone: "clear", text: `${d.added} dates opened. ${d.existing ? `${d.existing} were already open.` : ""}` }); setOpen(false); reload() }
    catch (err) { setMsg({ tone: "alert", text: (err as Error).message }); setOpen(false) } finally { setBusy(false) }
  }
  return (
    <AdminPage title="Schedule" sub="One row per flight per day. Dates also open by themselves the first time someone searches them." action={<button onClick={() => setOpen(true)} className="btn btn-primary"><CalendarPlus /> Open dates</button>}>
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} className="input input-sm !w-auto" />
        {date && <button onClick={() => setDate("")} className="btn btn-ghost btn-sm">All upcoming</button>}
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-300"><input type="checkbox" checked={booked} onChange={(e) => setBooked(e.target.checked)} className="h-[18px] w-[18px] accent-amber-400" />With bookings only</label>
        <div className="ml-auto w-full sm:w-72"><SearchInput value={q} onChange={setQ} placeholder="Search flight or city" /></div>
      </div>
      <Panel pad={false}>
        <Table rows={rows} error={error} onRetry={reload} rowKey={(i) => i.id} empty="No flights open on this date" emptyHint="Open dates to start selling, or choose another day." columns={[
          { head: "Flight", cell: (i) => <div><p className="font-board font-bold text-white">{i.origin} → {i.destination}</p><p className="text-[13px] text-muted">{i.airline} <span className="font-board">{i.flightNumber}</span></p></div> },
          { head: "Departs", cell: (i) => <div className="whitespace-nowrap"><p className="text-ink">{formatDate(i.travelDate, { weekday: "short", day: "numeric", month: "short" })}</p><p className="num text-[13px] text-muted">{formatTime(i.departureTime)}</p></div> },
          { head: "Seats sold", className: "min-w-[150px]", cell: (i) => <div><p className="num mb-1.5 text-[13px]"><span className="font-bold text-ink">{i.sold}</span> of {i.capacity}{i.blocked > 0 && `, ${i.blocked} blocked`}</p><Meter value={i.sold} max={i.capacity} tone={i.sold / i.capacity > 0.9 ? "bg-alert" : "bg-sky-signal"} /></div> },
          { head: "Gate", cell: (i) => <input key={i.gate} defaultValue={i.gate ?? ""} aria-label={`Gate for ${i.flightNumber}`} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur() }} onBlur={(e) => { const v = e.target.value.trim(); if (v && v.toUpperCase() !== i.gate) void update(i, { gate: v }) }} className="input input-sm font-board !w-20 uppercase" /> },
          { head: "Status", cell: (i) => <select value={i.status} aria-label={`Status of ${i.flightNumber}`} onChange={(e) => (e.target.value === "CANCELLED" && i.sold ? setCancel(i) : update(i, { status: e.target.value }))} className={`input input-sm !w-40 ${i.status === "CANCELLED" ? "!text-alert" : i.status === "DELAYED" ? "!text-accent" : ""}`}>{STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select> },
          { head: "Seat map", right: true, cell: (i) => <Link href={`/admin/seats?flightInstanceId=${i.id}`} className="btn btn-quiet btn-sm"><Armchair /> Open</Link> },
        ]} />
        {all && all.length > 0 && <Pager page={paged.page} pages={paged.pages} total={paged.total} onPage={paged.setPage} noun={paged.total === 1 ? "flight date" : "flight dates"} />}
      </Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Open dates for sale">
        <form onSubmit={add} className="space-y-5">
          <div><label className="label" htmlFor="fl">Flight</label><select id="fl" required value={form.flightId} onChange={(e) => setForm({ ...form, flightId: e.target.value })} className="input"><option value="">Choose a flight</option>{fl?.flights.filter((f: { active: boolean }) => f.active).map((f: Record<string, string>) => <option key={f.id} value={f.id}>{f.origin} → {f.destination}, {formatTime(f.departure_time)}, {f.airline}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-4"><div><label className="label" htmlFor="sd">From</label><input id="sd" type="date" required min={dateIST()} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="input" /></div><div><label className="label" htmlFor="ed">To</label><input id="ed" type="date" required min={form.startDate} max={dateIST(330)} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="input" /></div></div>
          <div className="flex justify-end gap-3"><button type="button" onClick={() => setOpen(false)} className="btn btn-quiet">Cancel</button><button disabled={busy} className="btn btn-primary">{busy && <Spinner />} Open dates</button></div>
        </form>
      </Modal>
      <Modal open={!!cancel} onClose={() => setCancel(null)} title="Cancel this flight?" footer={<><button onClick={() => setCancel(null)} className="btn btn-quiet">Keep flight</button><button onClick={() => { void update(cancel!, { status: "CANCELLED" }); setCancel(null) }} className="btn btn-danger">Cancel flight</button></>}>
        {cancel && <p className="text-[15px] leading-relaxed text-slate-300"><strong className="text-white">{cancel.sold} travellers</strong> are booked on {cancel.flightNumber} on {formatDate(cancel.travelDate)}. They won&apos;t be able to check in or board. Their bookings aren&apos;t refunded automatically: do that in Bookings.</p>}
      </Modal>
    </AdminPage>
  )
}
export default function Page() { return <Suspense><Schedule /></Suspense> }
