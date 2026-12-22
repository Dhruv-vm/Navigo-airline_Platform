"use client"

import { useCallback, useEffect, useState } from "react"
import Image from "next/image"
import HeroSky from "@/components/hero-sky"
import Link from "next/link"
import { Armchair, ArrowRight, BadgeIndianRupee, QrCode, ScanFace, Search } from "lucide-react"
import Navbar from "@/components/navbar"
import SearchBox, { searchUrl } from "@/components/searchbox"
import { Footer } from "@/components/shell"
import FareOutlook from "@/components/fare-outlook"
import { cityName } from "@/lib/airports"
import { formatDate, inr } from "@/lib/flight-utils"

const oneWay = (origin: string, destination: string, depart: string) => searchUrl({ origin, destination, depart, ret: null, pax: 1 })

type Deal = { destination: string; city: string; date: string; price: number; flights: number }
/** Live cheapest fare to every city served from the chosen origin. */
function Deals({ origin }: { origin: string }) {
  const [state, setState] = useState<{ origin: string; deals: Deal[] | null }>({ origin: "", deals: null })
  useEffect(() => {
    const c = new AbortController()
    fetch(`/api/deals?origin=${origin}`, { signal: c.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => setState({ origin, deals: d?.deals ?? [] })).catch(() => {})
    return () => c.abort()
  }, [origin])
  const deals = state.origin === origin ? state.deals : null
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[28px] font-extrabold tracking-tight text-white">Cheapest flights from {cityName(origin)}</h2>
          <p className="mt-2 text-[15px] text-muted">Lowest all-in fare to each city in the next three weeks. Change the From city above to see others.</p>
        </div>
      </div>
      <div className="-mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 [scrollbar-width:none]">
        {deals === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-[164px] w-[250px] shrink-0 !rounded-panel lg:w-auto" />)}
        {deals?.slice(0, 8).map((d, i) => (
          <Link key={d.destination} href={oneWay(origin, d.destination, d.date)} className="panel lift rise group flex w-[250px] shrink-0 snap-start flex-col p-5 lg:w-auto" style={{ animationDelay: `${i * 40}ms` }}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-board flex items-center gap-1.5 text-[13px] font-semibold text-muted">{origin}<ArrowRight className="h-3.5 w-3.5" />{d.destination}</span>
              <span className="rounded-full bg-raised px-2.5 py-1 text-[12px] font-semibold text-ink">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
            </span>
            <span className="mt-4 text-xl font-bold text-white">{d.city}</span>
            <span className="mt-5 flex items-end justify-between gap-3">
              <span><span className="block text-[12px] text-muted">from, all-in</span><span className="num text-2xl font-extrabold text-accent">{inr(d.price)}</span></span>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink transition-[transform,border-color] group-hover:translate-x-1 group-hover:border-amber-glow"><ArrowRight className="h-4 w-4" /></span>
            </span>
          </Link>
        ))}
        {deals?.length === 0 && <p className="py-8 text-sm text-muted">No fares from {cityName(origin)} right now.</p>}
      </div>
    </section>
  )
}

const STEPS = [
  { icon: <Search />, title: "Find your booking", body: "Enter your PNR and last name, or open it from My trips." },
  { icon: <ScanFace />, title: "Scan your face", body: "Look at the camera and turn your head once. We keep an encrypted pattern, never a photo." },
  { icon: <QrCode />, title: "Walk through the gate", body: "Show your QR pass. The gate matches your face, then erases the scan." },
]

export default function Home() {
  const [route, setRoute] = useState({ origin: "DEL", destination: "BLR" })
  const [depart, setDepart] = useState("")
  const [low, setLow] = useState<{ key: string; price: number | null }>({ key: "", price: null })
  const onDate = useCallback((d: string) => setDepart(d), [])
  const k = route.origin + route.destination + depart
  useEffect(() => {
    if (!depart) return
    const c = new AbortController()
    fetch(`/api/fares?origin=${route.origin}&destination=${route.destination}&days=1&from=${depart}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null)).then((d) => setLow({ key: route.origin + route.destination + depart, price: d?.fares?.[0]?.price ?? null })).catch(() => {})
    return () => c.abort()
  }, [route.origin, route.destination, depart])

  return (
    <>
      <Navbar />
      <main>
        <section className="relative z-10 isolate flex min-h-[min(100svh,880px)] flex-col justify-end pb-10 pt-32 lg:pb-14">
          <HeroSky {...route} price={low.key === k ? low.price : null} />
          <div className="mx-auto w-full max-w-[1248px] px-4 sm:px-6">
            <h1 className="rise max-w-[13ch] text-[clamp(2.6rem,6vw,4.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-white">
              Where will your <span className="bg-gradient-to-r from-sky-signal to-runway bg-clip-text text-transparent">journey</span> take you?
            </h1>
            <p className="rise mb-8 mt-5 max-w-md text-lg leading-relaxed text-slate-300" style={{ animationDelay: "80ms" }}>See the fare for every date before you search, pick your exact seat, and board with your face.</p>
            <div className="rise relative z-30" style={{ animationDelay: "160ms" }}><SearchBox fares onDateChange={onDate} onRouteChange={(origin, destination) => setRoute({ origin, destination })} /></div>
            <ul className="rise mt-5 flex flex-wrap gap-x-7 gap-y-3 text-sm font-semibold text-slate-300" style={{ animationDelay: "240ms" }}>
              {[[<BadgeIndianRupee key="a" />, "Taxes, fees and a standard seat in every fare"], [<Armchair key="b" />, "Pick your exact seat"], [<ScanFace key="c" />, "Board with your face"]].map(([icon, label]) => (
                <li key={label as string} className="flex items-center gap-2 [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:text-sky-signal">{icon}{label}</li>
              ))}
            </ul>
          </div>
        </section>

        <div className="mx-auto max-w-[1248px] space-y-[72px] px-4 py-16 sm:px-6">
          <FareOutlook {...route} selected={depart} />
          <Deals origin={route.origin} />

          <section className="scheme-dark relative isolate overflow-hidden rounded-[28px] border border-line">
            <Image src="/brand/terminal-night.webp" alt="" fill sizes="(max-width: 1280px) 100vw, 1216px" className="-z-10 object-cover object-[60%_70%]" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas via-canvas/90 to-canvas/55" />
            <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr] lg:p-14">
              <div className="flex flex-col items-start justify-between gap-8">
                <div>
                  <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">Your face is your boarding pass</h2>
                  <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-slate-300">Check in from home with one face scan. At the gate the camera matches you and the scan is erased.</p>
                </div>
                <Link href="/check-in" className="btn btn-primary"><ScanFace /> Set up face check-in</Link>
              </div>
              <ol className="space-y-7">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sky-signal/12 text-sky-signal [&_svg]:h-[22px] [&_svg]:w-[22px]">{s.icon}</span>
                    <div><h3 className="text-lg font-bold text-white">{i + 1}. {s.title}</h3><p className="mt-1 max-w-md text-[15px] leading-relaxed text-slate-300">{s.body}</p></div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
