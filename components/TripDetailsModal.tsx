"use client"

import { Receipt, Ticket } from "lucide-react"
import { AirlineLogo, Modal } from "@/components/ui/kit"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime, inr } from "@/lib/flight-utils"
import type { Trip } from "@/lib/use-trips"
import ManageTrip from "@/components/manage-trip"
import { useState } from "react"

const METHOD: Record<string, string> = { card: "Card", upi: "UPI" }

export default function TripDetailsModal({ booking, isOpen, onClose, gateMap = {}, onOpenBoardingPass, onChanged }: { booking: Trip | null; isOpen: boolean; onClose: () => void; gateMap?: Record<string, string>; onOpenBoardingPass: () => void; onChanged?: () => void }) {
  const [note, setNote] = useState<string | null>(null)
  return (
    <Modal open={isOpen && !!booking} onClose={() => { setNote(null); onClose() }} title="Trip details" width={640} footer={booking && ["confirmed", "cancelled", "refunded"].includes(booking.status) && <div className="flex flex-wrap justify-end gap-2.5"><a href={`/api/bookings/${booking.id}/receipt`} target="_blank" rel="noopener" className="btn btn-quiet"><Receipt /> Receipt</a>{booking.status === "confirmed" && <button onClick={onOpenBoardingPass} className="btn btn-primary"><Ticket /> Boarding passes</button>}</div>}>
      {booking && (
        <div className="space-y-6">
          <p className="text-muted">PNR <span className="font-board ml-1 text-xl font-bold tracking-wider text-accent">{booking.pnr}</span></p>
          {booking.legs.map((l) => (
            <section key={l.flightInstanceId} className="rounded-2xl border border-line bg-canvas/40 p-5">
              <div className="flex items-center gap-3.5"><AirlineLogo airline={l.airline} /><div><h3 className="font-bold text-white">{cityName(l.origin)} to {cityName(l.destination)}</h3><p className="text-sm text-muted">{l.airline} <span className="font-board">{l.flightNumber}</span>, {l.aircraft}</p></div></div>
              <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">{[["Date", formatDate(l.travelDate)], ["Departs", formatTime(l.departureTime)], ["Arrives", formatTime(l.arrivalTime)], ["Gate", gateMap[l.flightInstanceId] ?? "TBA"]].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="num font-bold text-ink">{v}</dd></div>)}</dl>
              <ul className="mt-4 divide-y divide-line border-t border-line">{booking.passengers.map((p) => <li key={p.id} className="flex justify-between py-2.5 text-sm"><span className="text-ink">{p.name}</span><span className="text-muted">{p.type === "infant" ? <span className="font-semibold text-ink">On lap</span> : <>Seat <span className="font-board font-bold text-ink">{booking.seats.find((s) => s.passengerId === p.id && s.flightInstanceId === l.flightInstanceId)?.seatNumber ?? "—"}</span></>}</span></li>)}</ul>
            </section>
          ))}
          <div className="flex items-end justify-between border-t border-line pt-5"><p className="text-sm text-muted">Paid by {METHOD[booking.paymentMethod?.split(":")[0] ?? ""] ?? "card"}{booking.paidAt && ` on ${new Date(booking.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}</p><p className="num text-2xl font-extrabold text-white">{inr(booking.paidAmount ?? booking.totalPrice)}</p></div>
          {note && <p role="status" className="rounded-2xl bg-clear/10 px-4 py-3 text-sm font-semibold text-ink">{note}</p>}
          {booking.status === "confirmed" && <ManageTrip key={booking.id} trip={booking} onChanged={(m, closed) => { setNote(m); onChanged?.(); if (closed) setTimeout(onClose, 1800) }} />}
        </div>
      )}
    </Modal>
  )
}
