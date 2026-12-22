"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { Download, ScanFace } from "lucide-react"
import { BoardingPassCard } from "@/app/checkout/payment/BoardingPassCard"
import { exportPassesToPdf } from "@/app/checkout/payment/pdfExport"
import { airlineLogoSrc, Modal, Notice, Spinner } from "@/components/ui/kit"
import { dateIST, formatDate, formatTime } from "@/lib/flight-utils"

export type ModalBooking = {
  id: string; pnr?: string; status: string; totalPrice?: number; paidAmount?: number; paymentMethod?: string; paidAt?: string
  travelDate: string | null
  legs: { legLabel: "Departure" | "Return" | null; flightInstanceId: string; flightNumber?: string; airline: string; origin: string; destination: string; travelDate: string; departureTime?: string; arrivalTime?: string; aircraft?: string; gate?: string; operationalStatus?: string }[]
  passengers: { id: string; name: string; isPrimary?: boolean; type?: string }[]
  seats: { flightInstanceId: string; passengerId: string; seatNumber: string }[]
}

export default function BoardingPassModal({ booking, isOpen, onClose, gateMap = {} }: { booking: ModalBooking | null; isOpen: boolean; onClose: () => void; gateMap?: Record<string, string> }) {
  const [at, setAt] = useState<{ id: string; i: number }>({ id: "", i: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const cards = useRef<Record<string, HTMLDivElement | null>>({})
  const i = booking && at.id === booking.id ? at.i : 0
  const pnr = booking?.pnr ?? ""
  const passes = booking?.legs.flatMap((l) => booking.passengers.map((p) => ({
    key: `${l.flightInstanceId}-${p.id}`,
    props: {
      pnr, passengerName: p.name, airline: l.airline, logoSrc: airlineLogoSrc(l.airline), origin: l.origin, destination: l.destination,
      dateLabel: formatDate(l.travelDate, { day: "numeric", month: "short" }), timeLabel: formatTime(l.departureTime), gate: gateMap[l.flightInstanceId] ?? "TBA",
      flightNumber: l.flightNumber ?? "", legLabel: l.legLabel ?? undefined, expired: l.travelDate < dateIST(),
      seat: p.type === "infant" ? "LAP" : booking.seats.find((s) => s.flightInstanceId === l.flightInstanceId && s.passengerId === p.id)?.seatNumber,
    },
  }))) ?? []
  const current = passes[i]

  const pdf = async () => {
    setBusy(true); setError(false)
    try {
      await exportPassesToPdf(passes.map((p) => cards.current[p.key]).filter((x): x is HTMLDivElement => !!x), `navigo-boarding-pass-${pnr}.pdf`)
    } catch { setError(true) } finally { setBusy(false) }
  }
  return (
    <Modal open={isOpen && !!current} onClose={onClose} title={`Boarding passes for ${pnr}`} width={900}
      footer={<><Link href={`/check-in?pnr=${pnr}`} className="btn btn-quiet"><ScanFace /> Check in with your face</Link><button onClick={pdf} disabled={busy} className="btn btn-primary">{busy ? <Spinner /> : <Download />} Download PDF{passes.length > 1 ? ` (${passes.length} passes)` : ""}</button></>}>
      {error && <div className="mb-4"><Notice>The PDF couldn&apos;t be created. Please try again.</Notice></div>}
      {passes.length > 1 && (
        <div role="tablist" aria-label="Passes" className="mb-5 flex flex-wrap gap-2">
          {passes.map((p, k) => <button key={p.key} role="tab" aria-selected={k === i} onClick={() => setAt({ id: booking!.id, i: k })} className={`btn btn-sm ${k === i ? "btn-primary" : "btn-quiet"}`}>{p.props.passengerName}, {p.props.origin} to {p.props.destination}</button>)}
        </div>
      )}
      {current && <div className="overflow-x-auto pb-2"><div className="min-w-[680px]"><BoardingPassCard key={current.key} {...current.props} /></div></div>}
      <div aria-hidden style={{ position: "fixed", top: 0, left: -99999, width: 820 }}>
        {isOpen && passes.map((p) => <div key={p.key} style={{ width: 820 }}><BoardingPassCard {...p.props} ref={(el) => { cards.current[p.key] = el }} /></div>)}
      </div>
    </Modal>
  )
}
