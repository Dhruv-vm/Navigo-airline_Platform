"use client"

import { useState } from "react"
import { AdminPage, compactInr, DayBars, Meter, Panel, Stats, Table, Tabs, Problem } from "@/components/admin/ui"
import { useAdminData } from "@/lib/admin-client"
import { inr } from "@/lib/flight-utils"
import { CABIN_LABEL, type CabinClass } from "@/lib/cabins"

export default function Revenue() {
  const [days, setDays] = useState<"7" | "30" | "90">("30")
  const { data: d, error, reload } = useAdminData(`/api/admin/stats?days=${days}`)
  const t = d?.totals
  const period = d?.series.reduce((n: number, s: { revenue: number }) => n + s.revenue, 0) ?? 0
  const seatsSold = d?.cabins.reduce((n: number, c: { seats: number }) => n + c.seats, 0) ?? 0
  return (
    <AdminPage title="Revenue" sub="Counts confirmed bookings only. Refunds are taken out." action={<Tabs value={days} onChange={setDays} items={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />}>
      {error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      <Stats items={[
        { label: `Last ${days} days`, value: d ? compactInr(period) : "–" }, { label: "All time", value: t ? compactInr(t.revenue) : "–", note: t && `${t.bookings} ${t.bookings === 1 ? "booking" : "bookings"}` },
        { label: "Average booking", value: t ? inr(t.bookings ? t.revenue / t.bookings : 0) : "–" }, { label: "Seat and add-on sales", value: t ? compactInr(t.seats + t.addons.revenue) : "–", note: t && `${t.addons.units} ${t.addons.units === 1 ? "add-on" : "add-ons"} sold` }, { label: "Refunded", value: t ? compactInr(t.refunded) : "–" },
      ]} />
      <Panel title="Revenue by day" className="mt-5">{d ? <DayBars label={`Paid bookings per day, last ${days} days`} format={compactInr} data={d.series.map((s: { date: string; revenue: number }) => ({ date: s.date, value: s.revenue }))} /> : <div className="skeleton h-64" />}</Panel>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel title="Top routes" pad={false}><Table rows={d?.routes} error={error} onRetry={reload} rowKey={(r: Record<string, string>) => r.route} empty="No routes sold yet" columns={[{ head: "Route", cell: (r) => <span className="font-board font-bold text-white">{r.route}</span> }, { head: "Bookings", right: true, cell: (r) => r.bookings }, { head: "Revenue", right: true, cell: (r) => <span className="font-bold text-ink">{inr(Number(r.revenue))}</span> }]} /></Panel>
        <div className="space-y-5">
          <Panel title="Seats sold by cabin">{!d ? <div className="skeleton h-32" /> : !seatsSold ? <p className="text-sm text-muted">No seats sold yet.</p> : <ul className="space-y-4">{(Object.keys(CABIN_LABEL) as CabinClass[]).map((k) => { const c = d.cabins.find((x: { cabin: string }) => x.cabin === k) ?? { seats: 0, revenue: 0 }; return <li key={k}><div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold text-ink">{CABIN_LABEL[k]}</span><span className="num text-muted">{c.seats} seats, {inr(c.revenue)} in seat fees</span></div><Meter value={c.seats} max={seatsSold} /></li> })}</ul>}</Panel>
          <Panel title="Payment method">{!d ? <div className="skeleton h-16" /> : !d.methods.length ? <p className="text-sm text-muted">No payments yet.</p> : <ul className="space-y-4">{d.methods.map((m: { method: string; bookings: number; revenue: number }) => <li key={m.method}><div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold text-ink">{m.method === "upi" ? "UPI" : "Card"}</span><span className="num text-muted">{m.bookings} bookings, {inr(m.revenue)}</span></div><Meter value={m.revenue} max={t.revenue} tone="bg-amber-glow" /></li>)}</ul>}</Panel>
        </div>
      </div>
    </AdminPage>
  )
}
