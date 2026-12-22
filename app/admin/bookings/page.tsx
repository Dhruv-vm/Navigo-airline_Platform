"use client"

import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { AdminPage, Pager, Panel, SearchInput, Status, Table, Tabs, useAdminSession, when } from "@/components/admin/ui"
import { Modal, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { useDebounced } from "@/lib/use-debounced"
import { formatDate, formatTime, inr } from "@/lib/flight-utils"

type Leg = { id: string; airline: string; flightNumber: string; origin: string; destination: string; travelDate: string; departureTime: string; gate: string | null }
type Booking = { id: string; pnr: string | null; status: string; email: string | null; mobile: string | null; passengerCount: number; baseFare: number; taxesAndFees: number; seatPrice: number; totalPaid: number | null; paymentMethod: string | null; paidAt: string | null; createdAt: string; legs: Leg[]; passengers: { id: string; name: string; seats: { seat: string; leg: string }[]; checkins: { leg: string; method: string; status: string }[] }[]; addons: { title: string; variant: string; price: number }[]; [k: string]: unknown }
type Tab = "ALL" | "confirmed" | "cancelled" | "refunded" | "draft"

function Bookings() {
  const params = useSearchParams()
  const linked = params.get("q") ?? ""
  const [search, setSearch] = useState({ linked, q: linked })
  if (search.linked !== linked) setSearch({ linked, q: linked })
  const q = useDebounced(search.q)
  const linkedStatus = params.get("status")
  const [tab, setTab] = useState<Tab>((["confirmed", "cancelled", "refunded", "draft"] as string[]).includes(linkedStatus ?? "") ? (linkedStatus as Tab) : "ALL")
  const [page, setPage] = useState(1)
  const { data, error, reload } = useAdminData<{ bookings: Booking[]; total: number; page: number; pages: number }>(`/api/admin/bookings?${new URLSearchParams({ status: tab, q, page: String(page) })}`)
  const [view, setView] = useState<Booking | null>(null)
  const [ask, setAsk] = useState<"cancelled" | "refunded" | null>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const canRefund = ["SUPER_ADMIN", "FINANCE"].includes(useAdminSession()?.role ?? "")

  const change = async () => {
    setBusy(true)
    try { await adminFetch("/api/admin/bookings", { method: "PATCH", body: { id: view!.id, status: ask, reason } }); setMsg({ tone: "clear", text: `Booking ${view!.pnr} ${ask}. Its seats are free again.` }); setView(null); reload() }
    catch (e) { setMsg({ tone: "alert", text: (e as Error).message }); setView(null); reload() } finally { setBusy(false); setAsk(null); setReason("") }
  }
  return (
    <AdminPage title="Bookings" sub="Search by PNR, passenger name or email.">
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><SearchInput value={search.q} onChange={(v) => { setSearch({ linked, q: v }); setPage(1) }} placeholder="PNR, name or email" /><Tabs value={tab} onChange={(t) => { setTab(t); setPage(1) }} items={[["ALL", "All"], ["confirmed", "Confirmed"], ["cancelled", "Cancelled"], ["refunded", "Refunded"], ["draft", "In checkout"]]} /></div>
      <Panel pad={false}>
        <Table rows={data?.bookings} error={error} onRetry={reload} rowKey={(b) => b.id} onRow={setView} empty="No bookings found" emptyHint={q ? `Nothing matches “${q}”.` : "Bookings appear here once travellers pay."} columns={[
          { head: "PNR", cell: (b) => <span className="font-board font-bold tracking-wider text-accent">{b.pnr ?? "—"}</span> },
          { head: "Passenger", cell: (b) => <div><p className="font-semibold text-ink">{b.passengers[0]?.name ?? "—"}{b.passengerCount > 1 && <span className="text-muted"> +{b.passengerCount - 1}</span>}</p><p className="text-[13px] text-muted">{b.email}</p></div> },
          { head: "Trip", cell: (b) => b.legs.map((l) => <p key={l.id} className="whitespace-nowrap"><span className="font-board font-semibold text-white">{l.origin} → {l.destination}</span> <span className="text-[13px] text-muted">{formatDate(l.travelDate, { day: "numeric", month: "short" })}</span></p>) },
          { head: "Booked", cell: (b) => <span className="whitespace-nowrap">{when(b.paidAt ?? b.createdAt)}</span> }, { head: "Status", cell: (b) => <Status s={b.status} /> }, { head: "Paid", right: true, cell: (b) => <span className="font-bold text-ink">{b.totalPaid ? inr(b.totalPaid) : "—"}</span> },
          { head: "Open", right: true, cell: (b) => <button onClick={() => setView(b)} className="btn btn-quiet btn-sm">View</button> },
        ]} />
        {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun={data.total === 1 ? "booking" : "bookings"} />}
      </Panel>
      <Modal open={!!view} onClose={() => { setView(null); setAsk(null) }} title={view?.pnr ? `Booking ${view.pnr}` : "Unfinished checkout"} width={680}
        footer={view && ["confirmed", "cancelled"].includes(view.status) && (ask ? <><button onClick={() => setAsk(null)} className="btn btn-quiet">Go back</button><button disabled={busy} onClick={change} className="btn btn-danger">{busy && <Spinner />} {ask === "cancelled" ? "Cancel booking" : `Refund ${inr(view.totalPaid)}`}</button></> : <>{view.status === "confirmed" && <button onClick={() => setAsk("cancelled")} className="btn btn-quiet">Cancel booking</button>}{canRefund && <button onClick={() => setAsk("refunded")} className="btn btn-danger">Refund</button>}</>)}>
        {view && (ask ? (
          <div className="space-y-4"><Notice tone="amber">{ask === "cancelled" ? "The seats go back on sale and the boarding passes stop working. The payment is not refunded." : `This marks ${inr(view.totalPaid)} as refunded, frees the seats and cancels the boarding passes. Payments are in test mode, so no money moves.`} You can&apos;t undo this.</Notice><div><label className="label" htmlFor="rs">Reason for the activity log</label><input id="rs" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={140} className="input" /></div></div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted"><Status s={view.status} />{view.email && <a href={`mailto:${view.email}`} className="hover:text-white">{view.email}</a>}{view.mobile && <a href={`tel:${view.mobile}`} className="num hover:text-white">{view.mobile}</a>}</div>
            {view.legs.map((l) => <section key={l.id} className="rounded-2xl border border-line bg-canvas/40"><header className="flex flex-wrap justify-between gap-2 border-b border-line px-4 py-3"><p className="font-board font-bold text-white">{l.origin} → {l.destination}</p><p className="text-sm text-muted">{l.airline} <span className="font-board">{l.flightNumber}</span>, {formatDate(l.travelDate)} at {formatTime(l.departureTime)}</p></header><ul className="divide-y divide-line">{view.passengers.map((p) => { const c = p.checkins.find((x) => x.leg === l.id); return <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="font-semibold text-ink">{p.name}</span><span className="flex items-center gap-4"><span className="font-board font-bold text-sky-signal">{p.seats.find((s) => s.leg === l.id)?.seat ?? "No seat"}</span>{c && c.status !== "cancelled" ? <Status s={c.status} /> : <span className="text-[13px] text-muted">Not checked in</span>}</span></li> })}</ul></section>)}
            <dl className="space-y-2 text-sm">{([["Base fare", view.baseFare], ["Taxes and fees", view.taxesAndFees], ["Seats", view.seatPrice], ...view.addons.map((a) => [`${a.title}, ${a.variant}`, a.price])] as [string, number][]).filter(([, v]) => v > 0).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="num text-ink">{inr(v)}</dd></div>)}{view.totalPaid !== null && <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-bold text-white">Paid{view.paymentMethod && ` by ${view.paymentMethod.startsWith("upi") ? "UPI" : "card"}`}</dt><dd className="num font-extrabold text-white">{inr(view.totalPaid)}</dd></div>}</dl>
          </div>
        ))}
      </Modal>
    </AdminPage>
  )
}
export default function Page() { return <Suspense><Bookings /></Suspense> }
