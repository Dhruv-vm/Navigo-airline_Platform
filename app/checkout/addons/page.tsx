"use client"

import { useEffect, useState, type ReactNode } from "react"
import { BAGGAGE } from "@/lib/cabins"
import { useRouter } from "next/navigation"
import { Backpack, Briefcase, Check, ConciergeBell, Luggage, Minus, Plus, ShieldCheck, Sparkles, Utensils, Wifi, Zap } from "lucide-react"
import CheckoutShell, { CheckoutGate, FareSummary } from "@/components/checkout-shell"
import { Notice } from "@/components/ui/kit"
import { useSelection, type ChosenAddon } from "@/lib/checkout"
import { inr } from "@/lib/flight-utils"

type Addon = { id: string; name: string; category: string; price: number; active: boolean; description: string }

/** Each category gets its own colour and icon so the list reads at a glance. */
const LOOK: Record<string, { icon: ReactNode; tint: string; label: string }> = {
  Baggage: { icon: <Luggage />, tint: "linear-gradient(135deg,#38bdf8,#2563eb)", label: "Bags" },
  Catering: { icon: <Utensils />, tint: "linear-gradient(135deg,#fb923c,#e11d48)", label: "Food" },
  Hospitality: { icon: <ConciergeBell />, tint: "linear-gradient(135deg,#a78bfa,#6d28d9)", label: "Lounge" },
  "Airport Services": { icon: <Zap />, tint: "linear-gradient(135deg,#fbbf24,#d97706)", label: "Airport" },
  Connectivity: { icon: <Wifi />, tint: "linear-gradient(135deg,#22d3ee,#0d9488)", label: "Wi-Fi" },
  Protection: { icon: <ShieldCheck />, tint: "linear-gradient(135deg,#34d399,#15803d)", label: "Cover" },
}
const FALLBACK = { icon: <Sparkles />, tint: "linear-gradient(135deg,#94a3b8,#475569)", label: "Extra" }

