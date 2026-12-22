"use client"

import { useEffect, useMemo, useState } from "react"
import { Info, Search } from "lucide-react"
import { AdminPage, Pager, Panel, Problem, Table, usePaged, useNow } from "@/components/admin/ui"
import { AirlineLogo, Notice, Spinner } from "@/components/ui/kit"
import { adminFetch, useAdminData } from "@/lib/admin-client"
import { cabinSeatPrice, computeDynamicPrice, getDaysFactor, getDowFactor } from "@/lib/pricing"
import { CABIN_LABEL, type CabinClass } from "@/lib/cabins"
import { formatDate, inr } from "@/lib/flight-utils"

type Row = {
  instanceId: string | null; flightId: string; flightNumber: string | null; airline: string; route: string; date: string
  sold: number; capacity: number; base: number; demand: number; days: number; weekday: number; variation: number
  multiplier: number; fare: number; allIn: number; atLimit: "min" | "max" | null; seatPrices: Record<CabinClass, number>
}
type Aircraft = { name: string; cabins: { cabin: CabinClass; seats: number; upgrade: number }[] }
type Data = { settings: { pricingMin: number; pricingMax: number }; board: Row[]; history: { observed_on: string; travel_date: string; price: number }[]; origins: string[]; routes: string[]; aircraft: Aircraft[] }

const pct = (f: number) => { const d = Math.round((f - 1) * 1000) / 10; return d === 0 ? "0%" : `${d > 0 ? "+" : "−"}${Math.abs(d)}%` }
const tone = (f: number) => (f > 1.005 ? "text-accent" : f < 0.995 ? "text-clear" : "text-muted")
const isoPlus = (base: Date, n: number) => new Date(Date.parse(base.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })) + n * 86_400_000).toISOString().slice(0, 10)
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

/** Booking-window steps as a stepped line, with today's position for the chosen date marked. */
function DaysCurve() {
  const W = 320, H = 190, maxD = 60, lo = 0.8, hi = 1.65
  const x = (d: number) => 28 + (1 - d / maxD) * (W - 40)
  const y = (f: number) => 8 + (1 - (f - lo) / (hi - lo)) * (H - 30)
  const pts: string[] = []
  for (let d = maxD; d >= 0; d--) pts.push(`${x(d)},${y(getDaysFactor(d))}`)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Fare multiplier by days before departure: 0.85 at 46+ days rising to 1.6 on the day">
      {[1, 1.2, 1.4, 1.6].map((f) => <g key={f}><line x1="28" x2={W - 12} y1={y(f)} y2={y(f)} className="stroke-line" strokeDasharray="3 4" /><text x="0" y={y(f) + 4} className="fill-[var(--color-muted)] text-[10px]">{f}×</text></g>)}
      <polyline points={pts.join(" ")} fill="none" strokeWidth="2.5" className="stroke-sky-signal" strokeLinejoin="round" />
      {[60, 45, 21, 10, 5, 0].map((d) => <text key={d} x={x(d)} y={H - 4} textAnchor="middle" className="fill-[var(--color-muted)] text-[10px]">{d === 0 ? "Today" : `${d}d`}</text>)}
    </svg>
  )
}

function WeekdayBars() {
  // 2026-12-21 is a Monday; any Monday works because only the weekday matters.
  const f = DOW.map((_, i) => getDowFactor(`2026-12-${21 + i}`))
  const max = Math.max(...f.map((v) => Math.abs(v - 1)))
  return (
    <div className="grid grid-cols-7 items-end gap-2" role="img" aria-label={`Weekday effect: ${DOW.map((d, i) => `${d} ${pct(f[i])}`).join(", ")}`}>
      {f.map((v, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5">
          <span className={`num text-[11px] font-bold ${tone(v)}`}>{pct(v)}</span>
          <div className="flex h-36 w-full items-end justify-center rounded-lg bg-line/40"><div className={`w-full rounded-lg ${v > 1 ? "bg-amber-glow" : "bg-clear/70"}`} style={{ height: `${Math.max(8, (Math.abs(v - 1) / max) * 100)}%` }} /></div>
          <span className="text-[12px] font-semibold text-muted">{DOW[i]}</span>
        </div>
      ))}
    </div>
  )
}

