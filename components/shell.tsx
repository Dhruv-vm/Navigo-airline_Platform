import type { ReactNode } from "react"
import Link from "next/link"
import Navbar from "@/components/navbar"
import Logo from "@/components/logo"
import SkyScene from "@/components/sky-scene"

/**
 * Background for every screen after the home page: the Navigo sky. By day a blue sky with sun and cumulus,
 * by night a moonlit cloud deck with city lights below. The scene sits behind the top of the page and
 * fades into the page colour, so content always reads on a calm surface.
 */
export const Backdrop = () => (
  <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-canvas">
    <div className="absolute inset-x-0 top-0 h-[600px]">
      <SkyScene seed={7} height={600} deck={230} puffs={3} orb={{ right: "10%", top: 0 }} className="page-sky" />
    </div>
  </div>
)

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1248px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo size={38} />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-muted">
          <Link className="py-1 hover:text-white" href="/">Book a flight</Link>
          <Link className="py-1 hover:text-white" href="/my-trips">My trips</Link>
          <Link className="py-1 hover:text-white" href="/check-in">Check-in</Link>
          <Link className="py-1 hover:text-white" href="/gate-scanner">Boarding gate</Link>
          <Link className="py-1 hover:text-white" href="/admin">Staff</Link>
        </nav>
      </div>
      <p className="mx-auto max-w-[1248px] px-4 pb-8 text-[13px] text-slate-500 sm:px-6">Navigo is a demonstration project. Payments run in test mode and no real tickets are issued.</p>
    </footer>
  )
}

export default function Shell({ children, width = "max-w-7xl", footer = true }: { children: ReactNode; width?: string; footer?: boolean }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Backdrop />
      <Navbar />
      {/* One container for every page, lined up with the navbar. Narrow pages keep the same left edge. */}
      <main className="mx-auto w-full max-w-[1248px] flex-1 px-4 pb-20 pt-[108px] sm:px-6"><div className={width === "max-w-7xl" ? "" : `mx-auto ${width}`}>{children}</div></main>
      {footer && <Footer />}
    </div>
  )
}

export function PageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h1>
        {children && <p className="mt-2 text-[15px] leading-relaxed text-muted">{children}</p>}
      </div>
      {action}
    </div>
  )
}
