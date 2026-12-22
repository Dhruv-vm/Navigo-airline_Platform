"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

const clock = () => performance.now()

/**
 * A button for actions that can't be undone: it only fires after being held for `ms`.
 * The fill shows progress; letting go early resets it. Works with mouse, touch, and Space/Enter held down.
 */
export default function HoldButton({ onConfirm, children, ms = 1600, disabled = false, tone = "danger", className = "" }:
  { onConfirm: () => void; children: ReactNode; ms?: number; disabled?: boolean; tone?: "danger" | "primary"; className?: string }) {
  const [progress, setProgress] = useState(0)
  const [hint, setHint] = useState(false)
  const start = useRef<number | null>(null)
  const frame = useRef<number | null>(null)
  const fired = useRef(false)

  const stop = (reset = true) => {
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = null
    if (start.current !== null && !fired.current && reset) {
      // A quick tap: explain instead of doing nothing silently.
      if (clock() - start.current < 300) setHint(true)
      setProgress(0)
    }
    start.current = null
  }
  const tick = () => {
    if (start.current === null) return
    const p = Math.min(1, (clock() - start.current) / ms)
    setProgress(p)
    if (p >= 1) {
      fired.current = true
      stop(false)
      if (typeof navigator !== "undefined") navigator.vibrate?.(30)
      onConfirm()
      return
    }
    frame.current = requestAnimationFrame(tick)
  }
  const begin = () => {
    if (disabled || start.current !== null || fired.current) return
    setHint(false)
    start.current = clock()
    frame.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current) }, [])
  useEffect(() => { if (!disabled) fired.current = false }, [disabled])

  const fill = tone === "danger" ? "bg-alert" : "bg-amber-glow"
  const pct = Math.round(progress * 100)
  return (
    <div className={className}>
      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin() }}
        onPointerUp={() => stop()}
        onPointerCancel={() => stop()}
        onPointerLeave={() => stop()}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); begin() } }}
        onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") stop() }}
        onContextMenu={(e) => e.preventDefault()}
        aria-describedby="hold-hint"
        className={`relative flex min-h-12 w-full touch-none select-none items-center justify-center overflow-hidden rounded-full border px-5 text-[15px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tone === "danger" ? "border-alert/60 text-alert" : "border-amber-glow/60 text-ink"}`}
      >
        <span className="relative">{children}</span>
        {/* The filled part: same label in white, clipped to the fill, so the text stays readable on both colours. */}
        <span aria-hidden className={`absolute inset-0 flex items-center justify-center px-5 ${fill} ${tone === "danger" ? "text-[#fff]" : "text-on-fill"}`} style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}>{children}</span>
      </button>
      <p id="hold-hint" aria-live="polite" className={`mt-2 text-center text-[12px] ${hint ? "font-semibold text-alert" : "text-muted"}`}>
        {hint ? "Keep holding until the bar fills." : "Press and hold to confirm. Let go to stop."}
      </p>
    </div>
  )
}
