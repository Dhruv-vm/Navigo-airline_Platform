"use client"

import Link from "next/link"
import { AlertTriangle, ArrowRight, BadgeIndianRupee, DoorOpen, Info, ScanLine, Ticket, Users } from "lucide-react"
import { AdminPage, compactInr, DayBars, Meter, Panel, Problem, Refresh, Stats, Status, Table, useAdminSession, useNow, when } from "@/components/admin/ui"
import { AirlineLogo } from "@/components/ui/kit"
import { useAdminData } from "@/lib/admin-client"
import { formatDate, formatTime, inr } from "@/lib/flight-utils"
import { hasAdminPermission } from "@/lib/admin-roles"

type Alert = { id: string; severity: "critical" | "warning" | "info"; title: string; detail: string; href: string; at: string | null }
type Dep = { id: string; flightNumber: string; airline: string; route: string; travelDate: string; departureTime: string; gate: string | null; status: string; sold: number; capacity: number }
type Totals = {
  bookings: number; bookings_today: number; cancelled: number; revenue: number; revenue_today: number; refunded: number; passengers: number; seats: number
  checkins: { total: number; digiyatra: number; boarded: number }; gateToday: { allowed: number; denied: number }
}
type StatsData = { totals: Totals; series: { date: string; revenue: number; bookings: number }[]; routes: { route: string; bookings: number; revenue: number }[]; methods: { method: string; bookings: number; revenue: number }[]; cabins: { cabin: string; seats: number; revenue: number }[]; recent: Record<string, string>[]; departures: Dep[] }

const TONE = {
  critical: { box: "bg-alert/10 text-alert", icon: <AlertTriangle /> },
  warning: { box: "bg-amber-glow/15 text-accent", icon: <AlertTriangle /> },
  info: { box: "bg-sky-signal/10 text-sky-signal", icon: <Info /> },
}
const METHOD: Record<string, string> = { card: "Card", upi: "UPI", netbanking: "Net banking", wallet: "Wallet" }

