"use client"

import { useRef, useState } from "react"
import { LogoMark } from "@/components/logo"
import { cardNumberDisplay, type CardBrand } from "./cardUtils"

/**
 * The card you're paying with, drawn live: number, name and expiry appear as you type,
 * the brand is detected from the first digits, and the card turns over when you reach the CVV.
 * It tilts towards the mouse. Nothing here leaves the browser.
 */
export function PaymentCard({ name, numberDigits, expiry, cvv, brand, flipped }: { name: string; numberDigits: string; expiry: string; cvv: string; brand: CardBrand; flipped: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tilt, setTilt] = useState({ x: 0, y: 0, gx: 50, gy: 30 })
  const move = (e: React.MouseEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
    setTilt({ x: (py - 0.5) * -14, y: (px - 0.5) * 18, gx: px * 100, gy: py * 100 })
  }
  const groups = cardNumberDisplay(numberDigits, brand).split(" ")
  const cvvLen = brand === "amex" ? 4 : 3
  const face = "absolute inset-0 overflow-hidden rounded-[22px] [backface-visibility:hidden] [-webkit-backface-visibility:hidden]"

  return (
    <div ref={ref} onMouseMove={move} onMouseLeave={() => setTilt({ x: 0, y: 0, gx: 50, gy: 30 })} className="scheme-dark mx-auto w-full max-w-[400px] select-none [perspective:1400px]" aria-hidden>
      <div style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`, transition: "transform 250ms var(--ease-out)", transformStyle: "preserve-3d" }}>
        <div className="relative aspect-[1.586/1] w-full" style={{ transform: `rotateY(${flipped ? 180 : 0}deg)`, transition: "transform 700ms var(--ease-spring)", transformStyle: "preserve-3d" }}>
          {/* Front */}
          <div className={`${face} pay-card`}>
            <svg className="absolute inset-0 h-full w-full opacity-[0.12]" viewBox="0 0 400 252" preserveAspectRatio="none">
              {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M -20 ${20 + i * 20} C 130 ${i * 14}, 270 ${250 - i * 14}, 420 ${20 + i * 20}`} stroke="#fcd34d" strokeWidth="0.7" fill="none" />)}
            </svg>
            <div className="absolute inset-0 transition-[background] duration-200" style={{ background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgb(255 255 255 / 0.18), transparent 45%)` }} />
            <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-amber-glow/25 blur-3xl" />
            <div className="relative flex h-full flex-col justify-between p-[7%]">
              <div className="flex items-start justify-between">
                <span className="flex items-center gap-2.5"><LogoMark size={30} /><span><span className="block font-brand text-[14px] font-bold leading-none tracking-wide text-[#fcd34d]">NAVIGO</span><span className="mt-1 block text-[10px] font-semibold text-slate-300">Travel card</span></span></span>
                <Brand brand={brand} />
              </div>
              <div className="flex items-center gap-3">
                <span className="relative h-9 w-12 overflow-hidden rounded-md bg-gradient-to-br from-[#fde68a] via-[#fbbf24] to-[#b45309] shadow-inner">
                  <span className="absolute inset-[3px] rounded-[4px] border border-[#92400e]/40" /><span className="absolute inset-y-0 left-1/3 w-px bg-[#92400e]/40" /><span className="absolute inset-y-0 left-2/3 w-px bg-[#92400e]/40" /><span className="absolute inset-x-0 top-1/2 h-px bg-[#92400e]/40" />
                </span>
                <svg viewBox="0 0 24 24" className="h-6 w-6 rotate-90 text-white/60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8.5 16.5a5 5 0 0 1 0-9" /><path d="M12 19a9 9 0 0 1 0-14" /><path d="M15.5 21.5a13 13 0 0 1 0-19" /></svg>
              </div>
              <div>
                <p className="flex gap-3 whitespace-nowrap font-board text-[clamp(15px,4.6vw,21px)] font-bold tracking-[0.06em] text-white">
                  {groups.map((g, i) => <span key={i}>{g.split("").map((c, k) => <span key={k} className={c === "•" ? "text-white/30" : "inline-block animate-[pop-in_220ms_var(--ease-out)]"}>{c}</span>)}</span>)}
                </p>
                <div className="mt-3 flex items-end justify-between gap-4">
                  <div className="min-w-0"><p className="text-[10px] font-semibold text-slate-400">Card holder</p><p className="truncate text-[14px] font-semibold uppercase tracking-wide text-white">{name.trim() || "Your name"}</p></div>
                  <div className="text-right"><p className="text-[10px] font-semibold text-slate-400">Expires</p><p className="font-board text-[14px] font-bold text-white">{expiry || "MM/YY"}</p></div>
                </div>
              </div>
            </div>
          </div>
          {/* Back */}
          <div className={`${face} pay-card`} style={{ transform: "rotateY(180deg)" }}>
            <div className="mt-[8%] h-[18%] w-full bg-[#060b1c]" />
            <div className="mx-[7%] mt-[7%] flex h-[16%] items-center justify-between rounded-md bg-[#efe9d8] px-3">
              <span className="text-[11px] italic text-[#6b6455]">Authorised signature</span>
              <span className="rounded bg-[#fff] px-3 py-1 font-board text-[15px] font-bold tracking-[0.25em] text-[#0b1730]">{cvv.padEnd(cvvLen, "•")}</span>
            </div>
            <p className="mx-[7%] mt-3 text-[10px] leading-relaxed text-slate-400">Test card for the Navigo demo. The three digits on the back are the CVV.</p>
            <div className="absolute bottom-[7%] left-[7%] flex items-center gap-2 opacity-80"><LogoMark size={22} /><span className="font-brand text-[11px] font-bold text-[#fcd34d]">NAVIGO</span></div>
            <div className="absolute bottom-[7%] right-[7%]"><Brand brand={brand} /></div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Brand({ brand }: { brand: CardBrand }) {
  if (brand === "visa") return <span className="font-brand text-[22px] font-bold italic tracking-tight text-white">VISA</span>
  if (brand === "mastercard") return <span className="flex"><span className="h-7 w-7 rounded-full bg-[#eb001b]/90" /><span className="-ml-3 h-7 w-7 rounded-full bg-[#f79e1b]/90 mix-blend-screen" /></span>
  if (brand === "amex") return <span className="rounded-md border border-[#fcd34d]/50 bg-[#1e3a8a] px-2 py-1 text-[11px] font-extrabold tracking-wider text-[#fcd34d]">AMEX</span>
  if (brand === "rupay") return <span className="text-right"><span className="block text-[17px] font-extrabold italic leading-none text-white">RuPay</span><span className="mt-1 block h-[3px] w-10 rounded-full bg-gradient-to-r from-[#fb923c] to-[#22c55e]" /></span>
  return <span className="h-7 w-11 rounded-md border border-white/20 bg-white/10" />
}