export default function AddonsPage() {
  const router = useRouter()
  const [s, setS] = useSelection()
  const [list, setList] = useState<Addon[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [bump, setBump] = useState(0)
  useEffect(() => {
    fetch("/api/addons").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => setList(d.addons.filter((a: Addon) => a.active))).catch(() => { setFailed(true); setList([]) })
  }, [])
  if (!s || !s.bookingId) return <CheckoutGate state={s === undefined ? undefined : null} />

  const pax = s.passengers || 1
  const qtyOf = (a: Addon) => { const c = s.addons?.find((x) => x.id === a.id); return c ? Math.max(1, Math.round(c.price / a.price) || 1) : 0 }
  const setQty = (a: Addon, n: number) => {
    const rest = (s.addons ?? []).filter((x) => x.id !== a.id)
    const item: ChosenAddon = { id: a.id, title: a.name, variant: n === 1 ? "1 traveller" : `${n} travellers`, price: a.price * n }
    setS({ ...s, addons: n > 0 ? [...rest, item] : rest })
    setBump((b) => b + 1)
  }
  const extras = (s.addons ?? []).reduce((n, a) => n + a.price, 0)
  const count = (s.addons ?? []).length
  const included: [ReactNode, string, string][] = [[<Luggage key="l" />, `${BAGGAGE.checkInKg} kg`, "Check-in bag"], [<Briefcase key="b" />, `${BAGGAGE.cabinKg} kg`, "Cabin bag"], [<Backpack key="p" />, "1", "Personal item"]]

  return (
    <CheckoutShell step={3} back={{ href: "/checkout/seats", label: "Back to seats" }} hold={s.holdExpiresAt}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div className="rise flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-[34px]">Make the trip yours</h1>
              <p className="mt-2 text-[15px] text-muted">Everything here is optional. Add for one traveller or for everyone.</p>
            </div>
            <span key={bump} className={`chip num !px-3.5 !py-2 !text-sm ${count ? "chip-amber pop-in" : "chip-sky"}`}>{count ? `${count} added, ${inr(extras)}` : "Nothing added yet"}</span>
          </div>

          <section className="rise mt-6 overflow-hidden rounded-panel border border-line bg-surface/80 p-5 backdrop-blur" style={{ animationDelay: "80ms" }}>
            <p className="flex items-center gap-2 text-[13px] font-bold text-clear"><Check className="h-4 w-4" strokeWidth={3} /> Already in your fare</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {included.map(([icon, big, small]) => (
                <div key={small} className="flex items-center gap-3 rounded-2xl bg-raised/70 p-3 [&_svg]:h-5 [&_svg]:w-5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-clear/15 text-clear">{icon}</span>
                  <span className="min-w-0"><span className="num block text-[17px] font-extrabold leading-tight text-ink">{big}</span><span className="block truncate text-[12px] text-muted">{small}</span></span>
                </div>
              ))}
            </div>
          </section>

          {failed && <div className="mt-6"><Notice tone="amber">Extras couldn&apos;t be loaded. You can continue without them.</Notice></div>}

          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {list === null && [0, 1, 2, 3].map((i) => <li key={i} className="skeleton h-[220px] !rounded-panel" />)}
            {list?.map((a, i) => {
              const q = qtyOf(a), look = LOOK[a.category] ?? FALLBACK
              return (
                <li key={a.id} className={`rise group relative flex flex-col overflow-hidden rounded-panel border bg-surface transition-all duration-300 ${q ? "border-transparent shadow-[0_18px_40px_-18px_rgb(245_158_11/0.55)] ring-2 ring-amber-glow" : "border-line shadow-[var(--panel-shadow)] hover:-translate-y-1 hover:shadow-[var(--pop-shadow)]"}`} style={{ animationDelay: `${120 + i * 60}ms` }}>
                  <div className="relative h-24 overflow-hidden" style={{ background: look.tint }}>
                    <span aria-hidden className="absolute -right-6 -top-10 h-32 w-32 rounded-full bg-[#fff]/15" />
                    <span aria-hidden className="absolute right-16 top-10 h-16 w-16 rounded-full bg-[#fff]/10" />
                    <span aria-hidden className="absolute bottom-3 right-5 text-[#fff]/25 transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110 [&_svg]:h-16 [&_svg]:w-16">{look.icon}</span>
                    <span className="absolute left-4 top-4 rounded-full bg-[#fff]/20 px-2.5 py-1 text-[11px] font-bold text-[#fff] backdrop-blur">{look.label}</span>
                  </div>
                  <span className="absolute left-4 top-[72px] grid h-12 w-12 place-items-center rounded-2xl border-4 border-surface text-[#fff] shadow-lg [&_svg]:h-[22px] [&_svg]:w-[22px]" style={{ background: look.tint }}>{q ? <Check key="on" className="pop-in" strokeWidth={3} /> : look.icon}</span>
                  <div className="flex flex-1 flex-col px-4 pb-4 pt-8">
                    <h2 className="font-bold leading-snug text-white">{a.name}</h2>
                    <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted">{a.description}</p>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <p><span className="num block text-lg font-extrabold text-ink">{inr(a.price)}</span><span className="text-[12px] text-muted">per traveller</span></p>
                      {q === 0 ? (
                        <button onClick={() => setQty(a, 1)} aria-label={`Add ${a.name}`} className="flex h-11 items-center gap-1.5 rounded-full border-2 border-line-strong bg-surface px-5 text-[14px] font-bold text-ink transition-all duration-200 hover:border-ink hover:bg-raised active:scale-95"><Plus className="h-4 w-4" /> Add</button>
                      ) : pax === 1 ? (
                        <button onClick={() => setQty(a, 0)} aria-label={`Remove ${a.name}`} title="Tap to remove" className="group/added flex h-11 items-center gap-1.5 rounded-full bg-clear px-5 text-[14px] font-bold text-on-fill transition-all duration-200 active:scale-95"><Check className="h-4 w-4 group-hover/added:hidden" strokeWidth={3} /><Minus className="hidden h-4 w-4 group-hover/added:block" /> <span className="group-hover/added:hidden">Added</span><span className="hidden group-hover/added:inline">Remove</span></button>
                      ) : (
                        <div className="flex h-11 items-center gap-1 rounded-full bg-amber-glow px-1 text-on-fill">
                          <button aria-label={`Remove one ${a.name}`} onClick={() => setQty(a, q - 1)} className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-[#fff]/30"><Minus className="h-4 w-4" /></button>
                          <span aria-live="polite" className="num min-w-[64px] text-center text-[13px] font-extrabold">{q} of {pax}</span>
                          <button aria-label={`Add one more ${a.name}`} disabled={q >= pax} onClick={() => setQty(a, q + 1)} className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-[#fff]/30 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                        </div>
                      )}
                    </div>
                    {q > 0 && pax > 1 && q < pax && <button onClick={() => setQty(a, pax)} className="mt-2 self-end text-[12px] font-bold text-accent hover:underline">Add for all {pax} travellers</button>}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="h-fit lg:sticky lg:top-[96px]">
          <FareSummary s={s} cta={count ? "Continue to payment" : "Skip extras and pay"} onContinue={() => router.push("/checkout/payment")} />
        </div>
      </div>
    </CheckoutShell>
  )
}
