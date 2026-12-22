"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { cityName } from "@/lib/airports"
import SkyScene from "@/components/sky-scene"

const ARC = "M 90 150 Q 500 -10 910 150"

const REDUCED = "(prefers-reduced-motion: reduce)"
const subscribeMotion = (cb: () => void) => { const m = window.matchMedia(REDUCED); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb) }

/** Results header: the route drawn across a small day or night sky, with a plane flying it on a loop. */
export default function RouteBanner({ origin, destination, sub, action, stats }: { origin: string; destination: string; sub: ReactNode; action?: ReactNode; stats: ReactNode }) {
  const still = useSyncExternalStore(subscribeMotion, () => window.matchMedia(REDUCED).matches, () => false)
  return (
    <section className="hero-sky relative isolate overflow-hidden rounded-[28px] border border-line shadow-[var(--panel-shadow)]">
      <div aria-hidden className="banner-sky absolute inset-0 -z-10"><SkyScene seed={13} height={260} deck={110} puffs={2} orb={{ right: "4%", top: 18 }} /></div>

      <div className="grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-x-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{cityName(origin)} <span className="text-sky-signal">→</span> {cityName(destination)}</h1>
              <p className="mt-2 text-[15px] text-slate-300">{sub}</p>
            </div>
            <div className="lg:hidden">{action}</div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">{stats}</div>
        </div>

        <div className="relative hidden lg:block">
          <div className="absolute right-0 top-0 z-10">{action}</div>
          <svg viewBox="0 0 1000 200" className="mt-8 w-full overflow-visible">
            <defs>
              <linearGradient id="rb-trail" gradientUnits="userSpaceOnUse" x1="90" y1="0" x2="910" y2="0"><stop offset="0" stopColor="var(--trail-a)" /><stop offset="1" stopColor="var(--trail-b)" /></linearGradient>
              <filter id="rb-glow" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
              <path id="rb-arc" d={ARC} />
            </defs>
            <g key={origin + destination}>
              <path d={ARC} fill="none" stroke="url(#rb-trail)" strokeWidth="8" filter="url(#rb-glow)" opacity="var(--trail-glow)" />
              <path d={ARC} fill="none" stroke="url(#rb-trail)" strokeWidth="3" strokeLinecap="round" pathLength={1000} style={{ strokeDasharray: 1000, strokeDashoffset: still ? 0 : 1000, animation: still ? "none" : "dash 1.4s var(--ease-out) forwards" }} />
              <path d={ARC} fill="none" stroke="var(--march)" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 14" style={{ animation: still ? "none" : "march 1.2s linear infinite" }} />
              {[[90, origin, "#38bdf8"], [910, destination, "#fbbf24"]].map(([x, code, c], i) => (
                <g key={i} transform={`translate(${x} 150)`}>
                  <circle r="16" fill={c as string} opacity="0.2">{!still && <animate attributeName="r" values="8;20;8" dur="2.4s" begin={`${i * 1.2}s`} repeatCount="indefinite" />}</circle>
                  <circle r="7" fill={c as string} stroke="var(--pin-ring)" strokeWidth="3" />
                  <text y="44" textAnchor="middle" fontSize="26" fontWeight="800" fill="var(--tag-text)" fontFamily="var(--font-mono)">{code as string}</text>
                </g>
              ))}
              {!still && (
                <g opacity="0">
                  <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.06;0.74;0.8;1" dur="5s" repeatCount="indefinite" />
                  <g transform="translate(-22 -22) scale(1.85)" style={{ filter: "drop-shadow(0 5px 6px var(--plane-shadow))" }}><path d="M21.5 11.2 14 9.6 9.9 2.6H7.8l2 7.2-4.6-.5-1.6-2.3H2.2l1 4-1 4h1.4l1.6-2.3 4.6-.5-2 7.2h2.1L14 14.4l7.5-1.6c.7-.2.7-1.4 0-1.6Z" fill="var(--plane)" stroke="var(--plane-edge)" strokeWidth="0.6" strokeLinejoin="round" /></g>
                  <animateMotion dur="5s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="spline" keySplines="0.45 0 0.3 1;0 0 1 1"><mpath href="#rb-arc" /></animateMotion>
                </g>
              )}
            </g>
          </svg>
        </div>
      </div>
    </section>
  )
}

export const Stat = ({ icon, children, tone = "" }: { icon: ReactNode; children: ReactNode; tone?: string }) => (
  <span className={`inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-1.5 text-[13px] font-semibold text-ink backdrop-blur [&_svg]:h-4 [&_svg]:w-4 ${tone}`}>{icon}{children}</span>
)
