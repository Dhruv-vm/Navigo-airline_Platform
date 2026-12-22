"use client"

import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Check, RotateCcw, ScanFace, X } from "lucide-react"
import Shell, { PageHeader } from "@/components/shell"
import FaceScan from "@/components/face-scan"
import QrReader from "@/components/qr-reader"
import { Loading, Notice } from "@/components/ui/kit"
import { formatDate, formatTime } from "@/lib/flight-utils"

type Clearance = { passengerName: string; pnr: string; flightNumber: string; route: string; seat: string; gate: string; travelDate: string; departureTime: string; faceVerified?: boolean }
type Result = { status: "ALLOWED" | "DENIED" | "FACE_REQUIRED"; code: string; reason: string; clearance: Clearance | null }

const Facts = ({ c }: { c: Clearance }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
    {[["Traveller", c.passengerName], ["Seat", c.seat], ["Gate", c.gate], ["Flight", c.flightNumber], ["Route", c.route], ["Departs", `${formatDate(c.travelDate, { day: "numeric", month: "short" })}, ${formatTime(c.departureTime)}`]].map(([k, v]) => (
      <div key={k} className="min-w-0"><dt className="text-[13px] text-muted">{k}</dt><dd className={`mt-0.5 font-bold text-white ${k === "Traveller" || k === "Departs" ? "" : "font-board"}`}>{v}</dd></div>
    ))}
  </dl>
)

function Gate() {
  const linked = useSearchParams().get("token")
  const [token, setToken] = useState<string | null>(null)
  const [manual, setManual] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const opened = useRef(false)

  const verify = useCallback(async (t: string, descriptor?: number[]) => {
    setBusy(true); setError(null); setToken(t)
    try {
      const res = await fetch("/api/gate/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t, descriptor }) })
      setResult(await res.json())
    } catch { setError("The gate is offline. Check the connection and scan again."); setToken(null) } finally { setBusy(false) }
  }, [])
  const reset = () => { setToken(null); setResult(null); setManual(""); setError(null) }
  useEffect(() => { if (linked && !opened.current) { opened.current = true; void Promise.resolve().then(() => verify(linked)) } }, [linked, verify])

  const allowed = result?.status === "ALLOWED"
  return (
    <Shell width="max-w-3xl">
      <PageHeader title="Boarding gate">Scan the QR on a Navigo pass. Face passes also need a quick look at the camera.</PageHeader>
      {error && <div className="mb-5"><Notice>{error}</Notice></div>}
      {busy ? <div className="panel"><Loading label={result ? "Matching face" : "Checking pass"} /></div> : !result ? (
        <div className="panel p-5 sm:p-8">
          <QrReader onRead={verify} />
          <form onSubmit={(e) => { e.preventDefault(); if (manual.trim()) void verify(manual.trim()) }} className="mt-5 flex gap-3 border-t border-line pt-5">
            <input aria-label="Pass code" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or paste the pass link or code" className="input font-board !text-sm" />
            <button className="btn btn-quiet">Check</button>
          </form>
        </div>
      ) : result.status === "FACE_REQUIRED" ? (
        <div className="panel p-5 sm:p-8">
          <Notice tone="clear">Pass is valid. Now look at the camera, {result.clearance!.passengerName}.</Notice>
          <div className="mt-6"><FaceScan autoStart onComplete={(d) => verify(token!, d)} /></div>
          <button onClick={reset} className="btn btn-ghost mx-auto mt-2 flex">Cancel</button>
        </div>
      ) : (
        <div role="status" className={`overflow-hidden rounded-[28px] border ${allowed ? "border-clear/50 bg-clear/[0.08]" : "border-alert/50 bg-alert/[0.08]"}`}>
          <div className="flex items-center gap-5 p-6 sm:p-8">
            <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-full ${allowed ? "bg-clear" : "bg-alert"} text-on-fill`}>{allowed ? <Check className="h-9 w-9" strokeWidth={3} /> : <X className="h-9 w-9" strokeWidth={3} />}</span>
            <div><h2 className="text-2xl font-extrabold text-white sm:text-3xl">{allowed ? "Welcome aboard" : "Please wait"}</h2><p className="mt-1 text-[15px] text-slate-200">{result.reason}</p></div>
          </div>
          {result.clearance && <div className="border-t border-line bg-canvas/40 p-6 sm:p-8"><Facts c={result.clearance} /></div>}
          <div className="flex flex-wrap gap-3 border-t border-line p-5 sm:px-8">
            {result.code === "FACE_MISMATCH" || result.code === "FACE_UNREADABLE" ? <button onClick={() => verify(token!)} className="btn btn-primary"><ScanFace /> Scan face again</button> : null}
            <button onClick={reset} className={`btn ${allowed ? "btn-primary" : "btn-quiet"}`}><RotateCcw /> Next traveller</button>
          </div>
        </div>
      )}
    </Shell>
  )
}

export default function GateScannerPage() {
  return <Suspense fallback={<Loading label="Opening the gate" />}><Gate /></Suspense>
}
