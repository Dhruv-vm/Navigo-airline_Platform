"use client"

import Link from "next/link"
import { useEffect } from "react"
import { PlaneTakeoff, RotateCcw } from "lucide-react"
import Shell from "@/components/shell"
import StatusBoard from "@/components/status-board"

/** Any crash inside a page lands here, inside the normal navbar and sky, instead of a raw error screen. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Page error", error.digest ?? "") }, [error])
  return (
    <Shell>
      <StatusBoard
        code="500"
        chip="Delayed"
        title="Something went wrong on our side"
        body={<>This page hit a problem. Your bookings and payments are safe. Try again, or head back to booking.{error.digest && <span className="mt-2 block font-board text-[12px]">Reference {error.digest}</span>}</>}
        actions={<>
          <button type="button" onClick={reset} className="pill-cta flex min-h-11 items-center gap-2 rounded-full px-5 text-[14px]"><RotateCcw className="h-4 w-4" /> Try again</button>
          <Link href="/" className="btn btn-quiet"><PlaneTakeoff /> Back to booking</Link>
        </>}
      />
    </Shell>
  )
}