/** Lowest all-in fare per travel date from the latest day it was observed, with the change since the previous observation. */
function History({ rows }: { rows: Data["history"] }) {
  const days = [...new Set(rows.map((r) => r.observed_on))].sort()
  if (!rows.length) return <p className="text-sm text-muted">No fares recorded for this route yet. They&apos;re saved every time someone looks at its prices.</p>
  const last = days[days.length - 1], prev = days[days.length - 2]
  const latest = rows.filter((r) => r.observed_on === last).slice(0, 31)
  const before = new Map(rows.filter((r) => r.observed_on === prev).map((r) => [r.travel_date, Number(r.price)]))
  const max = Math.max(...latest.map((r) => Number(r.price)))
  const min = Math.min(...latest.map((r) => Number(r.price)))
  return (
    <div>
      <div className="flex h-36 items-end gap-[3px]" role="img" aria-label={`Lowest fares for the next ${latest.length} travel dates, from ${inr(min)} to ${inr(max)}`}>
        {latest.map((r) => {
          const p = Number(r.price), was = before.get(r.travel_date)
          return <div key={r.travel_date} title={`${formatDate(r.travel_date, { weekday: "short", day: "numeric", month: "short" })}: ${inr(p)}${was ? ` (was ${inr(was)})` : ""}`} className={`flex-1 rounded-t-md ${p === min ? "bg-clear" : was && p > was ? "bg-amber-glow" : was && p < was ? "bg-clear/60" : "bg-sky-signal/60"}`} style={{ height: `${25 + ((p - min) / Math.max(1, max - min)) * 75}%` }} />
        })}
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-muted"><span>{formatDate(latest[0].travel_date, { day: "numeric", month: "short" })}</span><span>{formatDate(latest[latest.length - 1].travel_date, { day: "numeric", month: "short" })}</span></div>
      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        Cheapest <b className="num text-ink">{inr(min)}</b>, dearest <b className="num text-ink">{inr(max)}</b>, as seen {formatDate(last, { day: "numeric", month: "short" })}.
        {prev ? ` Amber bars went up and green bars went down since ${formatDate(prev, { day: "numeric", month: "short" })}.` : ` History started ${formatDate(days[0], { day: "numeric", month: "short" })}; changes show from the second day.`}
      </p>
    </div>
  )
}

