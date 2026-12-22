"use client"

import { setTheme, useTheme } from "@/lib/theme"

/** Sun and moon drawn as one shape: the moon's bite slides in and the rays fold away. */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme()
  const dark = theme === "dark"
  return (
    <button
      type="button"
      onClick={(e) => setTheme(dark ? "light" : "dark", { x: e.clientX, y: e.clientY })}
      aria-label={dark ? "Switch to bright mode" : "Switch to dark mode"}
      title={dark ? "Bright mode" : "Dark mode"}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-white/[0.07] hover:text-white ${className}`}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <mask id="moon-bite">
          <rect width="24" height="24" fill="#fff" />
          <circle cx={dark ? 17 : 30} cy={dark ? 7 : 0} r="7" fill="#000" style={{ transition: "cx 420ms var(--ease-out), cy 420ms var(--ease-out)" }} />
        </mask>
        <circle cx="12" cy="12" r={dark ? 8 : 4.5} fill="currentColor" stroke="none" mask="url(#moon-bite)" style={{ transition: "r 420ms var(--ease-out)" }} />
        <g style={{ transformOrigin: "12px 12px", transition: "transform 420ms var(--ease-out), opacity 300ms ease", transform: dark ? "rotate(-60deg) scale(0.4)" : "none", opacity: dark ? 0 : 1 }}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="12" y1="2.5" x2="12" y2="4.2" transform={`rotate(${a} 12 12)`} />)}
        </g>
      </svg>
    </button>
  )
}
