"use client"

import { useState } from "react"
import { AdminPage, Pager, Panel, SearchInput, Table, when } from "@/components/admin/ui"
import { useAdminData } from "@/lib/admin-client"
import { useDebounced } from "@/lib/use-debounced"
import { ADMIN_ROLES_META, type AdminRole } from "@/lib/admin-roles"

type Log = { id: number; adminName: string; role: AdminRole; action: string; target: string; details: Record<string, unknown> | null; at: string; [k: string]: unknown }
const words = (a: string) => { const s = a.toLowerCase().replace(/_/g, " "); return s[0].toUpperCase() + s.slice(1) }
const details = (d: Log["details"]): string => d?.before && d.after ? Object.keys(d.before).filter((k) => (d.before as never)[k] !== (d.after as never)[k]).map((k) => `${k.replace(/([A-Z])/g, " $1").toLowerCase()}: ${(d.before as never)[k]} to ${(d.after as never)[k]}`).join(", ") || "—" : (d ? Object.entries(d).filter(([k, v]) => k !== "id" && v !== null && v !== undefined && v !== "" && typeof v !== "object").map(([k, v]) => `${k.replace(/_/g, " ").replace(/([A-Z])/g, " $1").toLowerCase()}: ${v}`).join(", ") : "") || "—"
export default function AuditLogs() {
  const [text, setText] = useState("")
  const q = useDebounced(text)
  const [page, setPage] = useState(1)
  const { data, error, reload } = useAdminData<{ logs: Log[]; total: number; page: number; pages: number }>(`/api/admin/audit-logs?${new URLSearchParams({ q, page: String(page) })}`)
  return (
    <AdminPage title="Activity log" sub="Every change staff make is saved in the database.">
      <div className="mb-4"><SearchInput value={text} onChange={(v) => { setText(v); setPage(1) }} placeholder="Search action, person or flight" /></div>
      <Panel pad={false}>
        <Table rows={data?.logs} error={error} onRetry={reload} rowKey={(l) => String(l.id)} empty="Nothing logged yet" columns={[
          { head: "Time", cell: (l) => <span className="num whitespace-nowrap">{when(l.at)}</span> }, { head: "Staff", cell: (l) => <div><p className="font-semibold text-ink">{l.adminName}</p><p className="text-[13px] text-muted">{ADMIN_ROLES_META[l.role]?.label ?? l.role}</p></div> },
          { head: "Action", cell: (l) => <span className="font-semibold text-ink">{words(l.action)}</span> }, { head: "Subject", cell: (l) => l.target }, { head: "Details", cell: (l) => <span className="text-[13px] text-muted">{details(l.details)}</span> },
        ]} />
        {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun="entries" />}
      </Panel>
    </AdminPage>
  )
}
