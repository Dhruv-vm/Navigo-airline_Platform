"use client"

import { useEffect, useId, useRef, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import Image from "next/image"
import { AlertCircle, CheckCircle2, Info, LoaderCircle, X } from "lucide-react"

const LOGOS: Record<string, string> = {
  indigo: "indigo", "air india": "airindia", vistara: "vistara", akasa: "akasa", emirates: "emirates",
  qatar: "qatar", japan: "jal", singapore: "singapore",
}
export const airlineLogoSrc = (airline: string) => {
  const key = Object.keys(LOGOS).find((k) => airline.toLowerCase().includes(k))
  return key ? `/airlines/${LOGOS[key]}.png` : "/brand/mark.png"
}
export function AirlineLogo({ airline, size = 40 }: { airline: string; size?: number }) {
  const key = Object.keys(LOGOS).find((k) => airline.toLowerCase().includes(k))
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-[10px] bg-[#fff]" style={{ width: size, height: size }}>
      {key ? (
        <Image src={`/airlines/${LOGOS[key]}.png`} alt="" width={size * 2} height={size * 2} className="h-full w-full object-contain" />
      ) : (
        <Image src="/brand/mark.png" alt="" width={175} height={192} style={{ height: size * 0.82, width: "auto" }} />
      )}
    </span>
  )
}

export const Spinner = ({ className = "h-5 w-5" }: { className?: string }) => <LoaderCircle className={`animate-spin ${className}`} aria-hidden />

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-muted">
      <Spinner className="h-7 w-7 text-sky-signal" />
      {label}
    </div>
  )
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-4 text-muted [&_svg]:h-8 [&_svg]:w-8">{icon}</div>}
      <p className="text-lg font-bold text-ink">{title}</p>
      {children && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Notice({ tone = "alert", children }: { tone?: "alert" | "clear" | "sky" | "amber"; children: ReactNode }) {
  const c = { alert: "border-alert/35 bg-alert/10 text-rose-200", clear: "border-clear/35 bg-clear/10 text-emerald-200", sky: "border-sky-signal/30 bg-sky-signal/10 text-sky-100", amber: "border-amber-glow/35 bg-amber-glow/10 text-amber-100" }[tone]
  const icon = { alert: <AlertCircle />, clear: <CheckCircle2 />, sky: <Info />, amber: <Info /> }[tone]
  return <div role={tone === "alert" ? "alert" : "status"} className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm leading-relaxed backdrop-blur [&>svg]:mt-0.5 [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:shrink-0 ${c}`}>{icon}<div className="min-w-0 flex-1">{children}</div></div>
}

/** Centred dialog on desktop, bottom sheet on phones. Closes on Escape and keeps focus inside. */
export function Modal({ open, onClose, title, children, footer, width = 520 }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    document.body.style.overflow = "hidden"
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current()
      if (e.key !== "Tab" || !ref.current) return
      const items = [...ref.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input,select,textarea,[tabindex='0']")].filter((x) => x.offsetParent)
      if (!items.length) return
      const [first, last] = [items[0], items[items.length - 1]]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; previous?.focus?.() }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-5">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={onClose} className="absolute inset-0 bg-[#01030c]/80 backdrop-blur-sm" />
          <motion.div
            ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line-strong bg-surface shadow-[var(--pop-shadow)] outline-none sm:rounded-3xl" style={{ maxWidth: width }}
          >
            <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <h2 id={id} className="text-lg font-bold text-ink">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm -mr-2 !px-2.5"><X /></button>
            </header>
            <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && <footer className="flex flex-wrap justify-end gap-3 border-t border-line px-5 py-4 sm:px-6">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
