"use client"

import { useEffect, useState } from "react"
import { cityName } from "@/lib/airports"
import SkyScene from "@/components/sky-scene"

// Route geometry, in a 1200 x 400 band pinned to the top of the hero (never scaled past 1.2x). The arc stays right of the headline and above the search box.
const A = { x: 790, y: 262 }, B = { x: 1130, y: 168 }, C = { x: 950, y: 30 }
const ARC = `M ${A.x} ${A.y} Q ${C.x} ${C.y} ${B.x} ${B.y}`
const MID = { x: 0.25 * A.x + 0.5 * C.x + 0.25 * B.x, y: 0.25 * A.y + 0.5 * C.y + 0.25 * B.y }


function Tag({ x, y, code, below, left }: { x: number; y: number; code: string; below?: boolean; left?: boolean }) {
  const city = cityName(code)
  const w = Math.max(96, city.length * 10.5 + 62)
  const tx = left ? x - 18 : x - w / 2
  const ty = left ? y + 22 : below ? y + 22 : y - 66
  return (
    <g transform={`translate(${tx} ${ty})`}>
      <rect width={w} height="44" rx="22" fill="var(--tag-bg)" stroke="var(--tag-line)" style={{ filter: "drop-shadow(0 8px 18px var(--tag-shadow))" }} />
      <text x="18" y="28" fontSize="17" fontWeight="800" fill="var(--tag-text)" fontFamily="var(--font-sans)">{city}</text>
      <text x={w - 16} y="28" textAnchor="end" fontSize="13" fontWeight="700" fill="var(--tag-code)" fontFamily="var(--font-mono)">{code}</text>
    </g>
  )
}

function Plane() {
  return (
    <g transform="translate(-24 -24) scale(2)">
      <path d="M21.5 11.2 14 9.6 9.9 2.6H7.8l2 7.2-4.6-.5-1.6-2.3H2.2l1 4-1 4h1.4l1.6-2.3 4.6-.5-2 7.2h2.1L14 14.4l7.5-1.6c.7-.2.7-1.4 0-1.6Z"
        fill="var(--plane)" stroke="var(--plane-edge)" strokeWidth="0.6" strokeLinejoin="round" />
    </g>
  )
}

/** Day or night sky behind the home search. The plane keeps flying the chosen route, and starts over when the route changes. */
export default function HeroSky({ origin, destination, price }: { origin: string; destination: string; price?: number | null }) {
  const [still, setStill] = useState(false)
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setStill(m.matches)
    on(); m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  const key = origin + destination
  const label = price ? `from ₹${Math.round(price).toLocaleString("en-IN")}` : null

  return (
    <div aria-hidden className="hero-sky absolute inset-0 -z-10 overflow-hidden">
      <SkyScene seed={3} height={760} deck={250} puffs={3} orb={{ right: "40%", top: 56 }} />

      <svg className="absolute inset-x-0 top-0 h-[480px] w-full max-lg:hidden" viewBox="0 0 1200 400" preserveAspectRatio="xMaxYMin meet">
        <defs>
          <linearGradient id="trail" gradientUnits="userSpaceOnUse" x1={A.x} y1="0" x2={B.x} y2="0"><stop offset="0" stopColor="var(--trail-a)" /><stop offset="1" stopColor="var(--trail-b)" /></linearGradient>
          <filter id="glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
          <path id="flight-arc" d={ARC} />
        </defs>
        <g key={key}>
          <path d={ARC} fill="none" stroke="url(#trail)" strokeWidth="9" strokeLinecap="round" filter="url(#glow)" opacity="var(--trail-glow)" />
          <path d={ARC} fill="none" stroke="url(#trail)" strokeWidth="3" strokeLinecap="round" pathLength={1000}
            style={{ strokeDasharray: 1000, strokeDashoffset: still ? 0 : 1000, animation: still ? "none" : "dash 1.6s var(--ease-out) 0.15s forwards" }} />
          <path d={ARC} fill="none" stroke="var(--march)" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 14"
            style={{ animation: still ? "none" : "march 1.2s linear infinite", opacity: 0.9 }} />

          {[A, B].map((p, i) => (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <circle r="18" fill={i ? "rgb(251 191 36 / 0.22)" : "rgb(56 189 248 / 0.22)"}>{!still && <animate attributeName="r" values="9;24;9" dur="2.4s" begin={`${i * 1.2}s`} repeatCount="indefinite" />}{!still && <animate attributeName="opacity" values="1;0.2;1" dur="2.4s" begin={`${i * 1.2}s`} repeatCount="indefinite" />}</circle>
              <circle r="7.5" fill={i ? "#fbbf24" : "#38bdf8"} stroke="var(--pin-ring)" strokeWidth="3.5" />
            </g>
          ))}
          <Tag x={A.x} y={A.y} code={origin} left />
          <Tag x={B.x - 20} y={B.y} code={destination} below />

          {label && (
            <g transform={`translate(${MID.x - 4} ${MID.y + 68})`}><g key={label} style={{ animation: still ? "none" : "pop-in 500ms var(--ease-spring) 1.4s both", transformBox: "fill-box", transformOrigin: "center" }}>
              <rect x={-(label.length * 5.2 + 20)} y="-18" width={label.length * 10.4 + 40} height="36" rx="18" fill="#fbbf24" style={{ filter: "drop-shadow(0 8px 16px rgb(217 119 6 / 0.35))" }} />
              <text textAnchor="middle" y="6" fontSize="15" fontWeight="800" fill="#10131c" fontFamily="var(--font-sans)">{label}</text>
            </g></g>
          )}

          {still ? (
            <g transform={`translate(${B.x - 60} ${B.y - 18}) rotate(28)`}><Plane /></g>
          ) : (
            <g opacity="0">
              <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.06;0.72;0.8;1" dur="6s" begin="0.4s" repeatCount="indefinite" />
              <g style={{ filter: "drop-shadow(0 6px 8px var(--plane-shadow))" }}><Plane /></g>
              <animateMotion dur="6s" begin="0.4s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;0.78;1" calcMode="spline" keySplines="0.45 0 0.3 1;0 0 1 1"><mpath href="#flight-arc" /></animateMotion>
            </g>
          )}
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-canvas to-transparent" />
    </div>
  )
}
