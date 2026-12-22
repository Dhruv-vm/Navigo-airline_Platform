"use client"

import { useState } from "react"
import { ScanFace, UserCheck } from "lucide-react"
import FacePass, { type IssuedPass } from "@/components/face-pass"
import { AdminPage, Pager, Panel, Refresh, SearchInput, Stats, Status, Table, Tabs, usePaged } from "@/components/admin/ui"
import { Modal, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { useDebounced } from "@/lib/use-debounced"
import { formatDate, formatTime } from "@/lib/flight-utils"

type Row = { passengerId: string; flightInstanceId: string; bookingId: string; pnr: string; name: string; flightNumber: string; origin: string; destination: string; departureTime: string; travelDate: string; seat: string | null; status: string | null; method: string | null; [k: string]: unknown }
type State = "ALL" | "PENDING" | "CHECKED_IN" | "BOARDED"

export default function CheckInDesk() {
  const [text, setText] = useState("")
  const q = useDebounced(text)
  const [state, setState] = useState<State>("PENDING")
  const { data, error, reload } = useAdminData<{ counts: Record<string, number>; rows: Row[] }>(`/api/admin/checkin?${new URLSearchParams({ q, state })}`, 20_000)
  const [row, setRow] = useState<Row | null>(null)
  const [seen, setSeen] = useState(false)
  const [pass, setPass] = useState<IssuedPass | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const c = data?.counts
  const go = async () => {
    setBusy(true); setErr(null)
    try { setPass(await adminFetch("/api/admin/checkin", { method: "POST", body: { bookingId: row!.bookingId, passengerId: row!.passengerId, flightInstanceId: row!.flightInstanceId } })); reload() }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const paged = usePaged(data?.rows, 20, `${state}|${q}`)
  const close = () => { setRow(null); setPass(null); setSeen(false); setErr(null) }
  return (
    <AdminPage title="Check-in" sub="Upcoming travellers. Use desk check-in for anyone who can't or doesn't want to scan their face." action={<Refresh onClick={reload} />}>
      <Stats items={[{ label: "Travellers", value: c?.total ?? "–" }, { label: "Waiting", value: c?.pending ?? "–", tone: "text-accent" }, { label: "Checked in", value: c?.checkedIn ?? "–" }, { label: "Boarded", value: c?.boarded ?? "–", tone: "text-clear" }, { label: "By face", value: !c ? "–" : c.digiyatra + c.desk === 0 ? "—" : `${Math.round((c.digiyatra / (c.digiyatra + c.desk)) * 100)}%`, note: c && (c.digiyatra + c.desk === 0 ? "Nobody has checked in yet" : `${c.digiyatra} by face, ${c.desk} at the desk`) }]} />
      <div className="my-4 flex flex-wrap items-center justify-between gap-3"><SearchInput value={text} onChange={setText} placeholder="PNR or name" /><Tabs value={state} onChange={setState} items={[["PENDING", "Waiting"], ["CHECKED_IN", "Checked in"], ["BOARDED", "Boarded"], ["ALL", "All"]]} /></div>
      <Panel pad={false}>
        <Table rows={paged.rows} error={error} onRetry={reload} rowKey={(r) => r.passengerId + r.flightInstanceId} empty={state === "PENDING" ? "Nobody is waiting" : "No travellers here"} emptyHint="Only confirmed bookings on upcoming flights are listed." columns={[
          { head: "Traveller", cell: (r) => <div><p className="font-semibold text-ink">{r.name}</p><p className="font-board text-[13px] text-accent">{r.pnr}</p></div> },
          { head: "Flight", cell: (r) => <div><p className="font-board font-bold text-white">{r.origin} → {r.destination}</p><p className="font-board text-[13px] text-muted">{r.flightNumber}</p></div> },
          { head: "Departs", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.travelDate, { day: "numeric", month: "short" })}, {formatTime(r.departureTime)}</span> }, { head: "Seat", cell: (r) => <span className="font-board font-bold">{r.seat ?? "—"}</span> },
          { head: "Status", cell: (r) => r.status ? <span className="flex items-center gap-2"><Status s={r.status} />{r.method === "digiyatra" && <ScanFace className="h-4 w-4 text-sky-signal" aria-label="Face check-in" />}</span> : <span className="text-muted">Waiting</span> },
          { head: "Action", right: true, cell: (r) => r.status === "boarded" ? null : <button onClick={() => setRow(r)} className="btn btn-quiet btn-sm"><UserCheck /> {r.status ? "New pass" : "Check in"}</button> },
        ]} />
        {data && data.rows.length > 0 && <Pager page={paged.page} pages={paged.pages} total={paged.total} onPage={paged.setPage} noun="travellers" />}
      </Panel>
      <Modal open={!!row} onClose={close} title={pass ? "Boarding pass ready" : "Desk check-in"} footer={!pass && <><button onClick={close} className="btn btn-quiet">Cancel</button><button disabled={!seen || busy} onClick={go} className="btn btn-primary">{busy && <Spinner />} Issue pass</button></>}>
        {row && (pass ? <FacePass pass={pass} /> : (
          <div className="space-y-5">{err && <Notice>{err}</Notice>}<p className="text-[15px] leading-relaxed text-slate-300"><strong className="text-white">{row.name}</strong>, seat <span className="font-board">{row.seat ?? "—"}</span> on <span className="font-board">{row.flightNumber}</span>.</p>{row.status && <Notice tone="amber">This replaces the traveller&apos;s current pass, which will stop working.</Notice>}<label className="flex cursor-pointer items-start gap-3 text-[15px] text-ink"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} className="mt-0.5 h-5 w-5 accent-amber-400" />I&apos;ve checked this person&apos;s photo ID. A desk pass opens the gate without a face scan.</label></div>
        ))}
      </Modal>
    </AdminPage>
  )
}
