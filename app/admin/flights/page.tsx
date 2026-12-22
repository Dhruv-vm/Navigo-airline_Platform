"use client"

import { useState } from "react"
import Link from "next/link"
import { CalendarDays, PencilLine, Plus, Trash2 } from "lucide-react"
import { AdminPage, Pager, Panel, SearchInput, Table, Tabs, usePaged } from "@/components/admin/ui"
import { AirlineLogo, Modal, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { airports, cityName } from "@/lib/airports"
import { formatTime, inr } from "@/lib/flight-utils"

type Flight = { id: string; airline: string; flight_number: string | null; origin: string; destination: string; departure_time: string; arrival_time: string; duration: string; aircraft: string; base_price: number; active: boolean; upcoming_bookings: number; [k: string]: unknown }
const AIRLINES = ["Navigo Airlines", "IndiGo", "Air India", "Akasa Air", "Vistara", "Emirates", "Qatar Airways", "Singapore Airlines", "Japan Airlines"]
const AIRCRAFT = ["Airbus A320neo", "Airbus A321neo", "Boeing 737 MAX", "Boeing 787-8 Dreamliner", "Boeing 777-300ER", "Airbus A380-800"]
const NEW = { airline: AIRLINES[0], flight_number: "", origin: "DEL", destination: "BLR", departure_time: "08:00", arrival_time: "10:45", aircraft: AIRCRAFT[0], base_price: 5000 }

export default function Flights() {
  const { data, error, reload } = useAdminData<{ flights: Flight[] }>("/api/admin/flights")
  const [q, setQ] = useState("")
  const [tab, setTab] = useState<"on" | "off">("on")
  const [edit, setEdit] = useState<Partial<Flight> | null>(null)
  const [remove, setRemove] = useState<Flight | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const term = q.toLowerCase()
  const all = data?.flights.filter((f) => f.active === (tab === "on") && `${f.airline} ${f.flight_number} ${f.origin} ${f.destination} ${cityName(f.origin)} ${cityName(f.destination)} ${f.aircraft}`.toLowerCase().includes(term))
  const paged = usePaged(all, 25, `${tab}|${term}`)
  const rows = paged.rows

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setFormError(null)
    try { await adminFetch("/api/admin/flights", { method: edit!.id ? "PATCH" : "POST", body: edit }); setMsg({ tone: "clear", text: edit!.id ? "Flight saved." : "Flight added. It's on sale now." }); setEdit(null); reload() }
    catch (err) { setFormError((err as Error).message) } finally { setBusy(false) }
  }
  const del = async () => {
    setBusy(true)
    try { const d = await adminFetch(`/api/admin/flights?id=${encodeURIComponent(remove!.id)}`, { method: "DELETE" }); setMsg({ tone: "clear", text: d.retired ? "Flight taken off sale. Its past bookings are kept." : "Flight deleted." }); reload() }
    catch (err) { setMsg({ tone: "alert", text: (err as Error).message }) } finally { setBusy(false); setRemove(null) }
  }
  const restore = async (f: Flight) => { try { await adminFetch("/api/admin/flights", { method: "PATCH", body: { id: f.id, active: true } }); setMsg({ tone: "clear", text: "Flight is back on sale." }); reload() } catch (err) { setMsg({ tone: "alert", text: (err as Error).message }) } }
  const field = (k: keyof typeof NEW, label: string, el: React.ReactNode) => <div><label className="label" htmlFor={k}>{label}</label>{el}</div>
  const bind = (k: keyof typeof NEW) => ({ id: k, className: "input", value: String(edit?.[k] ?? ""), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit({ ...edit, [k]: k === "base_price" ? Number(e.target.value) : e.target.value }) })

  return (
    <AdminPage title="Flights" sub="The daily timetable. Each flight runs every day unless you cancel a date in Schedule." action={<button onClick={() => { setFormError(null); setEdit({ ...NEW }) }} className="btn btn-primary"><Plus /> Add flight</button>}>
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><SearchInput value={q} onChange={setQ} placeholder="Search airline, city or aircraft" /><Tabs value={tab} onChange={setTab} items={[["on", "On sale", data?.flights.filter((f) => f.active).length], ["off", "Off sale", data?.flights.filter((f) => !f.active).length]]} /></div>
      <Panel pad={false}>
        <Table rows={rows} error={error} onRetry={reload} rowKey={(f) => f.id} empty="No flights found" emptyHint="Try another search, or add a flight." columns={[
          { head: "Flight", cell: (f) => <div className="flex items-center gap-3"><AirlineLogo airline={f.airline} size={34} /><div><p className="font-bold text-ink">{f.airline}</p><p className="font-board text-[13px] text-muted">{f.flight_number}</p></div></div> },
          { head: "Route", cell: (f) => <div><p className="font-board font-bold text-white">{f.origin} → {f.destination}</p><p className="text-[13px] text-muted">{cityName(f.origin)} to {cityName(f.destination)}</p></div> },
          { head: "Time", cell: (f) => <div><p className="num whitespace-nowrap text-ink">{formatTime(f.departure_time)} – {formatTime(f.arrival_time)}</p><p className="text-[13px] text-muted">{f.duration}</p></div> },
          { head: "Aircraft", cell: (f) => f.aircraft }, { head: "Upcoming bookings", right: true, cell: (f) => f.upcoming_bookings }, { head: "Base fare", right: true, cell: (f) => <span className="font-bold text-ink">{inr(f.base_price)}</span> },
          { head: "Actions", right: true, cell: (f) => <div className="flex justify-end gap-1">{f.active ? <><Link href={`/admin/flights/instances?flightId=${f.id}`} aria-label="Schedule" title="Schedule" className="btn btn-ghost btn-sm !px-2.5"><CalendarDays /></Link><button aria-label="Edit" title="Edit" onClick={() => { setFormError(null); setEdit({ ...f, departure_time: f.departure_time.slice(0, 5), arrival_time: f.arrival_time.slice(0, 5) }) }} className="btn btn-ghost btn-sm !px-2.5"><PencilLine /></button><button aria-label="Remove" title="Remove" onClick={() => setRemove(f)} className="btn btn-ghost btn-sm !px-2.5 hover:!text-alert"><Trash2 /></button></> : <button onClick={() => restore(f)} className="btn btn-quiet btn-sm">Put on sale</button>}</div> },
        ]} />
        {all && all.length > 0 && <Pager page={paged.page} pages={paged.pages} total={paged.total} onPage={paged.setPage} noun={paged.total === 1 ? "flight" : "flights"} />}
      </Panel>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit flight" : "Add flight"} width={620}>
        {edit && (
          <form onSubmit={save} className="space-y-5">
            {formError && <Notice>{formError}</Notice>}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("airline", "Airline", <select {...bind("airline")}>{[...new Set([...AIRLINES, String(edit.airline)])].map((a) => <option key={a}>{a}</option>)}</select>)}
              {field("flight_number", "Flight number", <input {...bind("flight_number")} placeholder="NVG-210" />)}
              {field("origin", "From", <select {...bind("origin")}>{airports.map((a) => <option key={a.code} value={a.code}>{a.city} ({a.code})</option>)}</select>)}
              {field("destination", "To", <select {...bind("destination")}>{airports.map((a) => <option key={a.code} value={a.code}>{a.city} ({a.code})</option>)}</select>)}
              {field("departure_time", "Departs", <input {...bind("departure_time")} type="time" required />)}
              {field("arrival_time", "Arrives", <input {...bind("arrival_time")} type="time" required />)}
              {field("aircraft", "Aircraft", <select {...bind("aircraft")}>{[...new Set([...AIRCRAFT, String(edit.aircraft)])].map((a) => <option key={a}>{a}</option>)}</select>)}
              {field("base_price", "Base fare (₹)", <input {...bind("base_price")} type="number" min={500} max={500000} step={10} required />)}
            </div>
            <div className="flex justify-end gap-3"><button type="button" onClick={() => setEdit(null)} className="btn btn-quiet">Cancel</button><button disabled={busy} className="btn btn-primary">{busy && <Spinner />} {edit.id ? "Save flight" : "Add flight"}</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!remove} onClose={() => setRemove(null)} title="Remove this flight?" footer={<><button onClick={() => setRemove(null)} className="btn btn-quiet">Keep flight</button><button disabled={busy} onClick={del} className="btn btn-danger">{busy && <Spinner />} Remove flight</button></>}>
        {remove && <p className="text-[15px] leading-relaxed text-slate-300">{remove.airline} <span className="font-board">{remove.flight_number}</span>, {cityName(remove.origin)} to {cityName(remove.destination)}. {remove.upcoming_bookings > 0 ? `${remove.upcoming_bookings} upcoming bookings stay valid. The flight stops selling new seats.` : "If it was ever booked, it's only taken off sale. Otherwise it's deleted for good."}</p>}
      </Modal>
    </AdminPage>
  )
}
