"use client"

import { useState } from "react"
import Link from "next/link"
import { AdminPage, Panel, Problem } from "@/components/admin/ui"
import { Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"

const LEVELS = [{ v: 0.42, t: "Strict", d: "Fewest wrong matches. Glasses, a new beard or poor light may need a second try." }, { v: 0.5, t: "Balanced", d: "Recommended for most gates." }, { v: 0.56, t: "Lenient", d: "Fewer repeat scans, but people who look alike are more likely to pass." }]
export default function SettingsPage() {
  const { data, error, reload } = useAdminData("/api/admin/settings")
  const [pick, setPick] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  const saved: number | undefined = data?.settings.faceMatchDistance
  const value = pick ?? saved
  const save = async () => { setBusy(true); try { await adminFetch("/api/admin/settings", { method: "PUT", body: { faceMatchDistance: value } }); setMsg({ tone: "clear", text: "Saved. Every gate uses it within 10 seconds." }); setPick(null); reload() } catch (e) { setMsg({ tone: "alert", text: (e as Error).message }) } finally { setBusy(false) } }
  return (
    <AdminPage title="Settings">
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}{error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title="Face matching at the gate" sub="How close a face must be to the saved pattern to open the gate">
          <fieldset className="space-y-2.5"><legend className="sr-only">Match strictness</legend>{LEVELS.map((l) => <label key={l.v} className={`flex cursor-pointer items-start gap-4 rounded-control border p-4 transition-colors ${value === l.v ? "border-amber-glow bg-raised" : "border-line hover:border-line-strong"}`}><input type="radio" name="lvl" checked={value === l.v} onChange={() => setPick(l.v)} className="mt-0.5 h-5 w-5 accent-amber-400" /><span><span className="block font-bold text-ink">{l.t}</span><span className="text-sm text-muted">{l.d}</span></span></label>)}</fieldset>
          <button disabled={busy || pick === null || pick === saved} onClick={save} className="btn btn-primary mt-5">{busy && <Spinner />} Save</button>
        </Panel>
        <div className="space-y-5">
        <Panel title="Face data"><p className="text-sm leading-relaxed text-slate-300">Staff can never see face data. Only an encrypted pattern is stored, and it&apos;s erased the moment someone boards, cancels or deletes it.</p></Panel>
        <Panel title="Fare limits"><p className="text-sm leading-relaxed text-slate-300">The lowest and highest fare every flight can reach are set on the Pricing page, next to the live fare board.</p><Link href="/admin/pricing" className="btn btn-quiet btn-sm mt-4">Open Pricing</Link></Panel>
        </div>
      </div>
    </AdminPage>
  )
}
