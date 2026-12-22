"use client"

import { useState } from "react"
import { AdminPage, Panel, Stats, Table } from "@/components/admin/ui"
import { Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { inr } from "@/lib/flight-utils"

type Addon = { id: string; name: string; category: string; price: number; active: boolean; description: string; [k: string]: unknown }
export default function Addons() {
  const { data, error, reload } = useAdminData<{ addons: Addon[] }>("/api/addons")
  const { data: s } = useAdminData<{ sales: { id: string; units: number; revenue: number }[] }>("/api/admin/addons")
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const save = async (a: Addon, body: object, text: string) => {
    setBusy(a.id); setMsg(null)
    try { await adminFetch("/api/addons", { method: "PATCH", body: { id: a.id, ...body } }); setMsg({ tone: "clear", text }); setDraft((d) => { const n = { ...d }; delete n[a.id]; return n }); await reload() }
    catch (e) { setMsg({ tone: "alert", text: (e as Error).message }) } finally { setBusy(null) }
  }
  const sale = (id: string) => s?.sales.find((x) => x.id === id) ?? { units: 0, revenue: 0 }
  return (
    <AdminPage title="Add-ons" sub="Prices and availability change at checkout straight away.">
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className="mb-5"><Stats items={[{ label: "On sale", value: data ? data.addons.filter((a) => a.active).length : "–" }, { label: "Sold", value: s ? s.sales.reduce((n, x) => n + x.units, 0) : "–" }, { label: "Add-on revenue", value: s ? inr(s.sales.reduce((n, x) => n + x.revenue, 0)) : "–" }]} /></div>
      <Panel pad={false}>
        <Table rows={data?.addons} error={error} onRetry={reload} rowKey={(a) => a.id} empty="No add-ons" columns={[
          { head: "Add-on", cell: (a) => <div className={a.active ? "" : "opacity-55"}><p className="font-bold text-ink">{a.name}</p><p className="text-[13px] text-muted">{a.description}</p></div> },
          { head: "Sold", right: true, cell: (a) => sale(a.id).units }, { head: "Revenue", right: true, cell: (a) => inr(sale(a.id).revenue) },
          { head: "Price (₹)", cell: (a) => { const v = draft[a.id]; const changed = v !== undefined && v !== "" && Number(v) !== a.price; return <form onSubmit={(e) => { e.preventDefault(); if (changed) void save(a, { price: Number(v) }, `${a.name} now costs ${inr(Number(v))}.`) }} className="flex items-center gap-2"><input type="number" min={0} max={100000} aria-label={`Price of ${a.name}`} value={v ?? a.price} onChange={(e) => setDraft({ ...draft, [a.id]: e.target.value })} className="input input-sm num !w-28" />{changed && <button disabled={busy === a.id} className="btn btn-primary btn-sm">{busy === a.id ? <Spinner /> : "Save"}</button>}</form> } },
          { head: "On sale", right: true, cell: (a) => <button role="switch" aria-checked={a.active} aria-label={`${a.name} on sale`} disabled={busy === a.id} onClick={() => save(a, { active: !a.active }, `${a.name} is ${a.active ? "off" : "back on"} sale.`)} className={`relative h-7 w-12 rounded-full transition-colors ${a.active ? "bg-clear" : "bg-slate-600"}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-[#fff] transition-transform ${a.active ? "translate-x-5" : ""}`} /></button> },
        ]} />
      </Panel>
    </AdminPage>
  )
}
