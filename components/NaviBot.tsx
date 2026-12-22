"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { Maximize2, RotateCcw, X } from "lucide-react"
import { LogoMark } from "@/components/logo"
import NaviBotChat, { resetChat } from "@/components/navibot-chat"

const HIDDEN = ["/admin", "/navibot", "/checkout", "/login", "/signup", "/forgot-password", "/reset-password", "/gate-scanner", "/gate"]
const NUDGE = "navigo:bot-nudged"

/** Floating assistant: a button in the corner that opens a chat panel. Also opens from anything that dispatches "open_navibot". */
export default function NaviBot() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState<string>()
  const [reset, setReset] = useState(0)
  const [nudge, setNudge] = useState(false)
  // On phones the button tucks into the right edge while you scroll down, so it never sits on content you're reading.
  const [tucked, setTucked] = useState(false)
  useEffect(() => {
    let last = window.scrollY, idle: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      const y = window.scrollY, atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 24
      setTucked(y > last && y > 80 && !atEnd)
      last = y
      clearTimeout(idle)
      idle = setTimeout(() => setTucked(false), 1400)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => { window.removeEventListener("scroll", onScroll); clearTimeout(idle) }
  }, [])
  const hidden = HIDDEN.some((p) => pathname === p || pathname.startsWith(`${p}/`))

  useEffect(() => {
    const show = (e: Event) => { setAsk((e as CustomEvent).detail?.query); setOpen(true); setNudge(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    window.addEventListener("open_navibot", show)
    window.addEventListener("keydown", esc)
    return () => { window.removeEventListener("open_navibot", show); window.removeEventListener("keydown", esc) }
  }, [])
  useEffect(() => {
    if (pathname !== "/") return
    try { if (localStorage.getItem(NUDGE)) return } catch { return }
    const t = setTimeout(() => setNudge(true), 4000)
    return () => clearTimeout(t)
  }, [pathname])
  const dismissNudge = () => { setNudge(false); try { localStorage.setItem(NUDGE, "1") } catch {} }

  if (hidden && !open) return null
  return (
    <>
      <AnimatePresence>
        {!open && !hidden && (
          <motion.div key="launcher" initial={{ opacity: 0, scale: 0.8, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8, y: 12 }} transition={{ type: "spring", duration: 0.45, bounce: 0.3 }}
            className="fixed bottom-[calc(20px+env(safe-area-inset-bottom))] right-4 z-[60] sm:right-6 lg:hidden [[data-bar]_&]:bottom-[104px]">
           <div className={`flex flex-col items-end gap-3 transition-[translate,opacity] duration-300 [transition-timing-function:var(--ease-out)] ${tucked && !nudge ? "translate-x-[calc(100%-4px)] opacity-70" : ""}`}>
            <AnimatePresence>
              {nudge && (
                <motion.div initial={{ opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.95 }} transition={{ type: "spring", duration: 0.4, bounce: 0.25 }} style={{ transformOrigin: "bottom right" }}
                  className="pop relative max-w-[250px] rounded-2xl rounded-br-md p-3.5 pr-9 text-[13px] leading-snug text-ink">
                  <button onClick={dismissNudge} aria-label="Dismiss" className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full text-muted hover:text-white"><X className="h-3.5 w-3.5" /></button>
                  <strong className="block text-[14px]">Need a hand?</strong>Ask me for fares, like <button onClick={() => { dismissNudge(); setAsk("Mumbai to Dubai next Friday"); setOpen(true) }} className="font-bold text-sky-signal underline-offset-2 hover:underline">“Mumbai to Dubai next Friday”</button>
                </motion.div>
              )}
            </AnimatePresence>
            <button onClick={() => { setOpen(true); dismissNudge() }} aria-label="Ask NaviBot"
              className={`group flex h-14 items-center rounded-full border border-line-strong bg-surface px-1.5 text-[15px] font-bold text-ink shadow-[var(--pop-shadow)] transition-transform hover:-translate-y-0.5 active:scale-95 ${pathname === "/" ? "gap-2.5 sm:pr-5" : ""}`}
              style={{ animation: "breathe 3.2s ease-in-out infinite" }}>
              <span className="relative"><LogoMark size={44} /><span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-surface bg-clear" /></span>
              <span className={pathname === "/" ? "max-sm:hidden" : "max-w-0 overflow-hidden whitespace-nowrap transition-[max-width,padding] duration-300 [transition-timing-function:var(--ease-out)] group-hover:max-w-[140px] group-hover:pl-2.5 group-hover:pr-3.5"}>Ask NaviBot</span>
            </button>
           </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <>
            <motion.button key="scrim" aria-label="Close NaviBot" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[69] bg-[#020617]/40 backdrop-blur-[2px] sm:hidden" />
            <motion.aside key="panel" aria-label="NaviBot" role="dialog"
              initial={{ opacity: 0, scale: 0.9, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, y: 20 }} transition={{ type: "spring", duration: 0.45, bounce: 0.18 }}
              style={{ transformOrigin: "bottom right" }}
              className="pop fixed inset-x-0 bottom-0 z-[70] flex h-[88dvh] flex-col overflow-hidden rounded-t-[28px] bg-canvas sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[700px] sm:max-h-[calc(100dvh-40px)] sm:w-[440px] sm:rounded-[28px]">
              <header className="relative flex items-center gap-3 overflow-hidden border-b border-line bg-surface px-4 py-3.5">
                <div aria-hidden className="absolute inset-0 opacity-70" style={{ background: "radial-gradient(120% 140% at 0% 0%, rgb(56 189 248 / 0.18), transparent 55%), radial-gradient(90% 120% at 100% 0%, rgb(251 191 36 / 0.14), transparent 60%)" }} />
                <span className="relative"><LogoMark size={40} /><span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-clear" /></span>
                <span className="relative min-w-0 flex-1"><span className="block text-[17px] font-extrabold text-white">NaviBot</span><span className="block truncate text-[12px] text-muted">Live fares, your trips and check-in help</span></span>
                <span className="relative flex">
                  <button onClick={() => { resetChat(); setAsk(undefined); setReset((r) => r + 1) }} aria-label="Start a new chat" title="New chat" className="btn btn-ghost btn-sm !px-2.5"><RotateCcw /></button>
                  <Link href="/navibot" onClick={() => setOpen(false)} aria-label="Open full screen" title="Full screen" className="btn btn-ghost btn-sm !px-2.5 max-sm:hidden"><Maximize2 /></Link>
                  <button onClick={() => setOpen(false)} aria-label="Close NaviBot" className="btn btn-ghost btn-sm !px-2.5"><X /></button>
                </span>
              </header>
              <NaviBotChat key={reset} ask={ask} resetKey={reset} onNavigate={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