export default function Pricing() {
  const now = useNow(300_000)
  const [origin, setOrigin] = useState("DEL")
  const [route, setRoute] = useState("DEL-BLR")
  const { data, error, reload } = useAdminData<Data>(`/api/admin/pricing?days=7&origin=${origin}&route=${route}`, 60_000)
  const [limits, setLimits] = useState<{ min?: number; max?: number }>({})
  const [day, setDay] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "clear" | "alert"; text: string } | null>(null)
  // simulator
  const [plane, setPlane] = useState(0)
  const [base, setBase] = useState(5000)
  const [full, setFull] = useState(60)
  const [simDate, setSimDate] = useState("")
  useEffect(() => { if (now && !simDate) { const t = setTimeout(() => setSimDate(isoPlus(now, 14)), 0); return () => clearTimeout(t) } }, [now, simDate])

  const min = limits.min ?? data?.settings.pricingMin ?? 0.8, max = limits.max ?? data?.settings.pricingMax ?? 2
  const dirty = data && (min !== data.settings.pricingMin || max !== data.settings.pricingMax)
  const save = async () => { setBusy(true); try { await adminFetch("/api/admin/settings", { method: "PUT", body: { pricingMin: min, pricingMax: max } }); setMsg({ tone: "clear", text: "Limits saved. New searches use them within 10 seconds." }); setLimits({}); reload() } catch (e) { setMsg({ tone: "alert", text: (e as Error).message }) } finally { setBusy(false) } }

  const dates = useMemo(() => [...new Set(data?.board.map((r) => r.date) ?? [])], [data])
  const board = useMemo(() => {
    const term = q.trim().toLowerCase()
    return data?.board.filter((r) => (!day || r.date === day) && (!term || `${r.flightNumber} ${r.airline} ${r.route}`.toLowerCase().includes(term)))
  }, [data, day, q])
  const paged = usePaged(board, 20, `${origin}|${day}|${q}`)
  const lowest = data?.board.length ? Math.min(...data.board.map((r) => r.multiplier)) : null
  const highest = data?.board.length ? data.board.reduce((a, b) => (b.multiplier > a.multiplier ? b : a)) : null
  const floor = data?.board.length ? data.board.every((r) => r.sold / r.capacity < 0.5) : false
  const capped = data?.board.filter((r) => r.atLimit).length ?? 0

  const ac = data?.aircraft[plane]
  const capacity = ac?.cabins.reduce((n, c) => n + c.seats, 0) ?? 180
  const sim = simDate ? computeDynamicPrice({ basePrice: base, totalSeats: capacity, availableSeats: Math.round(capacity * (1 - full / 100)), travelDate: simDate, minMultiplier: min, maxMultiplier: max, today: now ?? undefined }) : null
  const slider = (id: string, label: string, value: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: React.ReactNode) => <div><label htmlFor={id} className="mb-2 flex justify-between gap-3 text-sm"><span className="font-semibold text-ink">{label}</span><span className="num font-bold text-accent">{value}</span></label><input id={id} type="range" {...props} className="w-full accent-amber-400" />{hint && <p className="mt-1.5 text-[13px] text-muted">{hint}</p>}</div>

  return (
    <AdminPage kicker="Flights" title="Pricing" sub="Live fare = base fare × demand × days to departure × weekday × a small per-flight variation, kept inside your limits. Taxes are 12% of the live fare.">
      {msg && <div className="mb-5"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error && <div className="mb-5"><Problem error={error} onRetry={reload} /></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Fare limits" sub="Applied to every new search within 10 seconds">
          <div className="space-y-6">
            {slider("min", "Lowest fare allowed", `${Math.round(min * 100)}% of base`, { min: 0.5, max: 1, step: 0.05, value: min, onChange: (e) => setLimits({ ...limits, min: Number(e.target.value) }) },
              lowest === null ? " " : lowest <= min + 0.001 ? <span className="text-accent">Some fares are held up by this floor.</span> : <>Nothing is near it. Lowest live: <b className="num text-ink">{lowest.toFixed(2)}×</b></>)}
            {slider("max", "Highest fare allowed", `${Math.round(max * 100)}% of base`, { min: 1, max: 3, step: 0.05, value: max, onChange: (e) => setLimits({ ...limits, max: Number(e.target.value) }) },
              !highest ? " " : highest.multiplier >= max - 0.001 ? <span className="text-accent">{highest.flightNumber} is at this ceiling.</span> : <>Nothing is near it. Highest live: <b className="num text-ink">{highest.multiplier.toFixed(2)}×</b> ({highest.flightNumber})</>)}
            <button disabled={!dirty || busy} onClick={save} className="btn btn-primary w-full">{busy && <Spinner />} {dirty ? "Save limits" : "No changes"}</button>
          </div>
        </Panel>
        <Panel title="Days to departure" sub="The same steps on every route"><DaysCurve /><p className="mt-3 text-[13px] text-muted">Cheapest 46+ days out (−15%), steepest in the last 5 days.</p></Panel>
        <Panel title="Day of week" sub="Applied to the travel date"><WeekdayBars /><p className="mt-4 text-[13px] text-muted">Tuesday and Wednesday are cheapest; Friday and Sunday cost most.</p></Panel>
      </div>

      <Panel className="mt-6" pad={false} title="Live fare board" sub="What travellers pay right now, with every factor. Fares before taxes and fees."
        action={<label className="relative block w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Flight or route" aria-label="Search the fare board" className="input input-sm !pl-9" /></label>}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line px-6 py-4">
          <label className="flex items-center gap-2 text-sm font-semibold text-muted">From
            <select value={origin} onChange={(e) => { setOrigin(e.target.value); setDay(null) }} className="input input-sm !w-auto font-board">{(data?.origins ?? [origin]).map((o) => <option key={o}>{o}</option>)}</select>
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Travel date">
            <button onClick={() => setDay(null)} aria-pressed={!day} className={`chip !px-3 !py-1.5 ${!day ? "chip-amber" : ""}`}>Next 7 days</button>
            {dates.map((d) => <button key={d} onClick={() => setDay(d)} aria-pressed={day === d} className={`chip !px-3 !py-1.5 ${day === d ? "chip-amber" : ""}`}>{formatDate(d, { weekday: "short", day: "numeric" })}</button>)}
          </div>
        </div>
        {floor && <div className="border-b border-line px-6 py-3.5"><Notice tone="amber">Demand is at its floor on every flight shown. None is half sold yet, so fares are moving only with the date and weekday. Demand starts lifting fares once a flight passes 50% sold.</Notice></div>}
        {capped > 0 && <div className="border-b border-line px-6 py-3.5"><Notice tone="amber">{capped} {capped === 1 ? "fare is" : "fares are"} held by your limits.</Notice></div>}
        <Table<Row & Record<string, unknown>> rows={paged.rows as (Row & Record<string, unknown>)[] | undefined} error={error} onRetry={reload} rowKey={(r) => `${r.flightId}|${r.date}`} empty="No flights match" emptyHint="Try another date or search." columns={[
          { head: "Flight", className: "whitespace-nowrap", cell: (r) => <span className="flex items-center gap-2.5"><AirlineLogo airline={r.airline} size={26} /><span className="font-board font-bold text-white">{r.flightNumber ?? r.flightId}</span></span> },
          { head: "Route", className: "whitespace-nowrap", cell: (r) => <span className="font-board font-semibold text-ink">{r.route}</span> },
          { head: "Date", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, { weekday: "short", day: "numeric", month: "short" })}</span> },
          { head: "Sold", right: true, cell: (r) => <span><b className="text-ink">{r.sold}</b>/{r.capacity}</span> },
          { head: "Base", right: true, cell: (r) => inr(r.base) },
          { head: "Demand", right: true, cell: (r) => <span className={tone(r.demand)}>{pct(r.demand)}</span> },
          { head: "Days out", right: true, cell: (r) => <span className={tone(r.days)}>{pct(r.days)}</span> },
          { head: "Weekday", right: true, cell: (r) => <span className={tone(r.weekday)}>{pct(r.weekday)}</span> },
          { head: "Variation", right: true, cell: (r) => <span className={tone(r.variation)}>{pct(r.variation)}</span> },
          { head: "Total", right: true, cell: (r) => <span className="font-semibold text-ink">{r.multiplier.toFixed(2)}×{r.atLimit && <span className="chip chip-amber ml-1.5 !py-0">{r.atLimit === "max" ? "ceiling" : "floor"}</span>}</span> },
          { head: "Live fare", right: true, cell: (r) => <span className="font-extrabold text-white">{inr(r.fare)}</span> },
          { head: "All-in", right: true, cell: (r) => <span className="text-muted">{inr(r.allIn)}</span> },
        ]} />
        {board && board.length > 0 && <Pager page={paged.page} pages={paged.pages} total={paged.total} onPage={paged.setPage} noun={paged.total === 1 ? "fare" : "fares"} />}
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Fare history" sub="Lowest all-in fare per travel date, recorded as people search"
          action={<select value={route} onChange={(e) => setRoute(e.target.value)} aria-label="Route" className="input input-sm !w-auto font-board">{(data?.routes ?? [route]).map((r) => <option key={r} value={r}>{r.replace("-", " → ")}</option>)}</select>}>
          {data ? <History rows={data.history} /> : <div className="skeleton h-40" />}
        </Panel>

        <Panel title="Test a fare" sub="Same engine as search, with a real aircraft's seats">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-5">
              <div><label className="label" htmlFor="ac">Aircraft</label><select id="ac" value={plane} onChange={(e) => setPlane(Number(e.target.value))} className="input">{(data?.aircraft ?? []).map((a, i) => <option key={a.name} value={i}>{a.name} ({a.cabins.reduce((n, c) => n + c.seats, 0)} seats)</option>)}</select></div>
              {slider("base", "Base fare", inr(base), { min: 2000, max: 90000, step: 500, value: base, onChange: (e) => setBase(Number(e.target.value)) })}
              {slider("full", "Seats sold", `${full}% · ${Math.round((capacity * full) / 100)} of ${capacity}`, { min: 0, max: 100, value: full, onChange: (e) => setFull(Number(e.target.value)) })}
              <div><label className="label" htmlFor="dt">Travel date</label><input id="dt" type="date" min={now ? isoPlus(now, 0) : undefined} value={simDate} onChange={(e) => e.target.value && setSimDate(e.target.value)} className="input" /></div>
            </div>
            <div>
              {!sim ? <div className="skeleton h-48" /> : (<>
                <p className="num text-[40px] font-extrabold leading-none text-white">{inr(sim.finalPrice)}</p>
                <p className="mt-2 text-sm text-muted">{sim.combinedMultiplier.toFixed(2)}× base, before {inr(Math.round(sim.finalPrice * 0.12))} tax and fees</p>
                <dl className="mt-5 divide-y divide-line border-y border-line text-sm">
                  {([[`Demand at ${full}% sold`, sim.demandFactor], [`${sim.daysUntilDeparture} days before departure`, sim.daysFactor], [formatDate(simDate, { weekday: "long" }), sim.dowFactor], ["Per-flight variation", sim.jitterFactor]] as [string, number][]).map(([k, v]) => <div key={k} className="flex justify-between py-2.5"><dt className="text-muted">{k}</dt><dd className={`num font-bold ${tone(v)}`}>{pct(v)}</dd></div>)}
                </dl>
                {(sim.combinedMultiplier >= max - 0.001 || sim.combinedMultiplier <= min + 0.001) && <div className="mt-3"><Notice tone="amber">This fare is at your {sim.combinedMultiplier >= max - 0.001 ? "highest" : "lowest"} limit.</Notice></div>}
                <p className="mt-5 mb-2 flex items-center gap-1.5 text-[13px] font-bold text-ink"><Info className="h-3.5 w-3.5 text-muted" />Seat upgrades at {full}% sold</p>
                <ul className="space-y-1.5 text-sm">{ac?.cabins.map((c) => <li key={c.cabin} className="flex justify-between"><span className="text-muted">{CABIN_LABEL[c.cabin]} <span className="num text-[12px]">({c.seats})</span></span><span className="num font-semibold text-ink">{c.upgrade ? `+${inr(cabinSeatPrice(c.upgrade, Math.round(c.seats * (1 - full / 100)), c.seats))}` : "Included"}</span></li>)}</ul>
              </>)}
            </div>
          </div>
        </Panel>
      </div>
    </AdminPage>
  )
}
