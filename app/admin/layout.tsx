"use client"

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Armchair, BadgeIndianRupee, Bell, CalendarDays, DoorOpen, Gauge, History, LayoutDashboard, LogOut, Luggage, Menu, Plane, ScanFace, Search, Settings, Ticket, Users, X } from "lucide-react"
import SkyScene from "@/components/sky-scene"
import Logo from "@/components/logo"
import ThemeToggle from "@/components/theme-toggle"
import { Loading, Spinner } from "@/components/ui/kit"
import { adminFetch, clearAdminSession, getAdminSession, useAdminData } from "@/lib/admin-client"
import { ADMIN_ROLES_META, hasAdminPermission, type AdminModule } from "@/lib/admin-roles"
import { formatDate } from "@/lib/flight-utils"

const NAV: { group: string; items: { id: AdminModule; label: string; href: string; icon: typeof Plane }[] }[] = [
  { group: "Today", items: [
    { id: "overview", label: "Overview", href: "/admin", icon: LayoutDashboard },
    { id: "gates", label: "Gates", href: "/admin/gates", icon: DoorOpen },
    { id: "checkin", label: "Check-in", href: "/admin/checkin", icon: ScanFace },
    { id: "alerts", label: "Alerts", href: "/admin/alerts", icon: Bell },
  ] },
  { group: "Flights", items: [
    { id: "flights", label: "Flights", href: "/admin/flights", icon: Plane },
    { id: "instances", label: "Schedule", href: "/admin/flights/instances", icon: CalendarDays },
    { id: "seats", label: "Seats", href: "/admin/seats", icon: Armchair },
    { id: "pricing", label: "Pricing", href: "/admin/pricing", icon: Gauge },
  ] },
  { group: "Customers", items: [
    { id: "bookings", label: "Bookings", href: "/admin/bookings", icon: Ticket },
    { id: "passengers", label: "Passengers", href: "/admin/passengers", icon: Users },
    { id: "addons", label: "Add-ons", href: "/admin/addons", icon: Luggage },
    { id: "revenue", label: "Revenue", href: "/admin/revenue", icon: BadgeIndianRupee },
  ] },
  { group: "System", items: [
    { id: "settings", label: "Settings", href: "/admin/settings", icon: Settings },
    { id: "audit-logs", label: "Activity log", href: "/admin/audit-logs", icon: History },
  ] },
]

type Hit = { key: string; title: string; sub: string; href: string }
function CommandSearch({ open, onClose, links }: { open: boolean; onClose: () => void; links: Hit[] }) {
  const router = useRouter()
  const [q, setQ] = useState("")
  const [found, setFound] = useState<{ q: string; hits: Hit[] }>({ q: "", hits: [] })
  const [at, setAt] = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) ref.current?.focus() }, [open])
  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) return
    const t = setTimeout(async () => {
      try {
        const d = await adminFetch(`/api/admin/bookings?q=${encodeURIComponent(term)}`)
        setFound({ q: term, hits: d.bookings.slice(0, 6).map((b: { id: string; pnr: string; passengers: { name: string }[]; legs: { origin: string; destination: string; travelDate: string }[] }) => ({ key: b.id, title: `${b.pnr}  ${b.passengers[0]?.name ?? ""}`, sub: b.legs[0] ? `${b.legs[0].origin} → ${b.legs[0].destination}, ${formatDate(b.legs[0].travelDate)}` : "", href: `/admin/bookings?q=${b.pnr}` })) })
      } catch { setFound({ q: term, hits: [] }) }
    }, 220)
    return () => clearTimeout(t)
  }, [q])
  if (!open) return null
  const term = q.trim().toLowerCase()
  const pages = links.filter((l) => !term || l.title.toLowerCase().includes(term))
  const hits = [...(found.q === q.trim() && term.length > 1 ? found.hits : []), ...pages]
  const go = (h?: Hit) => { if (h) { onClose(); router.push(h.href) } }
  return (
    <div className="fixed inset-0 z-[90] flex justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-[#01030c]/80 backdrop-blur-sm" onClick={onClose} />
      <div className="dropdown-animate-in relative h-fit w-full max-w-xl overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[var(--pop-shadow)]">
        <div className="flex items-center gap-3 border-b border-line px-4"><Search className="h-5 w-5 text-muted" />
          <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(hits.length - 1, a + 1)) } if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)) } if (e.key === "Enter") go(hits[at]); if (e.key === "Escape") onClose() }} placeholder="PNR, passenger name or page" className="min-h-14 flex-1 bg-transparent text-base text-white outline-none placeholder:text-slate-500" />
          {term.length > 1 && found.q !== q.trim() && <Spinner className="h-4 w-4 text-muted" />}</div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">{hits.map((h, i) => <li key={h.key}><button onMouseEnter={() => setAt(i)} onClick={() => go(h)} className={`flex w-full items-center justify-between gap-4 rounded-[10px] px-3 py-2.5 text-left ${i === at ? "bg-white/[0.08]" : ""}`}><span className="truncate font-semibold text-ink">{h.title}</span><span className="shrink-0 text-sm text-muted">{h.sub}</span></button></li>)}{!hits.length && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{q}”.</li>}</ul>
      </div>
    </div>
  )
}

