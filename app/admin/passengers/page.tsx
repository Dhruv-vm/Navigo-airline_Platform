"use client"

import { useState } from "react"
import Link from "next/link"
import { AdminPage, Pager, Panel, SearchInput, Status, Table } from "@/components/admin/ui"
import { Modal } from "@/components/ui/kit"
import { useAdminData } from "@/lib/admin-client"
import { useDebounced } from "@/lib/use-debounced"
import { formatDate } from "@/lib/flight-utils"

type P = { id: string; name: string; type: string; gender: string | null; dob: string | null; nationality: string | null; frequentFlyer: string | null; email: string | null; mobile: string | null; pnr: string; bookingStatus: string; origin: string; destination: string; travelDate: string; seats: string | null; checkin: string | null; [k: string]: unknown }
const checkin = (c: string | null) => { if (!c) return "Not checked in"; const [m, s] = c.split(":"); return s === "cancelled" ? "Not checked in" : `${s === "boarded" ? "Boarded" : "Checked in"}, ${m === "digiyatra" ? "face" : "desk"}` }

export default function Passengers() {
  const [text, setText] = useState("")
  const q = useDebounced(text)
  const [page, setPage] = useState(1)
  const [view, setView] = useState<P | null>(null)
  const { data, error, reload } = useAdminData<{ passengers: P[]; total: number; page: number; pages: number }>(`/api/admin/passengers?${new URLSearchParams({ q, page: String(page) })}`)
  return (
    <AdminPage title="Passengers" sub="Everyone named on a booking.">
      <div className="mb-4"><SearchInput value={text} onChange={(v) => { setText(v); setPage(1) }} placeholder="Name, PNR, email or mobile" /></div>
      <Panel pad={false}>
        <Table rows={data?.passengers} error={error} onRetry={reload} rowKey={(p) => p.id} onRow={setView} empty="No passengers found" columns={[
          { head: "Name", cell: (p) => <span className="font-semibold text-ink">{p.name}</span> }, { head: "PNR", cell: (p) => <span className="font-board font-bold text-accent">{p.pnr}</span> },
          { head: "Trip", cell: (p) => <><span className="font-board font-semibold text-white">{p.origin} → {p.destination}</span> <span className="text-[13px] text-muted">{formatDate(p.travelDate, { day: "numeric", month: "short" })}</span></> },
          { head: "Seats", cell: (p) => <span className="font-board">{p.seats ?? "—"}</span> }, { head: "Check-in", cell: (p) => checkin(p.checkin) }, { head: "Booking", cell: (p) => <Status s={p.bookingStatus} /> }, { head: "Open", right: true, cell: (p) => <button onClick={() => setView(p)} className="btn btn-quiet btn-sm">View</button> },
        ]} />
        {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun={data.total === 1 ? "passenger" : "passengers"} />}
      </Panel>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.name ?? ""} footer={view && <Link href={`/admin/bookings?q=${view.pnr}`} className="btn btn-primary">Open booking</Link>}>
        {view && <dl className="grid grid-cols-2 gap-5 text-sm">{[["PNR", view.pnr], ["Seats", view.seats ?? "—"], ["Email", view.email ?? "—"], ["Mobile", view.mobile ?? "—"], ["Date of birth", formatDate(view.dob)], ["Nationality", view.nationality ?? "—"], ["Frequent flyer", view.frequentFlyer || "—"], ["Check-in", checkin(view.checkin)]].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-muted">{k}</dt><dd className="break-words font-semibold text-ink">{v}</dd></div>)}</dl>}
      </Modal>
    </AdminPage>
  )
}