/** Share of booked travellers who set up face boarding. Shows a dash when there's nobody to count. */
function FaceRing({ done, total }: { done: number; total: number }) {
  const p = total ? done / total : 0
  const r = 34, c = 2 * Math.PI * r
  return (
    <div className="relative grid h-[84px] w-[84px] shrink-0 place-items-center">
      <svg viewBox="0 0 84 84" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="42" cy="42" r={r} fill="none" strokeWidth="8" className="stroke-line" />{p > 0 && <circle cx="42" cy="42" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-clear transition-[stroke-dasharray] duration-700" strokeDasharray={`${p * c} ${c}`} />}</svg>
      <span className="num text-[17px] font-extrabold text-white">{total ? `${done}/${total}` : "—"}</span>
    </div>
  )
}

export default function Overview() {
  const session = useAdminSession()
  const role = session?.role ?? "GATE_STAFF"
  const now = useNow()
  const hour = now ? Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now)) : null
  const hello = hour === null ? "Welcome back" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const today = now ? now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }) : "Today"
  const { data: d, error, reload } = useAdminData<StatsData>("/api/admin/stats?days=14", 30_000)
  const canAlerts = hasAdminPermission(role, "alerts")
  const { data: al, error: alError, reload: alReload } = useAdminData<{ alerts: Alert[] }>(session && canAlerts ? "/api/admin/alerts" : null, 30_000)
  const t = d?.totals
  const alerts = al?.alerts ?? []
  const urgent = alerts.filter((a) => a.severity !== "info").length
  const critical = alerts.filter((a) => a.severity === "critical").length
  const daysWithRevenue = d?.series.filter((s) => s.revenue > 0).length ?? 0
  const methodTotal = d?.methods.reduce((n, m) => n + Number(m.revenue), 0) ?? 0
  const sub = !canAlerts ? "Live from the database. Refreshes every 30 seconds." : !al ? "Checking what needs you…" : urgent ? `${urgent} ${urgent === 1 ? "thing needs" : "things need"} you. Everything else is running.` : "Nothing needs you right now. Everything is running."

  return (
    <AdminPage kicker={today} title={`${hello}${session ? `, ${session.name.split(" ")[0]}` : ""}`} sub={sub}
      action={<><Refresh onClick={() => { reload(); alReload() }} />{hasAdminPermission(role, "gates") && <Link href="/gate" className="btn btn-primary btn-sm"><ScanLine /> Open gate scanner</Link>}</>}>
      {error && d && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      <Stats items={[
        { label: "Confirmed bookings", icon: <Ticket />, value: t ? t.bookings.toLocaleString("en-IN") : "–", note: t && `${t.bookings_today} today · ${t.cancelled} cancelled` },
        { label: "Revenue", icon: <BadgeIndianRupee />, value: t ? inr(t.revenue) : "–", note: t && (t.refunded ? `${inr(t.refunded)} refunded` : `${inr(t.revenue_today)} today`) },
        { label: "Travellers", icon: <Users />, value: t ? t.passengers.toLocaleString("en-IN") : "–", note: t && `${t.checkins.total} checked in so far` },
        { label: "Gate today", icon: <DoorOpen />, value: t ? `${t.gateToday.allowed} boarded` : "–", note: t && (t.gateToday.denied ? <span className="text-alert">{t.gateToday.denied} refused · see alerts</span> : "No refusals") },
      ]} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Next departures" sub="Flights with travellers booked" pad={false} action={hasAdminPermission(role, "instances") && <Link href="/admin/flights/instances" className="btn btn-ghost btn-sm">Schedule <ArrowRight /></Link>}>
            <Table<Dep & Record<string, unknown>> rows={d?.departures as (Dep & Record<string, unknown>)[] | undefined} error={error} onRetry={reload} rowKey={(r) => r.id} empty="No upcoming flights have bookings yet" emptyHint="They show here once someone books." columns={[
              { head: "Flight", className: "whitespace-nowrap", cell: (r) => <span className="flex items-center gap-2.5"><AirlineLogo airline={r.airline} size={26} /><span className="font-board font-bold text-white">{r.flightNumber}</span></span> },
              { head: "Route", className: "whitespace-nowrap", cell: (r) => <span className="font-board font-semibold text-ink">{r.route}</span> },
              { head: "Departs", className: "whitespace-nowrap", cell: (r) => <span><span className="block text-ink">{formatDate(r.travelDate, { weekday: "short", day: "numeric", month: "short" })}</span><span className="font-board text-[13px] text-muted">{formatTime(r.departureTime)}</span></span> },
              { head: "Gate", cell: (r) => r.gate ? <span className="rounded-md bg-sky-signal/10 px-2 py-0.5 font-board font-bold text-sky-signal">{r.gate}</span> : <span className="text-muted">—</span> },
              { head: "Sold", cell: (r) => <span className="flex min-w-[96px] items-center gap-2"><Meter value={r.sold} max={r.capacity} /><span className="num shrink-0 text-[13px] text-muted"><b className="text-ink">{r.sold}</b>/{r.capacity}</span></span> },
              { head: "Status", className: "whitespace-nowrap", cell: (r) => <Status s={r.status} /> },
            ]} />
          </Panel>

          <div className="grid gap-6 md:grid-cols-2">
            {d && daysWithRevenue >= 7 ? (
              <Panel title="Revenue" sub="Paid bookings per day, last 14 days" className="md:col-span-2" action={hasAdminPermission(role, "revenue") && <Link href="/admin/revenue" className="btn btn-ghost btn-sm">Details <ArrowRight /></Link>}>
                <DayBars label="Paid bookings per day" format={compactInr} data={d.series.map((s) => ({ date: s.date, value: Number(s.revenue) }))} />
              </Panel>
            ) : (
              <Panel title="Revenue by method" sub={!d ? " " : daysWithRevenue ? `Bookings were paid on ${daysWithRevenue} ${daysWithRevenue === 1 ? "day" : "days"} so far, too few for a daily chart.` : "No paid bookings yet."}>
                {!d ? <div className="skeleton h-32" /> : d.methods.length === 0 ? <p className="text-sm text-muted">Payments show here as they come in.</p> : (
                  <ul className="space-y-5">{d.methods.map((m, i) => (
                    <li key={m.method}>
                      <div className="mb-2 flex items-baseline justify-between"><span className="font-bold text-white">{METHOD[m.method] ?? m.method}</span><span className="num font-bold text-white">{inr(Number(m.revenue))}</span></div>
                      <Meter value={Number(m.revenue)} max={methodTotal} tone={i === 0 ? "bg-sky-signal" : "bg-clear"} />
                      <p className="num mt-1.5 text-right text-[13px] text-muted">{m.bookings} {m.bookings === 1 ? "booking" : "bookings"}</p>
                    </li>
                  ))}</ul>
                )}
              </Panel>
            )}
            <Panel title="Top routes" sub="By paid revenue" pad={false} className={daysWithRevenue >= 7 ? "md:col-span-2" : ""}>
              {!d ? <div className="p-6"><div className="skeleton h-32" /></div> : d.routes.length === 0 ? <p className="p-6 text-sm text-muted">No paid bookings yet.</p> : (
                <ul className="divide-y divide-line px-6">
                  {d.routes.slice(0, 4).map((r) => <li key={r.route} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 py-3.5"><span className="font-board font-bold text-white">{r.route}</span><span className="num text-[13px] text-muted">{r.bookings} {r.bookings === 1 ? "booking" : "bookings"}</span><span className="num min-w-[84px] text-right font-bold text-white">{inr(Number(r.revenue))}</span></li>)}
                  {t && t.seats > 0 && <li className="grid grid-cols-[1fr_auto_auto] items-center gap-4 py-3.5"><span className="font-bold text-ink">Seat upgrades</span><span className="num text-[13px] text-muted">{d.cabins.filter((c) => Number(c.revenue) > 0).reduce((n, c) => n + c.seats, 0)} seats</span><span className="num min-w-[84px] text-right font-bold text-white">{inr(t.seats)}</span></li>}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          {canAlerts && (
            <Panel title="Needs attention" pad={false} className={critical ? "!border-alert/40" : ""} action={<span className="flex items-center gap-2">{critical > 0 && <span className="chip chip-alert">{critical} critical</span>}<Link href="/admin/alerts" className="btn btn-ghost btn-sm">All</Link></span>}>
              {alError && !al ? <div className="p-5"><Problem error={alError} onRetry={alReload} compact /></div>
                : !al ? <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
                : alerts.length === 0 ? <p className="px-6 py-8 text-center text-sm text-muted">All clear. Delays, full flights, gate refusals and payment problems show up here.</p>
                : <ul className="divide-y divide-line">{alerts.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-start gap-3.5 px-5 py-4">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl [&>svg]:h-[18px] [&>svg]:w-[18px] ${TONE[a.severity].box}`}>{TONE[a.severity].icon}</span>
                    <span className="min-w-0 flex-1"><span className="block font-bold leading-snug text-white">{a.title}</span><span className="mt-0.5 block text-[13px] text-muted">{a.detail}{a.at && ` · ${when(a.at)}`}</span></span>
                    <Link href={a.href} className="btn btn-quiet btn-sm shrink-0">{a.severity === "info" ? "View" : "Review"}</Link>
                  </li>
                ))}{alerts.length > 6 && <li className="px-5 py-3 text-center text-sm"><Link href="/admin/alerts" className="font-bold text-sky-signal">{alerts.length - 6} more</Link></li>}</ul>}
            </Panel>
          )}
          <Panel title="Face check-in" sub="Booked travellers set up for face boarding">
            {!t ? <div className="skeleton h-24" /> : (
              <div className="flex items-center gap-5">
                <FaceRing done={t.checkins.digiyatra} total={t.passengers} />
                <p className="text-sm leading-relaxed text-muted">{!t.passengers ? "No travellers are booked yet, so there's nothing to count." : t.checkins.digiyatra === 0 ? `Nobody booked has set up face check-in yet.${d?.departures[0] ? ` The first flight leaves ${formatDate(d.departures[0].travelDate, { weekday: "short", day: "numeric", month: "short" })}.` : ""}` : `${Math.round((t.checkins.digiyatra / t.passengers) * 100)}% of booked travellers can board with their face. ${t.checkins.boarded} have boarded.`}</p>
              </div>
            )}
            {hasAdminPermission(role, "checkin") && <Link href="/admin/checkin" className="btn btn-quiet mt-5 w-full">Open check-in desk</Link>}
          </Panel>
        </div>
      </div>

      <Panel title="Latest bookings" className="mt-6" pad={false} action={hasAdminPermission(role, "bookings") && <Link href="/admin/bookings" className="btn btn-ghost btn-sm">All bookings <ArrowRight /></Link>}>
        <Table rows={d?.recent} error={error} onRetry={reload} rowKey={(r: Record<string, string>) => r.id} empty="No bookings yet" emptyHint="They appear here as soon as someone pays." columns={[
          { head: "PNR", cell: (r) => <span className="font-board font-bold text-accent">{r.pnr ?? "—"}</span> },
          { head: "Passenger", cell: (r) => <span className="font-semibold text-ink">{r.name}{Number(r.pax) > 1 && <span className="text-muted"> +{Number(r.pax) - 1}</span>}</span> },
          { head: "Route", cell: (r) => <span className="font-board">{r.route}</span> }, { head: "Booked", cell: (r) => when(r.at) }, { head: "Status", cell: (r) => <Status s={r.status} /> }, { head: "Paid", right: true, cell: (r) => <span className="font-bold text-ink">{inr(Number(r.amount))}</span> },
        ]} />
      </Panel>
    </AdminPage>
  )
}
