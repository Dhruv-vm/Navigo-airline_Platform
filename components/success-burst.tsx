"use client"

const COLORS = ["#38bdf8", "#fbbf24", "#34d399", "#60a5fa", "#f59e0b"]
const BITS = Array.from({ length: 26 }, (_, i) => {
  const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.2
  const d = 90 + (i % 5) * 26
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 30, rot: (i % 2 ? 1 : -1) * (120 + i * 17), c: COLORS[i % COLORS.length], w: i % 3 ? 8 : 6, h: i % 3 ? 4 : 10, delay: (i % 4) * 25 }
})

/** A drawn check mark with one burst of brand-coloured confetti. Plays once. */
export default function SuccessBurst() {
  return (
    <div className="relative mx-auto grid h-24 w-24 place-items-center" aria-hidden>
      {BITS.map((b, i) => (
        <span key={i} className="absolute left-1/2 top-1/2 rounded-[2px]"
          style={{ width: b.w, height: b.h, background: b.c, ["--dx" as string]: `${b.dx}px`, ["--dy" as string]: `${b.dy}px`, ["--rot" as string]: `${b.rot}deg`, animation: `burst 900ms var(--ease-out) ${380 + b.delay}ms both` }} />
      ))}
      <span className="absolute inset-0 rounded-full bg-clear/15" style={{ animation: "pop-in 500ms var(--ease-spring) both" }} />
      <svg viewBox="0 0 52 52" className="relative h-20 w-20">
        <circle cx="26" cy="26" r="23" fill="none" stroke="var(--color-clear)" strokeWidth="3" style={{ ["--len" as string]: 145, strokeDasharray: 145, animation: "draw 600ms var(--ease-out) both" }} />
        <path d="M15 27l7 7 15-16" fill="none" stroke="var(--color-clear)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" style={{ ["--len" as string]: 40, strokeDasharray: 40, animation: "draw 380ms var(--ease-out) 480ms both" }} />
      </svg>
    </div>
  )
}
