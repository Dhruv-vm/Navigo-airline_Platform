"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, CircleAlert } from "lucide-react"
import Shell from "@/components/shell"
import { Loading } from "@/components/ui/kit"
import { formatDate, formatTime } from "@/lib/flight-utils"

// Where a phone camera lands after reading a pass. It only shows the pass; it never boards anyone.
function PassStatus() {
  const token = useSearchParams().get("token") ?? ""
  const [r, setR] = useState<{ status: string; reason: string; clearance: Record<string, string> | null } | null>(null)
  useEffect(() => {
    fetch(`/api/gate/verify?token=${encodeURIComponent(token)}`).then((x) => x.json()).then(setR)
      .catch(() => setR({ status: "DENIED", reason: "This pass couldn't be checked. Please try again.", clearance: null }))
  }, [token])
  const ok = r?.status === "VALID", c = r?.clearance
  return (
    <Shell width="max-w-xl">
      {!r ? <Loading label="Checking pass" /> : (
        <div className="panel p-6 sm:p-8">
          <div className="flex items-start gap-4">
            {ok ? <CheckCircle2 className="h-8 w-8 shrink-0 text-clear" /> : <CircleAlert className="h-8 w-8 shrink-0 text-alert" />}
            <div><h1 className="text-2xl font-extrabold text-white">{ok ? "Valid boarding pass" : "This pass can't be used"}</h1><p className="mt-1 text-[15px] text-muted">{r.reason}</p></div>
          </div>
          {c && (
            <dl className="mt-6 grid grid-cols-2 gap-5 border-t border-line pt-6">
              {[["Traveller", c.passengerName], ["Seat", c.seat], ["Flight", c.flightNumber], ["Gate", c.gate], ["Route", c.route], ["Departs", `${formatDate(c.travelDate, { day: "numeric", month: "short" })}, ${formatTime(c.departureTime)}`]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="font-bold text-white">{v}</dd></div>)}
            </dl>
          )}
          <div className="mt-7 flex flex-wrap gap-3">{ok ? <Link href={`/gate-scanner?token=${encodeURIComponent(token)}`} className="btn btn-primary">Open the boarding gate</Link> : <Link href="/check-in" className="btn btn-primary">Check in</Link>}</div>
        </div>
      )}
    </Shell>
  )
}
export default function Page() { return <Suspense fallback={<Loading label="Checking pass" />}><PassStatus /></Suspense> }
