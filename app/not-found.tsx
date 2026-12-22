import type { Metadata } from "next"
import Shell from "@/components/shell"
import NotFoundBoard from "@/components/not-found-board"

export const metadata: Metadata = { title: "Page not found", robots: { index: false } }

export default function NotFound() {
  return (
    <Shell>
      <NotFoundBoard />
    </Shell>
  )
}
