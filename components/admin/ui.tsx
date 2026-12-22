"use client"

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import { getAdminSession, type AdminSession } from "@/lib/admin-client"
import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react"
import { Empty } from "@/components/ui/kit"

export function AdminPage({ title, children, sub, action, kicker }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; kicker?: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1400px]">
      <div className="rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">{kicker && <p className="mb-1.5 text-[13px] font-semibold text-sky-signal">{kicker}</p>}<h1 className="text-[30px] font-extrabold leading-tight tracking-tight text-white sm:text-[40px]">{title}</h1>{sub && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{sub}</p>}</div>
        {action && <div className="flex flex-wrap items-center gap-2.5">{action}</div>}
      </div>
      {children}
    </div>
  )
}

export function Panel({ title, sub, action, children, className = "", pad = true }: { title?: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel overflow-hidden !rounded-[20px] ${className}`}>
      {title && <header className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4"><div className="min-w-0"><h2 className="text-[18px] font-extrabold leading-snug text-white">{title}</h2>{sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}</div>{action}</header>}
      <div className={pad ? "p-6" : ""}>{children}</div>
    </section>
  )
}

/** Neutral KPI tiles. Colour is only used when a number needs attention (pass tone). */
export function Stats({ items }: { items: { label: string; value: string | number; note?: ReactNode; tone?: string; icon?: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ ["--n" as string]: items.length }}>
      {items.map((i, k) => (
        <div key={i.label} className="panel rise relative min-w-0 overflow-hidden !rounded-[20px] p-5 [container-type:inline-size] sm:p-6" style={{ animationDelay: `${k * 50}ms` }}>
          <dt className="flex items-start justify-between gap-2 text-[13px] font-semibold leading-snug text-muted"><span>{i.label}</span>{i.icon && <span className="mt-0.5 shrink-0 text-muted [&>svg]:h-4 [&>svg]:w-4">{i.icon}</span>}</dt>
          {/* The figure scales to the tile's width (₹1,33,265 fits a narrow tile) instead of ending in "…". */}
          <dd title={String(i.value)} className={`num mt-3 whitespace-nowrap font-brand font-bold leading-none ${i.tone ?? "text-white"}`} style={{ fontSize: `clamp(16px, calc(100cqw / ${Math.max(3, String(i.value).length) * 0.68}), 32px)` }}>{i.value}</dd>
          {i.note && <dd className="mt-2.5 text-[13px] leading-snug text-muted">{i.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** Error with a way out: every failed load offers Retry. */
export function Problem({ error, onRetry, compact = false }: { error: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-3 rounded-2xl border border-alert/35 bg-alert/[0.07] ${compact ? "px-4 py-3" : "px-5 py-4"} text-sm`}>
      <span className="min-w-0 flex-1 font-semibold text-alert">{error}</span>
      {onRetry && <button onClick={onRetry} className="btn btn-quiet btn-sm shrink-0"><RefreshCw /> Try again</button>}
    </div>
  )
}

/** Client-side paging for long lists. Resets to page 1 when the list identity (key) changes. */
export function usePaged<R>(rows: R[] | undefined, size = 25, key = "") {
  const [state, setState] = useState({ key, page: 1 })
  const page = state.key === key ? state.page : 1
  const pages = Math.max(1, Math.ceil((rows?.length ?? 0) / size))
  const cur = Math.min(page, pages)
  const slice = useMemo(() => rows?.slice((cur - 1) * size, cur * size), [rows, cur, size])
  return { rows: slice, page: cur, pages, total: rows?.length ?? 0, setPage: (p: number) => setState({ key, page: p }) }
}

const STATUS: Record<string, [string, string]> = {
  confirmed: ["Confirmed", "chip-clear"], cancelled: ["Cancelled", "chip-alert"], refunded: ["Refunded", "chip-sky"], draft: ["In checkout", "chip-amber"],
  registered: ["Checked in", "chip-sky"], boarded: ["Boarded", "chip-clear"], ALLOWED: ["Boarded", "chip-clear"], DENIED: ["Refused", "chip-alert"],
  SCHEDULED: ["Scheduled", ""], CHECK_IN_OPEN: ["Check-in open", "chip-sky"], BOARDING: ["Boarding", "chip-clear"], DELAYED: ["Delayed", "chip-amber"], DEPARTED: ["Departed", ""], LANDED: ["Landed", ""], CANCELLED: ["Cancelled", "chip-alert"],
}
export const statusLabel = (s: string) => STATUS[s]?.[0] ?? s
export const Status = ({ s }: { s: string }) => <span className={`chip ${STATUS[s]?.[1] ?? ""}`}>{statusLabel(s)}</span>

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="relative block w-full max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="input input-sm !pl-9" /></label>
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string, number?][] }) {
  return (
    <div role="tablist" className="flex max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-surface p-1">
      {items.map(([id, label, n]) => <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={`min-h-9 whitespace-nowrap rounded-[9px] px-3.5 text-sm font-bold transition-colors ${value === id ? "bg-raised text-white" : "text-muted hover:text-white"}`}>{label}{n !== undefined && <span className="num ml-1.5 text-muted">{n}</span>}</button>)}
    </div>
  )
}

