"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { ChevronDown, LogOut, Menu, MessageCircle, ScanFace, Ticket, X, LayoutDashboard, UserRound } from "lucide-react"
import Logo from "@/components/logo"
import ThemeToggle from "@/components/theme-toggle"
import { logout, useSession } from "@/lib/session"

const LINKS = [
  { href: "/", label: "Book" },
  { href: "/my-trips", label: "Trips" },
  { href: "/check-in", label: "Check-in" },
]
const openBot = () => window.dispatchEvent(new CustomEvent("open_navibot"))

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const { status, user } = useSession()
  const [menu, setMenu] = useState(false)
  const [profile, setProfile] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8)
      const max = document.documentElement.scrollHeight - innerHeight
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!profileRef.current?.contains(e.target as Node)) setProfile(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setProfile(false); setMenu(false) } }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey) }
  }, [])

  const active = (href: string) => (href === "/" ? pathname === "/" || pathname === "/flights" || pathname.startsWith("/checkout") : pathname.startsWith(href) || (href === "/my-trips" && pathname.startsWith("/dashboard")))
  const initials = user?.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")
  const signOut = () => { logout(); setProfile(false); setMenu(false); router.push("/") }

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-2 pt-2 sm:px-4 sm:pt-3 min-[1280px]:px-0">
      <nav aria-label="Main"
        className={`relative mx-auto grid h-[64px] max-w-[1248px] grid-cols-[1fr_auto] items-center gap-4 rounded-[22px] border border-line bg-surface/75 px-3 lg:px-6 backdrop-blur-xl backdrop-saturate-150 transition-shadow duration-300 sm:px-4 lg:grid-cols-[1fr_auto_1fr] ${scrolled || menu ? "shadow-[var(--pop-shadow)]" : "shadow-[var(--panel-shadow)]"}`}>
        <Link href="/" aria-label="Navigo home" className="group w-fit rounded-xl" onClick={() => setMenu(false)}>
          <span className="inline-block transition-transform duration-500 [transition-timing-function:var(--ease-spring)] group-hover:-rotate-6 group-hover:scale-105"><Logo size={36} tagline={false} /></span>
        </Link>

        <div className="hidden items-center lg:flex" onMouseLeave={() => setHover(null)}>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} onMouseEnter={() => setHover(l.href)}
              className={`relative rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${active(l.href) ? "text-white" : "text-muted hover:text-white"}`}>
              {hover === l.href && <motion.span layoutId="nav-hover" transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} className="absolute inset-0 -z-0 rounded-full bg-white/[0.07]" />}
              {active(l.href) && <motion.span layoutId="nav-active" transition={{ type: "spring", duration: 0.45, bounce: 0.2 }} className="absolute inset-0 -z-0 rounded-full bg-amber-glow/15 ring-1 ring-amber-glow/40" />}
              <span className="relative">{l.label}</span>
            </Link>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2">
          <button onClick={openBot} className="group relative hidden h-9 items-center gap-2 overflow-hidden rounded-full p-px text-[13px] font-bold text-ink sm:inline-flex">
            <span aria-hidden className="absolute inset-[-100%] animate-[spin_4s_linear_infinite] bg-[conic-gradient(from_0deg,#38bdf8,#fbbf24,#38bdf8)] opacity-70 transition-opacity group-hover:opacity-100" />
            <span className="relative flex h-full items-center gap-2 rounded-full bg-surface px-3.5"><MessageCircle className="h-4 w-4 text-sky-signal" /> Ask NaviBot</span>
          </button>
          <ThemeToggle />
          {status === "user" && user ? (
            <div ref={profileRef} className="relative">
              <button onClick={() => setProfile((v) => !v)} aria-expanded={profile} aria-label="Your account" className="flex min-h-11 items-center gap-2.5 rounded-full p-1 pr-2 transition-colors hover:bg-white/[0.06] sm:pr-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-glow text-[13px] font-extrabold text-[#10131c]">{initials}</span>
                <span className="hidden max-w-32 truncate text-sm font-semibold text-ink sm:block">{user.name.split(" ")[0]}</span>
                <ChevronDown className={`hidden h-4 w-4 text-muted transition-transform sm:block ${profile ? "rotate-180" : ""}`} />
              </button>
              {profile && (
                <div className="dropdown-animate-in absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-line-strong bg-surface p-1.5 shadow-[var(--pop-shadow)]">
                  <div className="px-3 py-2.5"><p className="truncate text-sm font-bold text-ink">{user.name}</p><p className="truncate text-[13px] text-muted">{user.email}</p></div>
                  <div className="my-1 border-t border-line" />
                  <Link href="/dashboard" onClick={() => setProfile(false)} className="btn btn-ghost btn-sm w-full !justify-start"><LayoutDashboard /> Overview</Link>
                  <Link href="/account" onClick={() => setProfile(false)} className="btn btn-ghost btn-sm w-full !justify-start"><UserRound /> Account</Link>
                  <Link href="/my-trips" onClick={() => setProfile(false)} className="btn btn-ghost btn-sm w-full !justify-start"><Ticket /> My trips</Link>
                  <Link href="/check-in" onClick={() => setProfile(false)} className="btn btn-ghost btn-sm w-full !justify-start"><ScanFace /> Face check-in</Link>
                  <button onClick={signOut} className="btn btn-ghost btn-sm w-full !justify-start"><LogOut /> Log out</button>
                </div>
              )}
            </div>
          ) : (
            <div className={`flex items-center gap-2 ${status === "loading" ? "invisible" : ""}`}>
              <Link href="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">Log in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Sign up</Link>
            </div>
          )}
          <button onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={menu ? "Close menu" : "Open menu"} className="btn btn-ghost !px-2.5 lg:hidden">{menu ? <X className="!h-5 !w-5" /> : <Menu className="!h-5 !w-5" />}</button>
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-x-5 bottom-0 h-[2px] origin-left rounded-full bg-gradient-to-r from-sky-signal via-runway to-amber-glow transition-opacity duration-300" style={{ transform: `scaleX(${progress})`, opacity: scrolled ? 0.9 : 0 }} />
      </nav>

      {menu && (
        <div className="dropdown-animate-in pop mx-auto mt-2 max-w-[1248px] rounded-[22px] px-4 pb-6 pt-3 lg:hidden">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setMenu(false)} className={`flex min-h-12 items-center rounded-control px-3 text-lg font-bold ${active(l.href) ? "bg-white/[0.06] text-accent" : "text-ink"}`}>{l.label}</Link>
          ))}
          <button onClick={() => { setMenu(false); openBot() }} className="flex min-h-12 w-full items-center rounded-control px-3 text-lg font-bold text-ink">Ask NaviBot</button>
          {status === "guest" && <Link href="/login" onClick={() => setMenu(false)} className="btn btn-quiet mt-3 w-full">Log in</Link>}
          {status === "user" && <button onClick={signOut} className="btn btn-quiet mt-3 w-full"><LogOut /> Log out</button>}
        </div>
      )}
    </header>
  )
}
