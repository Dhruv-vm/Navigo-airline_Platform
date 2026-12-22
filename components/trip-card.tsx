"use client"

import Link from "next/link"
import { ArrowRight, ReceiptText, ScanFace, Ticket } from "lucide-react"
import { AirlineLogo } from "@/components/ui/kit"
import { cityName } from "@/lib/airports"
import { formatDate, formatTime } from "@/lib/flight-utils"
import { isUpcoming, type Trip } from "@/lib/use-trips"

const FLIGHT: Record<string, [string, string]> = {
  CHECK_IN_OPEN: ["Check-in open", "chip-sky"], BOARDING: ["Boarding", "chip-clear"], DELAYED: ["Delayed", "chip-amber"],
  DEPARTED: ["Departed", ""], LANDED: ["Landed", ""], CANCELLED: ["Flight cancelled", "chip-alert"],
}

export default function TripCard({ trip, onPass, onDetails }: { trip: Trip; onPass: () => void; onDetails: () => void }) {
  const upcoming = isUpcoming(trip)
  const dead = ["cancelled", "refunded"].includes(trip.status)
  return (
    <article className="panel overflow-hidden">
      <div className="divide-y divide-line">
        {trip.legs.map((l) => {
          const st = !dead && l.operationalStatus ? FLIGHT[l.operationalStatus] : undefined
          const seats = trip.seats.filter((s) => s.flightInstanceId === l.flightInstanceId).map((s) => s.seatNumber)
          return (
            <div key={l.flightInstanceId} className={`grid items-center gap-x-6 gap-y-4 p-5 sm:grid-cols-[auto_1fr_auto] ${dead ? "opacity-60" : ""}`}>
              <AirlineLogo airline={l.airline} size={44} />
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-x-2.5 text-lg font-bold text-white">{cityName(l.origin)} <ArrowRight className="h-4 w-4 text-sky-signal" /> {cityName(l.destination)} {st && <span className={`chip ${st[1]}`}>{st[0]}</span>}</h3>
                <p className="mt-0.5 text-sm text-muted">{formatDate(l.travelDate, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, {formatTime(l.departureTime)} on {l.airline} <span className="font-board">{l.flightNumber}</span></p>
              </div>
              <dl className="flex gap-7">
                <div><dt className="text-[13px] text-muted">Seats</dt><dd className="font-board font-bold text-ink">{seats.join(", ") || "—"}</dd></div>
                <div><dt className="text-[13px] text-muted">Gate</dt><dd className="font-board font-bold text-ink">{l.gate ?? "TBA"}</dd></div>
              </dl>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line bg-canvas/35 px-5 py-3.5">
        <p className="mr-auto text-sm text-muted">PNR <span className="font-board text-[15px] font-bold tracking-wider text-accent">{trip.pnr}</span></p>
        {dead ? <span className="chip chip-alert">{trip.status === "refunded" ? "Refunded" : "Cancelled"}</span> : (
          <>
            {upcoming && <Link href={`/check-in?pnr=${trip.pnr}`} className="btn btn-primary btn-sm"><ScanFace /> Check in</Link>}
            <button onClick={onPass} className="btn btn-quiet btn-sm"><Ticket /> Boarding pass</button>
          </>
        )}
        <button onClick={onDetails} className="btn btn-ghost btn-sm"><ReceiptText /> Details</button>
      </div>
    </article>
  )
}