export type Column<R> = { head: string; cell: (r: R) => ReactNode; right?: boolean; className?: string }
export function Table<R extends { [k: string]: unknown }>({ rows, columns, rowKey, loading, error, empty, emptyHint, onRow, onRetry }: {
  rows: R[] | undefined; columns: Column<R>[]; rowKey: (r: R) => string; loading?: boolean; error?: string | null; empty: string; emptyHint?: string; onRow?: (r: R) => void; onRetry?: () => void
}) {
  if (error && !rows) return <div className="p-5"><Problem error={error} onRetry={onRetry} /></div>
  if (rows && !rows.length) return <Empty title={empty}>{emptyHint}</Empty>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr className="border-b border-line bg-raised/30">{columns.map((c) => <th key={c.head} scope="col" className={`whitespace-nowrap px-4 py-3 text-[12px] first:pl-6 last:pr-6 font-semibold text-muted ${c.right ? "text-right" : ""}`}>{c.head}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {loading || !rows ? Array.from({ length: 6 }, (_, i) => <tr key={i}><td colSpan={columns.length} className="px-5 py-3"><div className="skeleton h-8" /></td></tr>)
            : rows.map((r) => (
              <tr key={rowKey(r)} onClick={onRow ? (e) => { if (!(e.target as HTMLElement).closest("button,a,select,input")) onRow(r) } : undefined} className={`transition-colors hover:bg-sky-signal/[0.05] ${onRow ? "cursor-pointer" : ""}`}>
                {columns.map((c) => <td key={c.head} className={`px-4 py-3.5 align-middle text-slate-300 first:pl-6 last:pr-6 ${c.right ? "num text-right" : ""} ${c.className ?? ""}`}>{c.cell(r)}</td>)}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pager({ page, pages, total, onPage, noun }: { page: number; pages: number; total: number; onPage: (p: number) => void; noun: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3 text-sm text-muted">
      <span className="num">{total.toLocaleString("en-IN")} {noun}</span>
      {pages > 1 && <span className="flex items-center gap-2"><button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="btn btn-quiet btn-sm !px-2.5"><ChevronLeft /></button><span className="num">Page {page} of {pages}</span><button aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className="btn btn-quiet btn-sm !px-2.5"><ChevronRight /></button></span>}
    </div>
  )
}

export const Refresh = ({ onClick }: { onClick: () => void }) => <button onClick={onClick} className="btn btn-quiet btn-sm"><RefreshCw /> Refresh</button>

/** Single-series daily bars with a readable axis, hover values and a table for screen readers. */
export function DayBars({ data, format, label }: { data: { date: string; value: number }[]; format: (n: number) => string; label: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const id = useId()
  const max = Math.max(...data.map((d) => d.value), 1)
  const pow = 10 ** Math.floor(Math.log10(max))
  const top = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((m) => m >= max)!
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
  const every = Math.ceil(data.length / 7)
  const at = hover === null ? null : data[hover]
  return (
    <figure aria-labelledby={id}>
      <figcaption id={id} className="mb-4 flex min-h-6 items-baseline justify-between text-sm"><span className="text-muted">{label}</span>{at && <span className="num font-bold text-white">{day(at.date)}: {format(at.value)}</span>}</figcaption>
      <div className="relative ml-14 h-52" onMouseLeave={() => setHover(null)}>
        {[1, 0.5, 0].map((t) => <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${t * 100}%` }}><span className="num absolute -left-14 w-12 -translate-y-1/2 text-right text-xs text-muted">{format(top * t)}</span></div>)}
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {data.map((d, i) => <div key={d.date} onMouseEnter={() => setHover(i)} className="flex h-full flex-1 items-end justify-center"><div className={`w-full max-w-8 rounded-t-[8px] bg-gradient-to-t transition-all duration-300 ${hover === i ? "from-amber-500 to-amber-glow shadow-[0_0_18px_rgb(251_191_36/0.6)]" : "from-sky-signal/70 to-sky-signal"}`} style={{ height: d.value ? `max(3px, ${(d.value / top) * 100}%)` : 0 }} /></div>)}
        </div>
      </div>
      <div className="ml-14 mt-2 flex">{data.map((d, i) => <span key={d.date} className="num flex-1 whitespace-nowrap text-center text-xs text-muted">{i % every === 0 ? day(d.date) : ""}</span>)}</div>
      <table className="sr-only"><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.date}><th>{d.date}</th><td>{format(d.value)}</td></tr>)}</tbody></table>
    </figure>
  )
}

export function Meter({ value, max, tone = "bg-sky-signal" }: { value: number; max: number; tone?: string }) {
  const p = max ? Math.min(100, (value / max) * 100) : 0
  return <div className="h-2 w-full overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><div className={`h-full min-w-1.5 rounded-full ${tone === "bg-sky-signal" ? "bg-gradient-to-r from-sky-signal to-amber-glow" : tone}`} style={{ width: `${p}%` }} /></div>
}
export const compactInr = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${Math.round(n)}`)
export const when = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })

// --- Hydration-safe client values ---------------------------------------------
// The server and the first client render must match, so anything that depends on the clock or on
// localStorage is read after mount. Until then these return null and callers show neutral text.

/** Current time, ticking every `everyMs`; null until mounted. */
export function useNow(everyMs = 60_000) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    const f = setTimeout(tick, 0); const t = setInterval(tick, everyMs)
    return () => { clearTimeout(f); clearInterval(t) }
  }, [everyMs])
  return now
}

const noSub = () => () => {}
let sessionJson = ""
const readSessionJson = () => { const s = getAdminSession(); const j = s ? JSON.stringify(s) : ""; if (j !== sessionJson) sessionJson = j; return sessionJson }
/** Signed-in staff member; null on the server and during hydration. */
export function useAdminSession(): AdminSession | null {
  const raw = useSyncExternalStore(noSub, readSessionJson, () => "")
  return useMemo(() => (raw ? (JSON.parse(raw) as AdminSession) : null), [raw])
}