/** Small live India-time chip in the header. */
function LiveClock() {
  const [t, setT] = useState("")
  useEffect(() => {
    const tick = () => setT(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }))
    const f = setTimeout(tick, 0); const i = setInterval(tick, 15_000)
    return () => { clearTimeout(f); clearInterval(i) }
  }, [])
  return <span className="hidden items-center gap-2 rounded-full border border-clear/30 bg-clear/10 px-3 py-1.5 text-[13px] font-bold text-clear sm:flex"><span className="h-2 w-2 animate-pulse rounded-full bg-clear" />Live · IST <span className="num">{t || "--:--"}</span></span>
}

const never = () => () => {}
let snapshot = ""
const readSession = () => { const s = getAdminSession(); const j = s ? JSON.stringify(s) : "none"; if (j !== snapshot) snapshot = j; return snapshot }

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const raw = useSyncExternalStore(never, readSession, () => "")
  const session = raw && raw !== "none" ? (JSON.parse(raw) as NonNullable<ReturnType<typeof getAdminSession>>) : null
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)
  const login = pathname === "/admin/login"
  const { data: alerts } = useAdminData<{ alerts: { severity: string }[] }>(session && !login && hasAdminPermission(session.role, "alerts") ? "/api/admin/alerts" : null, 60_000)

  useEffect(() => { if (raw === "none" && !login) router.replace("/admin/login") }, [raw, login, router])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((v) => !v) } }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  if (login) return <>{children}</>
  if (!session) return <Loading label="Checking your sign-in" />

  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => hasAdminPermission(session.role, i.id)) })).filter((g) => g.items.length)
  const all = nav.flatMap((g) => g.items)
  const current = [...all].sort((a, b) => b.href.length - a.href.length).find((i) => (i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href)))
  const urgent = alerts?.alerts.filter((a) => a.severity !== "info").length ?? 0
  const signOut = () => { clearAdminSession(); window.location.replace("/admin/login") }

  return (
    <div className="relative isolate min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-canvas"><div className="absolute inset-x-0 top-0 h-[300px] [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]"><SkyScene seed={31} height={300} deck={60} puffs={1} orb={{ right: "3%", top: 74 }} className="admin-sky" /></div></div>
      {menu && <button aria-label="Close menu" onClick={() => setMenu(false)} className="fixed inset-0 z-40 bg-[#020617]/60 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-line bg-surface/80 backdrop-blur-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:w-auto lg:translate-x-0 ${menu ? "" : "max-lg:invisible max-lg:-translate-x-full"}`}>
        <div className="flex h-[84px] items-center justify-between px-5"><Link href="/admin" aria-label="Admin home" className="flex flex-col gap-1"><Logo size={34} tagline={false} /><span className="pl-0.5 text-[11px] font-bold tracking-wide text-muted">Operations console</span></Link><button onClick={() => setMenu(false)} aria-label="Close menu" className="btn btn-ghost btn-sm !px-2 lg:hidden"><X /></button></div>
        <nav aria-label="Admin" className="flex-1 space-y-3.5 overflow-y-auto px-3 py-2">
          {nav.map((g) => (
            <div key={g.group}><p className="mb-1 px-3 text-[13px] font-semibold text-slate-500">{g.group}</p>
              {g.items.map((i) => { const on = current?.id === i.id; return (
                <Link key={i.id} href={i.href} onClick={() => setMenu(false)} aria-current={on ? "page" : undefined} className={`relative flex min-h-[34px] items-center gap-3 rounded-[10px] max-lg:min-h-11 px-3 text-[15px] font-semibold transition-colors ${on ? "bg-amber-glow/15 text-ink" : "text-muted hover:bg-raised/70 hover:text-ink"}`}>
                  {on && <span className="absolute -left-3 inset-y-1.5 w-1 rounded-r bg-amber-glow shadow-[0_0_12px_#fbbf24]" />}<i.icon className={`h-[18px] w-[18px] ${on ? "text-accent" : ""}`} />{i.label}{i.id === "alerts" && urgent > 0 && <span className="num ml-auto rounded-full bg-alert px-2 text-xs font-extrabold leading-5 text-on-fill">{urgent}</span>}
                </Link>) })}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-glow text-[13px] font-extrabold text-[#1c1305]">{session.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span><span className="min-w-0"><span className="block truncate font-bold text-ink">{session.name}</span><span className="block text-[13px] text-muted">{ADMIN_ROLES_META[session.role].label}</span></span></div><button onClick={signOut} className="btn btn-quiet btn-sm mt-3 w-full"><LogOut /> Sign out</button></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-[68px] items-center gap-3 border-b border-line/60 bg-surface/40 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button onClick={() => setMenu(true)} aria-label="Open menu" className="btn btn-ghost !px-2.5 lg:hidden"><Menu className="!h-5 !w-5" /></button>
          {hasAdminPermission(session.role, "bookings") && <button onClick={() => setSearch(true)} className="flex min-h-10 w-full min-w-0 max-w-md items-center gap-2.5 rounded-control border border-line bg-surface px-3.5 text-left text-sm text-muted transition-colors hover:border-line-strong"><Search className="h-4 w-4" /><span className="flex-1 truncate">Search PNR or passenger</span><kbd className="font-sans text-xs max-sm:hidden">Ctrl K</kbd></button>}
          <span className="ml-auto flex shrink-0 items-center gap-1.5"><LiveClock /><ThemeToggle /><Link href="/" className="btn btn-ghost btn-sm max-sm:hidden">Passenger site</Link></span>
        </header>
        <main className="px-4 pb-16 pt-8 sm:px-6 lg:px-8">{children}</main>
      </div>
      {search && <CommandSearch open onClose={() => setSearch(false)} links={all.map((i) => ({ key: i.id, title: i.label, sub: "Page", href: i.href }))} />}
    </div>
  )
}
