"use client"

import Link from "next/link"
import { useSyncExternalStore } from "react"
import { Headphones, Plane, PlaneTakeoff, Search, Ticket } from "lucide-react"
import { Barcode, Flap } from "@/components/auth-shell"

const ROWS = [
  { href: "/", icon: PlaneTakeoff, title: "Book a flight", note: "Live fares for every date", code: "HOME" },
  { href: "/my-trips", icon: Ticket, title: "My trips", note: "Boarding passes and seats", code: "TRIPS" },
  { href: "/check-in", icon: Search, title: "Check in", note: "Find a booking by PNR", code: "CHKIN" },
  { href: "/navibot", icon: Headphones, title: "Ask NaviBot", note: "Fares, bags and gates", code: "HELP" },
]

const noSubscribe = () => () => {}

/** 404 as a departures board: the page the visitor wanted is shown as a cancelled flight, with real routes onward. */
export default function NotFoundBoard() {
  // The server renders this page without the address that was asked for, so the path is read in the browser only.
  const path = useSyncExternalStore(noSubscribe, () => window.location.pathname, () => "")
  const shown = path.length > 28 ? `${path.slice(0, 27)}…` : path

  return (
    <div className="mx-auto max-w-3xl">
      <section className="panel rise relative overflow-hidden p-6 sm:p-9" aria-labelledby="nf-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-muted"><Plane className="h-4 w-4 text-accent" /> Departures</p>
          <span className="chip chip-amber">Flight cancelled</span>
        </div>

        <h1 id="nf-title" className="sr-only">Page not found (404)</h1>
        <div aria-hidden className="mt-6 flex justify-center gap-2 sm:gap-3">
          {"404".split("").map((d, i) => (
            <span key={i} className="flip-tile flex h-24 w-20 items-center justify-center rounded-2xl bg-[#0b1233] font-board text-6xl font-extrabold text-[#ffc14d] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.7)] sm:h-32 sm:w-28 sm:text-8xl">
              <Flap text={d} delay={200 + i * 180} className="!text-[#ffc14d]" />
            </span>
          ))}
        </div>

        <p className="mt-7 text-center text-2xl font-extrabold tracking-tight text-white sm:text-3xl">This gate doesn&apos;t exist</p>
        <p className="mx-auto mt-2 max-w-md text-center text-[15px] text-muted">
          {shown ? <>There&apos;s no page at <span className="font-board text-ink">{shown}</span>.</> : "There's no page here."} It may have moved, or the link has a typo. Pick a destination below.
        </p>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/" className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><PlaneTakeoff className="h-4 w-4" /> Back to booking</Link>
          <button type="button" onClick={() => history.back()} className="btn btn-quiet">Go back</button>
        </div>

        <div className="mt-8 border-t border-dashed border-line pt-6">
          <div role="list" className="grid gap-2.5 sm:grid-cols-2">
            {ROWS.map(({ href, icon: Icon, title, note, code }) => (
              <Link role="listitem" key={href} href={href} className="group flex items-center gap-3.5 rounded-2xl border border-line bg-raised/50 px-4 py-3.5 transition-colors hover:border-accent/50 hover:bg-raised">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"><Icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-white">{title}</span>
                  <span className="block truncate text-[13px] text-muted">{note}</span>
                </span>
                <span className="font-board text-[12px] font-bold text-sky-signal opacity-80 group-hover:opacity-100">{code}</span>
              </Link>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between gap-4 text-muted">
            <span className="font-board text-[12px]">Gate 404</span>
            <Barcode seed={path || "404"} className="h-8 w-40 opacity-60" />
          </div>
        </div>
      </section>
    </div>
  )
}
