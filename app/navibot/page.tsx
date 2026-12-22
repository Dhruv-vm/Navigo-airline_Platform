import type { Metadata } from "next"
import { BadgeIndianRupee, CalendarSearch, Compass, Luggage, Radar, Ticket } from "lucide-react"
import Shell from "@/components/shell"
import NaviBotChat from "@/components/navibot-chat"
import { LogoMark } from "@/components/logo"
import { airports } from "@/lib/airports"

export const metadata: Metadata = { title: "NaviBot" }

const CAN: [React.ReactNode, string, string][] = [
  [<BadgeIndianRupee key="f" />, "Live fares", "Any route, any date, bookable in the chat"],
  [<CalendarSearch key="c" />, "Cheapest day", "The lowest fare across the next month"],
  [<Compass key="t" />, "Trip ideas", "Where you can fly from a city, cheapest first"],
  [<Ticket key="b" />, "Your bookings", "Seats, gates and PNRs once you log in"],
  [<Radar key="s" />, "Flight status", "Type a flight number like 6E-101"],
  [<Luggage key="h" />, "Travel help", "Baggage, seats, refunds and face check-in"],
]

export default function NaviBotPage() {
  return (
    <Shell footer={false}>
      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="rise space-y-5 max-lg:order-2">
          <div className="panel relative overflow-hidden p-6">
            <div aria-hidden className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sky-signal/20 blur-2xl" />
            <span className="relative inline-grid place-items-center rounded-full shadow-[0_0_0_8px_rgb(56_189_248/0.12),0_0_40px_rgb(56_189_248/0.35)]" style={{ animation: "breathe 3.2s ease-in-out infinite" }}><LogoMark size={64} /></span>
            <h1 className="relative mt-4 text-3xl font-extrabold tracking-tight text-white">Ask NaviBot</h1>
            <p className="relative mt-1.5 text-[15px] leading-relaxed text-muted">Your travel assistant. Ask in plain words, like you would at the counter.</p>
            <ul className="relative mt-5 space-y-3">
              {CAN.map(([icon, t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-signal/12 text-sky-signal [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>
                  <span><span className="block text-[14px] font-bold text-ink">{t}</span><span className="text-[12px] text-muted">{d}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <div className="panel p-5">
            <p className="text-[13px] font-bold text-ink">Flies between {airports.length} cities</p>
            <div className="mt-3 flex flex-wrap gap-1.5">{airports.map((a) => <span key={a.code} className="chip"><span className="font-board text-sky-signal">{a.code}</span> {a.city}</span>)}</div>
          </div>
        </aside>
        <div className="panel rise flex h-[min(760px,calc(100dvh-150px))] min-h-[480px] flex-col overflow-hidden" style={{ animationDelay: "80ms" }}><NaviBotChat /></div>
      </div>
    </Shell>
  )
}
