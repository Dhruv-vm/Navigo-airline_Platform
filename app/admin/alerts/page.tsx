"use client"

import Link from "next/link"
import { ArrowRight, CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"
import { AdminPage, Panel, Refresh, when, Problem } from "@/components/admin/ui"
import { Empty } from "@/components/ui/kit"
import { useAdminData } from "@/lib/admin-client"

type Alert = { id: string; severity: "critical" | "warning" | "info"; title: string; detail: string; href: string; at: string | null }
const ICON = { critical: <CircleAlert className="text-alert" />, warning: <TriangleAlert className="text-accent" />, info: <Info className="text-sky-signal" /> }

export default function Alerts() {
  const { data, error, reload } = useAdminData<{ alerts: Alert[] }>("/api/admin/alerts", 30_000)
  return (
    <AdminPage title="Alerts" sub="Worked out from live data. An alert goes away once its cause is fixed." action={<Refresh onClick={reload} />}>
      {error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      <Panel pad={false}>
        {!data ? !error && <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div> : !data.alerts.length ? <Empty icon={<CircleCheck className="text-clear" />} title="All clear">No delays, full flights or gate problems right now.</Empty> : (
          <ul className="divide-y divide-line">{data.alerts.map((a) => <li key={a.id}><Link href={a.href} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.03]"><span className="[&_svg]:h-[22px] [&_svg]:w-[22px]">{ICON[a.severity]}</span><span className="min-w-0 flex-1"><span className="block font-bold text-ink">{a.title}</span><span className="block text-sm text-muted">{a.detail}</span></span>{a.at && <span className="num text-[13px] text-muted max-sm:hidden">{when(a.at)}</span>}<ArrowRight className="h-4 w-4 text-muted" /></Link></li>)}</ul>
        )}
      </Panel>
    </AdminPage>
  )
}
