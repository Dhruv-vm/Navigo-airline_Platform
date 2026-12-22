"use client"

import { useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { ArrowRight, Download, ScanFace } from "lucide-react"
import { LogoMark } from "@/components/logo"
import { Spinner } from "@/components/ui/kit"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime } from "@/lib/flight-utils"

export type IssuedPass = {
  qrToken: string; method: "digiyatra" | "desk"
  details: { pnr: string; passengerName: string; flightNumber: string; airline: string; origin: string; destination: string; travelDate: string; departureTime: string; seatNumber: string; gate: string }
}
const Item = ({ k, v, big }: { k: string; v: string; big?: boolean }) => (
  <div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{k}</dt><dd className={`font-board truncate font-bold text-[#0a1424] ${big ? "text-2xl" : "text-[15px]"}`}>{v}</dd></div>
)

export default function FacePass({ pass }: { pass: IssuedPass }) {
  const card = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const d = pass.details
  const save = async () => {
    setBusy(true)
    try {
      const { default: html2canvas } = await import("html2canvas-pro")
      const canvas = await html2canvas(card.current!, { scale: 2, backgroundColor: "#ffffff" })
      const a = document.createElement("a")
      a.href = canvas.toDataURL("image/png")
      a.download = `navigo-pass-${d.pnr}-${d.seatNumber}.png`
      a.click()
    } finally { setBusy(false) }
  }
  return (
    <div className="mx-auto w-full max-w-[400px]">
      <div ref={card} className="overflow-hidden rounded-[26px] bg-[#fff] text-[#0a1424]">
        <div className="flex items-center justify-between bg-[#0a1424] px-6 py-4 text-white">
          <span className="flex items-center gap-2.5"><LogoMark size={34} /><span className="font-brand text-sm font-extrabold">NAVIGO</span></span>
          <span className="flex items-center gap-1.5 text-[13px] font-bold text-accent"><ScanFace className="h-4 w-4" />{pass.method === "digiyatra" ? "Face pass" : "Desk pass"}</span>
        </div>
        <div className="px-6 pt-5">
          <div className="flex items-center justify-between">
            <div><p className="font-board text-4xl font-extrabold">{d.origin}</p><p className="text-[13px] font-semibold text-slate-500">{cityName(d.origin)}</p></div>
            <ArrowRight className="h-6 w-6 text-slate-400" />
            <div className="text-right"><p className="font-board text-4xl font-extrabold">{d.destination}</p><p className="text-[13px] font-semibold text-slate-500">{cityName(d.destination)}</p></div>
          </div>
          <p className="mt-5 truncate text-lg font-extrabold">{d.passengerName}</p>
          <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3"><Item k="Seat" v={d.seatNumber} big /><Item k="Gate" v={d.gate} big /><Item k="Departs" v={formatTime(d.departureTime)} /><Item k="Flight" v={d.flightNumber} /><Item k="Date" v={formatDate(d.travelDate, { day: "numeric", month: "short" })} /><Item k="PNR" v={d.pnr} /></dl>
        </div>
        <div className="mx-6 my-5 border-t-2 border-dashed border-slate-300" />
        <div className="flex flex-col items-center gap-3 px-6 pb-6">
          <QRCodeSVG value={`${window.location.origin}/gate/verify?token=${encodeURIComponent(pass.qrToken)}`} size={196} level="M" marginSize={1} bgColor="#ffffff" fgColor="#020617" />
          <p className="text-center text-[13px] font-semibold text-slate-600">{pass.method === "digiyatra" ? "Scan this at the gate, then look at the camera." : "Scan this at the gate to board."}</p>
        </div>
      </div>
      <button onClick={save} disabled={busy} className="btn btn-quiet mt-4 w-full">{busy ? <Spinner /> : <Download />} Save pass to this device</button>
    </div>
  )
}
