"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { PlaneTakeoff } from "lucide-react"
import { Flap } from "@/components/auth-shell"

/** Shared departures-board card for error and empty states (404, crash). */
export default function StatusBoard({ code, chip, title, body, actions }: { code: string; chip: string; title: string; body: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <section className="panel rise p-6 text-center sm:p-9" role="alert">
        <div className="flex items-center justify-between gap-3 text-left">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-muted"><PlaneTakeoff className="h-4 w-4 text-accent" /> Departures</p>
          <span className="chip chip-amber">{chip}</span>
        </div>
        <div aria-hidden className="mt-6 flex justify-center gap-2 sm:gap-3">
          {code.split("").map((d, i) => (
            <span key={i} className="flip-tile flex h-24 w-20 items-center justify-center rounded-2xl font-board text-6xl font-extrabold sm:h-32 sm:w-28 sm:text-8xl">
              <Flap text={d} delay={200 + i * 180} className="!text-[#ffc14d]" />
            </span>
          ))}
        </div>
        <h1 className="mt-7 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{title}</h1>
        <div className="mx-auto mt-2 max-w-md text-[15px] text-muted">{body}</div>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {actions ?? <Link href="/" className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><PlaneTakeoff className="h-4 w-4" /> Back to booking</Link>}
        </div>
      </section>
    </div>
  )
}
