import { query, queryOne } from "@/lib/db"
import { airports } from "@/lib/airports"
import { lowestFares, MAX_DAYS_AHEAD } from "@/lib/inventory"
import { searchFlights, type FoundFlight } from "@/lib/search"
import { cheapestFrom } from "@/lib/deals"
import { BAGGAGE, seatPriceFrom } from "@/lib/cabins"
import { allIn, dateIST, deriveFlightNumber, formatDate, formatTime, inr } from "@/lib/flight-utils"

/* ─────────────────────────── Types shared with the chat UI ─────────────────────────── */

export type Slot = "early" | "morning" | "afternoon" | "evening" | "night"
export type Sort = "best" | "price" | "fast" | "early" | "late"
/** What the conversation is currently about. The UI sends it back with every message, so follow-ups work. */
export type Ctx = { origin?: string; destination?: string; date?: string; pax?: number; slot?: Slot | null; sort?: Sort; maxPrice?: number | null; nonstop?: boolean; airline?: string | null; ask?: "from" | "to" }

export type ChatFlight = FoundFlight
export type Widget =
  | { type: "flights"; origin: string; destination: string; date: string; pax: number; total: number; flights: ChatFlight[]; href: string }
  | { type: "fares"; origin: string; destination: string; fares: { date: string; price: number | null }[] }
  | { type: "deals"; origin: string; deals: { destination: string; city: string; date: string; price: number }[] }
  | { type: "trips"; trips: Trip[] }
  | { type: "status"; flight: { number: string; airline: string; route: string; date: string; departs: string; arrives: string; gate: string; status: string } }
  | { type: "links"; links: { label: string; href: string }[] }
export type Trip = { pnr: string; status: string; route: string; cities: string; date: string; time: string; flight: string; seats: string; gate: string; flightStatus: string }
export type Reply = { reply: string; widget?: Widget; suggestions?: string[]; ctx?: Ctx }

/* ─────────────────────────── Reading the message ─────────────────────────── */

const ALIASES: [string, string][] = [
  ["bangalore", "BLR"], ["bengaluru", "BLR"], ["blr", "BLR"], ["bombay", "BOM"], ["mumbai", "BOM"], ["madras", "MAA"], ["chennai", "MAA"],
  ["calcutta", "CCU"], ["kolkata", "CCU"], ["new delhi", "DEL"], ["delhi", "DEL"], ["hyderabad", "HYD"], ["dubai", "DXB"],
  ["singapore", "SIN"], ["san francisco", "SFO"], ["san fran", "SFO"], ["bay area", "SFO"], ["sf", "SFO"],
  ...airports.map((a) => [a.code.toLowerCase(), a.code] as [string, string]),
]
const ELSEWHERE = ["goa", "pune", "jaipur", "ahmedabad", "kochi", "cochin", "lucknow", "chandigarh", "srinagar", "varanasi", "london", "bangkok", "new york", "paris", "bali", "tokyo", "abu dhabi", "doha", "kathmandu", "colombo", "maldives", "leh", "amritsar", "indore", "bhubaneswar", "guwahati", "patna", "nagpur", "trivandrum", "thiruvananthapuram", "udaipur", "port blair", "dehradun"]
const AIRLINES: [RegExp, string][] = [[/\bindigo\b|\b6e\b/, "IndiGo"], [/air ?india/, "Air India"], [/akasa/, "Akasa Air"], [/emirates/, "Emirates"], [/qatar/, "Qatar Airways"], [/singapore airlines|\bsia\b/, "Singapore Airlines"], [/navigo airlines/, "Navigo Airlines"]]
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, a: 1, couple: 2 }
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

export const city = (code?: string) => airports.find((a) => a.code === code)?.city ?? code ?? ""
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay()
const day = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short" })
export const searchHref = (o: string, d: string, date: string, pax = 1) => `/flights?origin=${o}&destination=${d}&depart=${date}&pax=${pax}&mode=oneway`

/** Cities in the order they appear. "to X" or "for X" marks the destination, "from X" the origin. */
function findCities(t: string) {
  const hits: { code: string; at: number; role: "to" | "from" | null }[] = []
  for (const [name, code] of ALIASES) {
    const m = new RegExp(`(?:^|[^a-z])(${name})(?![a-z])`).exec(t)
    if (!m || hits.some((h) => h.code === code)) continue
    const at = m.index + m[0].indexOf(m[1])
    const before = t.slice(0, at)
    hits.push({ code, at, role: /\b(to|for|into|towards|reach|→|->)\s*$/.test(before) ? "to" : /\b(from|leaving|departing|ex)\s*$/.test(before) ? "from" : null })
  }
  hits.sort((a, b) => a.at - b.at)
  const unknown = ELSEWHERE.find((c) => new RegExp(`\\b${c}\\b`).test(t))
  return { hits, unknown }
}

function findDate(t: string, base?: string): string | null {
  const today = dateIST()
  const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (iso) return iso[1]
  if (/\bday after (tomorrow|tmrw)\b/.test(t)) return dateIST(2)
  if (/\btoday\b|\btonight\b/.test(t)) return today
  if (/\btomorrow\b|\btmrw\b|\btmr\b/.test(t)) return dateIST(1)
  const inN = t.match(/\bin (\d{1,2}|a|one|two|three|four|five|six|seven) (day|days|week|weeks)\b/)
  if (inN) { const n = Number(inN[1]) || WORDS[inN[1]] || 1; return dateIST(inN[2].startsWith("week") ? n * 7 : n) }
  if (/\bnext week\b/.test(t)) return dateIST(7)
  if (/\b(this )?weekend\b/.test(t)) { let d = today; while (weekday(d) !== 6) d = addDays(d, 1); return d === today && false ? d : d }
  const wd = t.match(/\b(next |this |on |coming )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(day|nesday|sday|urday|rsday)?\b/)
  if (wd) {
    const idx = DAYS.findIndex((x) => x.startsWith(wd[2].slice(0, 3)))
    let d = addDays(today, 1)
    while (weekday(d) !== idx) d = addDays(d, 1)
    if (wd[1]?.trim() === "next" && Date.parse(d) - Date.parse(today) < 3 * 86_400_000) d = addDays(d, 7)
    return d
  }
  const a = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/)
  const b = a ? null : t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/)
  const dm = a ? [Number(a[1]), MONTHS.indexOf(a[2])] : b ? [Number(b[2]), MONTHS.indexOf(b[1])] : null
  if (dm && dm[0] >= 1 && dm[0] <= 31) {
    const make = (y: number) => `${y}-${String(dm[1] + 1).padStart(2, "0")}-${String(dm[0]).padStart(2, "0")}`
    const d = make(Number(today.slice(0, 4)))
    return d >= today ? d : make(Number(today.slice(0, 4)) + 1)
  }
  const only = t.match(/\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)\b/)
  if (only) {
    const n = Number(only[1]); let d = today
    for (let i = 0; i < 62 && Number(d.slice(8)) !== n; i++) d = addDays(d, 1)
    if (Number(d.slice(8)) === n) return d
  }
  if (base && /\b(next|following) day\b|\bday after\b/.test(t)) return addDays(base, 1)
  if (base && /\b(previous|day before|earlier day)\b/.test(t)) return addDays(base, -1)
  return null
}

function findPax(t: string): number | null {
  const n = t.match(/\b(\d|one|two|three|four|five|six|seven|eight|nine)\s*(people|persons|person|adults|adult|travell?ers|passengers|pax|tickets|seats|of us)\b/)
  if (n) return Number(n[1]) || WORDS[n[1]]
  const f = t.match(/\bfor (\d|two|three|four|five|six|seven|eight|nine)\b(?!\s*(k|000|days?|nights?|am|pm|:))/)
  if (f) return Number(f[1]) || WORDS[f[1]]
  const fam = t.match(/\bfamily of (\d|three|four|five|six)\b/)
  if (fam) return Number(fam[1]) || WORDS[fam[1]]
  if (/\b(me and my|with my) (wife|husband|partner|friend|mom|dad|mother|father|son|daughter)\b|\bcouple\b/.test(t)) return 2
  if (/\b(just me|only me|solo|myself|for me)\b/.test(t)) return 1
  return null
}

function findSlot(t: string): Slot | null | undefined {
  if (/\b(any ?time|all (flights|times)|whole day|any flight)\b/.test(t)) return null
  if (/\bearly morning\b|\bred[- ]?eye\b|\bbefore 8\b/.test(t)) return "early"
  if (/\bmorning\b|\bam flights?\b|\bbefore noon\b/.test(t)) return "morning"
  if (/\bafternoon\b|\bnoon\b/.test(t)) return "afternoon"
  if (/\bevening\b|\bafter work\b/.test(t)) return "evening"
  if (/\bnight\b|\blate\b(?! fee)/.test(t)) return "night"
  return undefined
}
const SLOT_TEST: Record<Slot, (h: number) => boolean> = { early: (h) => h < 8, morning: (h) => h < 12, afternoon: (h) => h >= 12 && h < 17, evening: (h) => h >= 17 && h < 21, night: (h) => h >= 21 || h < 5 }
const SLOT_WORD: Record<Slot, string> = { early: "early-morning", morning: "morning", afternoon: "afternoon", evening: "evening", night: "night" }

function findSort(t: string): Sort | undefined {
  if (/\b(cheap|cheapest|cheaper|lowest|budget|affordable|low ?cost|least expensive|save)\b/.test(t)) return "price"
  if (/\b(fastest|quickest|shortest|fast|quick)\b/.test(t)) return "fast"
  if (/\bearliest\b|\bfirst flight\b/.test(t)) return "early"
  if (/\blatest\b|\blast flight\b/.test(t)) return "late"
  return undefined
}
function findMax(t: string): number | null | undefined {
  if (/\b(any (price|budget)|no budget)\b/.test(t)) return null
  const m = t.match(/\b(?:under|below|less than|within|max(?:imum)?|upto|up to|budget(?: of| is)?|not more than)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lakh)?\b/)
  if (!m) return undefined
  const n = Number(m[1].replace(/,/g, "")) * (m[2] ? (/^l/.test(m[2]) ? 100000 : 1000) : 1)
  return n >= 500 ? n : undefined
}

/* ─────────────────────────── Data helpers ─────────────────────────── */

async function myTrips(userId: string): Promise<Trip[]> {
  const rows = await query(
    `select b.pnr, b.status, i.travel_date, i.gate, i.status flight_status, f.id flight_id, f.airline, f.flight_number, f.origin, f.destination, f.departure_time,
       (select string_agg(seat_number, ', ' order by seat_number) from booking_seats s where s.booking_id = b.id and s.flight_instance_id = i.id) seats
     from bookings b join flight_instances i on i.id = b.depart_flight_instance_id join flights f on f.id = i.flight_id
     where b.user_id = $1 and b.status <> 'draft'
     order by (i.travel_date >= $2::date and b.status = 'confirmed') desc, abs(i.travel_date - $2::date) limit 6`, [userId, dateIST()]
  )
  return rows.map((b) => ({
    pnr: b.pnr, status: b.status, route: `${b.origin} → ${b.destination}`, cities: `${city(b.origin)} to ${city(b.destination)}`,
    date: day(b.travel_date), time: formatTime(b.departure_time), flight: b.flight_number || deriveFlightNumber(b.airline, b.flight_id),
    seats: b.seats ?? "Not picked", gate: b.gate ?? "TBA", flightStatus: String(b.flight_status).toLowerCase().replace(/_/g, " "),
  }))
}

const STATUS_WORD: Record<string, string> = { SCHEDULED: "On schedule", CHECK_IN_OPEN: "Check-in open", BOARDING: "Boarding", DELAYED: "Delayed", DEPARTED: "Departed", LANDED: "Landed", CANCELLED: "Cancelled" }

async function flightStatus(number: string): Promise<Reply | null> {
  const f = await queryOne(
    `select f.*, i.travel_date, i.gate, i.status from flights f left join flight_instances i on i.flight_id = f.id and i.travel_date between $2 and $3
     where upper(replace(f.flight_number, ' ', '')) = $1 order by i.travel_date nulls last limit 1`, [number, dateIST(), dateIST(1)]
  )
  if (!f) return null
  const date = f.travel_date ?? dateIST()
  const status = f.status ?? "SCHEDULED"
  return {
    reply: `${f.airline} **${f.flight_number}** from ${city(f.origin)} to ${city(f.destination)} on ${day(date)}: **${STATUS_WORD[status] ?? status}**.`,
    widget: { type: "status", flight: { number: f.flight_number, airline: f.airline, route: `${f.origin} → ${f.destination}`, date: day(date), departs: formatTime(f.departure_time), arrives: formatTime(f.arrival_time), gate: f.gate ?? "TBA", status } },
    suggestions: [`${city(f.origin)} to ${city(f.destination)} tomorrow`, "My trips"],
  }
}

async function deals(origin: string, maxPrice?: number | null): Promise<Reply> {
  const found = (await cheapestFrom(origin)).filter((d) => !maxPrice || d.price <= maxPrice)
  if (!found.length) return { reply: `Nothing from ${city(origin)} is under ${inr(maxPrice)} in the next three weeks. Want me to raise the budget?`, suggestions: [`Trips from ${city(origin)} under ${inr((maxPrice ?? 5000) * 2).replace("₹", "₹")}`, "Any price"], ctx: { origin } }
  return {
    reply: `Here's where you can fly from **${city(origin)}**${maxPrice ? ` under **${inr(maxPrice)}**` : ""} in the next three weeks, cheapest first. Tap one to see flights.`,
    widget: { type: "deals", origin, deals: found.slice(0, 8) },
    suggestions: [maxPrice ? "Any price" : `Under ${inr(Math.round(found[Math.floor(found.length / 2)].price / 1000) * 1000)}`, "My trips"],
    ctx: { origin, maxPrice: maxPrice ?? null },
  }
}

/* ─────────────────────────── The conversation ─────────────────────────── */

function pickFlights(all: FoundFlight[], c: Ctx) {
  const hour = (f: FoundFlight) => Number(String(f.departure_time).slice(0, 2))
  let list = all.filter((f) => (!c.slot || SLOT_TEST[c.slot](hour(f))) && (!c.nonstop || !f.stops) && (!c.maxPrice || allIn(f) <= c.maxPrice) && (!c.airline || f.airline === c.airline) && f.available_seats >= (c.pax ?? 1))
  const by: Record<Sort, (a: FoundFlight, b: FoundFlight) => number> = {
    best: () => 0, price: (a, b) => allIn(a) - allIn(b), fast: (a, b) => a.duration_minutes - b.duration_minutes,
    early: (a, b) => String(a.departure_time).localeCompare(b.departure_time), late: (a, b) => String(b.departure_time).localeCompare(a.departure_time),
  }
  list = [...list].sort(by[c.sort ?? "best"])
  return list
}

async function flightsReply(c: Required<Pick<Ctx, "origin" | "destination" | "date" | "pax">> & Ctx): Promise<Reply> {
  const all = await searchFlights(c.origin, c.destination, c.date)
  const route = `${city(c.origin)} to ${city(c.destination)}`
  const href = searchHref(c.origin, c.destination, c.date, c.pax)
  if (!all.length) {
    return {
      reply: `No seats are left from ${route} on ${day(c.date)}. Here are the cheapest days nearby.`,
      widget: { type: "fares", origin: c.origin, destination: c.destination, fares: await lowestFares(c.origin, c.destination, 10, c.date < dateIST(3) ? dateIST() : addDays(c.date, -3)) },
      ctx: c,
    }
  }
  const list = pickFlights(all, c)
  const filters = [c.slot && SLOT_WORD[c.slot], c.nonstop && "non-stop", c.airline, c.maxPrice && `under ${inr(c.maxPrice)}`].filter(Boolean).join(", ")
  const cheapest = Math.min(...all.map(allIn))
  const tips: string[] = []
  if (!c.slot) tips.push("Morning flights only", "Evening flights")
  else tips.push("Any time of day")
  tips.push(c.sort === "price" ? "Fastest first" : "Cheapest first", "Next day", "Cheapest day this month", "Return flight")
  if (all.some((f) => f.stops) && !c.nonstop) tips.push("Non-stop only")
  if ((c.pax ?? 1) === 1) tips.push("For 2 travellers")

  if (!list.length) {
    const near = pickFlights(all, { ...c, slot: null, maxPrice: null, airline: null, nonstop: false }).slice(0, 4)
    return {
      reply: `Nothing ${filters} from ${route} on ${day(c.date)}. These are the closest options, from **${inr(cheapest)}**.`,
      widget: { type: "flights", origin: c.origin, destination: c.destination, date: c.date, pax: c.pax, total: all.length, flights: near, href },
      suggestions: [c.slot && "Any time of day", c.maxPrice && "Any price", c.airline && "Any airline", c.nonstop && "With stops is fine", "Next day", "Cheapest day this month"].filter((x): x is string => !!x).slice(0, 5), ctx: c,
    }
  }
  const low = Math.min(...list.map(allIn))
  const sortWord = c.sort === "price" ? "Cheapest first." : c.sort === "fast" ? "Shortest first." : c.sort === "early" ? "Earliest first." : c.sort === "late" ? "Latest first." : "Best mix of price and time first."
  return {
    reply: `**${list.length} ${filters ? `${filters} ` : ""}flight${list.length === 1 ? "" : "s"}** from ${route} on ${day(c.date)}, from **${inr(low)}** per adult with taxes. ${sortWord}${c.pax > 1 ? ` Prices are per adult, for ${c.pax} travellers.` : ""}`,
    widget: { type: "flights", origin: c.origin, destination: c.destination, date: c.date, pax: c.pax, total: list.length, flights: list.slice(0, 6), href },
    suggestions: tips.slice(0, 6), ctx: c,
  }
}

async function faresReply(c: Ctx & { origin: string; destination: string }): Promise<Reply> {
  const fares = await lowestFares(c.origin, c.destination, 30, dateIST(1))
  const ok = fares.filter((f) => f.price !== null)
  if (!ok.length) return { reply: `Navigo doesn't fly from ${city(c.origin)} to ${city(c.destination)} in the next month.`, ctx: c }
  const best = ok.reduce((a, b) => (b.price! < a.price! ? b : a))
  const high = Math.max(...ok.map((f) => f.price!))
  return {
    reply: `The cheapest day from ${city(c.origin)} to ${city(c.destination)} in the next month is **${day(best.date)}**, from **${inr(best.price)}**${high - best.price! > 200 ? `. That's ${inr(high - best.price!)} less than the most expensive day` : ""}. Tap a day to see its flights.`,
    widget: { type: "fares", origin: c.origin, destination: c.destination, fares },
    suggestions: [`Flights on ${formatDate(best.date, { day: "numeric", month: "short" })}`, "Return flight"], ctx: { ...c, date: best.date },
  }
}

const HELP: [RegExp, Reply | ((t: string) => Promise<Reply>)][] = [
  [/digi ?yatra|face|biometric|web check|check[- ]?in|boarding pass/, {
    reply: "Face check-in takes about a minute:\n- Find your booking and pick a traveller\n- Look at the camera and turn your head once, so we know it's really you\n- Save the QR pass\n\nAt the gate the camera matches your face to that scan. We keep an encrypted set of numbers, never a photo, and erase it 12 hours after your flight leaves.",
    widget: { type: "links", links: [{ label: "Check in now", href: "/check-in" }, { label: "My trips", href: "/my-trips" }] }, suggestions: ["My trips", "Baggage allowance"],
  }],
  [/bag|luggage|baggage|kg\b|add-?on|lounge|meal|food|wi-?fi|priority|insurance|extra/, async () => {
    const addons = await query<{ name: string; price: number }>("select name, price from addons where active order by sort_order")
    return { reply: `Every fare includes a ${BAGGAGE.cabinKg} kg cabin bag and ${BAGGAGE.checkInKg} kg check-in bag. You can add these after picking seats:\n${addons.map((a) => `- ${a.name}: from **${inr(a.price)}**`).join("\n")}`, suggestions: ["Delhi to Bengaluru tomorrow", "How does check-in work?"] }
  }],
  [/\bseat|window|aisle|legroom|business class|first class|premium/, async () => {
    const p = seatPriceFrom()
    return { reply: `You pick your exact seat after entering traveller details. Seats start at **${inr(p.economy)}** in economy, **${inr(p.premium_economy)}** in premium economy, **${inr(p.business)}** in business and **${inr(p.first)}** in first. If you'd rather not choose, we can pick seats together for you.`, suggestions: ["Delhi to Mumbai tomorrow", "Baggage allowance"] }
  }],
  [/cancel|refund|reschedul|change (my )?(flight|date|booking)/, { reply: "Cancellations and refunds go through the Navigo reservations desk. Have your PNR ready. Your seats are released the moment a booking is cancelled.", widget: { type: "links", links: [{ label: "Find my PNR", href: "/my-trips" }] } }],
  [/\bpoint|loyalty|reward|navpoint|coupon|offer|discount|promo/, { reply: "You earn **NavPoints** on every booking. Two points take ₹1 off, and you can use them on the payment page. There are no promo codes right now.", suggestions: ["My trips", "Cheapest trips from Delhi"] }],
  [/\bpay|upi|card|payment|emi\b/, { reply: "You can pay by UPI or card. Navigo is a demonstration project, so payments run in test mode: use UPI ID **success@navigo** or any test card.", suggestions: ["Delhi to Bengaluru tomorrow"] }],
  [/passport|visa|document|id proof|aadhaar/, { reply: "For flights within India, carry a government photo ID. For Dubai, Singapore and San Francisco you need a passport and the visa that country asks for. Check the embassy website before you book." }],
]

const GREETING = /^(hi|hii+|hey|hello|yo|namaste|good (morning|afternoon|evening)|sup|hola)\b/
const THANKS = /^(thanks|thank you|thx|ty|great|awesome|cool|perfect|nice|ok|okay)\b/

/** The city this traveller usually flies from: the origin of their latest booking. */
async function homeCity(userId: string | null): Promise<string | null> {
  if (!userId) return null
  const r = await queryOne<{ origin: string }>(
    `select f.origin from bookings b join flight_instances i on i.id = b.depart_flight_instance_id join flights f on f.id = i.flight_id
     where b.user_id = $1 and b.status in ('confirmed', 'completed') order by b.created_at desc limit 1`, [userId]).catch(() => null)
  return r?.origin ?? null
}

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)
/** A few real routes to suggest, starting from a city we know about when we can. */
function routeIdeas(from: string | null | undefined, n = 2, when = "tomorrow") {
  const o = from && airports.some((a) => a.code === from) ? from : shuffle(airports)[0].code
  return shuffle(airports.filter((a) => a.code !== o)).slice(0, n).map((a) => `${city(o)} to ${a.city}${when ? ` ${when}` : ""}`)
}
const PLACEHOLDER = /^(Delhi to (Bengaluru|Mumbai|Dubai)( tomorrow)?|Mumbai to Singapore)$/
const TRIPS_FROM = /^Cheapest trips from (Delhi|Mumbai)$/

export async function answer(text: string, prev: Ctx, userId: string | null): Promise<Reply> {
  const home = await homeCity(userId)
  const r = await answerInner(text, prev, userId, home)
  // Swap the generic example chips for routes from this traveller's city (or a mix of real routes).
  if (r.suggestions) {
    const from = r.ctx?.origin ?? prev.origin ?? home
    const ideas = routeIdeas(from, 3)
    let k = 0
    r.suggestions = [...new Set(r.suggestions.map((x) => PLACEHOLDER.test(x) ? ideas[k++ % ideas.length] : TRIPS_FROM.test(x) ? `Cheapest trips from ${city(from ?? shuffle(airports)[0].code)}` : x))]
  }
  return r
}

async function answerInner(text: string, prev: Ctx, userId: string | null, home: string | null): Promise<Reply> {
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ").trim()} `.replace(/[?!.,]+(?=\s)/g, "")
  const today = dateIST()
  const name = async () => (userId ? (await queryOne<{ name: string }>("select name from users where id = $1", [userId]))?.name.split(" ")[0] : null)

  if (/^ (from )?(another|a different|other) (city|airport) $/.test(t)) return { reply: "Sure. Where are you flying from?", suggestions: airports.map((a) => a.city), ctx: { date: prev.date, ask: "from" } }

  // A PNR (6 letters/digits with at least one digit)
  const pnr = text.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b/)?.[0]
  if (pnr && !/\b\d{1,2}(k|000)\b/i.test(text)) {
    const trip = userId ? (await myTrips(userId)).find((b) => b.pnr === pnr.toUpperCase()) : null
    if (trip) return { reply: `Booking **${trip.pnr}**: ${trip.cities} on ${trip.date} at ${trip.time}. The flight is ${trip.flightStatus}.`, widget: { type: "trips", trips: [trip] }, suggestions: ["How does check-in work?", "Baggage allowance"] }
  }

  // Flight status by number, e.g. "status of 6E-101"
  const num = text.toUpperCase().match(/\b(6E|AI|QP|EK|QR|SQ|NV|NVG)[- ]?(\d{2,4})\b/)
  if (num) {
    const s = await flightStatus(`${num[1]}-${num[2]}`)
    if (s) return s
    return { reply: `I couldn't find flight ${num[1]}-${num[2]} on Navigo.` }
  }

  if (/\b(my|our)\b.*\b(booking|bookings|trip|trips|flight|flights|reservation|ticket|tickets|pnr)\b|\bupcoming\b|\bmy trips?\b/.test(t) && !/\b(book|find|search)\b.*\bflights? (to|from)\b/.test(t)) {
    if (!userId) return { reply: "Log in and I'll show your trips, seats and gates here.", widget: { type: "links", links: [{ label: "Log in", href: "/login" }] } }
    const trips = await myTrips(userId)
    if (!trips.length) return { reply: "You don't have any trips yet. Where would you like to go?", suggestions: ["Delhi to Bengaluru tomorrow", "Cheapest trips from Mumbai"] }
    const statusAsk = /\b(status|on time|delayed|gate)\b/.test(t)
    const next = trips[0]
    return {
      reply: statusAsk ? `Your next flight, ${next.flight} on ${next.date} at ${next.time}, is **${next.flightStatus}**. Gate ${next.gate}.` : `You have **${trips.filter((x) => x.status === "confirmed").length}** confirmed ${trips.filter((x) => x.status === "confirmed").length === 1 ? "trip" : "trips"}. Here they are, next one first.`,
      widget: { type: "trips", trips: statusAsk ? [next] : trips.slice(0, 4) }, suggestions: ["How does check-in work?", "Baggage allowance"],
    }
  }

  const { hits, unknown } = findCities(t)
  const date = findDate(t, prev.date)
  const pax = findPax(t)
  const slot = findSlot(t)
  const sort = findSort(t)
  const maxPrice = findMax(t)
  const nonstop = /\b(non-?stop|direct)\b/.test(t) ? true : /\b(with stops|any stops)\b/.test(t) ? false : undefined
  const airline = /\bany airline\b/.test(t) ? null : AIRLINES.find(([r]) => r.test(t))?.[1]
  const wantsReturn = /\b(return|coming back|way back|round ?trip|fly back)\b/.test(t)
  const wantsCheapDay = /\b(cheapest|best|lowest|cheap) (day|date|time to fly|week)\b|\bwhen (is|should|to)\b.*\b(cheap|fly|book)|\bflexible\b|\b(this|next|whole) month\b|\bcheapest day\b/.test(t)
  const wantsIdeas = /\b(where can i|where should i|getaway|weekend trip|holiday|vacation|suggest|ideas|destinations|anywhere|explore)\b|\btrips? from\b|\bplaces\b/.test(t)

  if (unknown && !hits.some((h) => h.role === "to")) {
    return { reply: `Navigo doesn't fly to ${unknown[0].toUpperCase() + unknown.slice(1)} yet. We fly between ${airports.map((a) => a.city).join(", ")}.`, suggestions: ["Delhi to Dubai", "Mumbai to Singapore", "Cheapest trips from Delhi"] }
  }

  // Work out the route, keeping what we already know from earlier messages.
  let origin = prev.origin, destination = prev.destination
  if (hits.length >= 2) {
    const to = hits.find((h) => h.role === "to") ?? hits.find((h) => h.role !== "from" && h !== hits[0]) ?? hits[1]
    const from = hits.find((h) => h.role === "from") ?? hits.find((h) => h !== to)!
    origin = from.code; destination = to.code
  } else if (hits.length === 1) {
    const h = hits[0]
    if (h.role === "from") origin = h.code
    else if (wantsIdeas && !h.role) origin = h.code
    else if (!h.role && prev.ask === "from") {
      origin = h.code // answering "where from?"
      if (!destination || destination === origin) return { reply: `Where would you like to fly from ${city(origin)}?`, suggestions: airports.filter((a) => a.code !== origin).map((a) => a.city), ctx: { origin, date: date ?? prev.date, ask: "to" } }
    }
    else if (!h.role && (prev.ask === "to" || (prev.origin && !prev.destination)) && h.code !== prev.origin) destination = h.code // answering "where to?"
    else {
      destination = h.code
      if (!origin || origin === destination) {
        if (home && home !== destination) origin = home
        else return { reply: `Where are you flying to ${city(destination)} from?`, suggestions: airports.filter((a) => a.code !== destination).map((a) => a.city), ctx: { destination, date: date ?? prev.date, ask: "from" } }
      }
    }
  }

  if (wantsIdeas && !(hits.length === 1 && hits[0].role === "to") && hits.length < 2) {
    if (!origin && !home) return { reply: "Which city are you starting from? I'll show the cheapest places to fly from there.", suggestions: airports.map((a) => `Trip ideas from ${a.city}`) }
    return deals(origin ?? home!, maxPrice ?? prev.maxPrice)
  }

  if (!hits.length && prev.origin && !prev.destination && maxPrice !== undefined) return deals(prev.origin, maxPrice)

  if (wantsReturn && prev.origin && prev.destination && hits.length < 2) {
    origin = prev.destination; destination = prev.origin
  }

  const refining = slot !== undefined || sort || maxPrice !== undefined || nonstop !== undefined || airline !== undefined || pax || date || wantsReturn || /\b(next|previous) day\b|\binstead\b|\bwhat about\b|\bhow about\b|\bshow (me )?(all|more)\b/.test(t)
  const aboutFlights = hits.length > 0 || /\bflights?\b|\bfly\b|\bticket|\bfare|\bprice/.test(t)

  if ((hits.length || (refining && prev.origin && prev.destination) || (aboutFlights && prev.origin)) && origin && destination && origin !== destination) {
    const sameRoute = origin === prev.origin && destination === prev.destination
    const c: Ctx = {
      origin, destination,
      pax: pax ?? prev.pax ?? 1,
      slot: slot !== undefined ? slot : sameRoute ? prev.slot ?? null : null,
      sort: sort ?? (sameRoute ? prev.sort : undefined) ?? "best",
      maxPrice: maxPrice !== undefined ? maxPrice : sameRoute ? prev.maxPrice ?? null : null,
      nonstop: nonstop ?? (sameRoute ? prev.nonstop : false) ?? false,
      airline: airline !== undefined ? airline : sameRoute ? prev.airline ?? null : null,
    }
    if (wantsCheapDay && !date) return faresReply({ ...c, origin, destination })
    let when = date ?? (wantsReturn && prev.date ? addDays(prev.date, 3) : sameRoute || prev.date ? prev.date : undefined)
    if (/\b(next|following) day\b/.test(t) && prev.date) when = addDays(prev.date, 1)
    if (!when) return faresReply({ ...c, origin, destination })
    if (when < today) return { reply: `${day(when)} has already gone. Which date should I check?`, suggestions: ["Tomorrow", "This weekend", "Cheapest day this month"], ctx: c }
    if (when > dateIST(MAX_DAYS_AHEAD)) return { reply: "I can search up to 11 months ahead. Try an earlier date.", ctx: c }
    return flightsReply({ ...c, origin, destination, date: when, pax: c.pax! })
  }

  if (wantsCheapDay && prev.origin && prev.destination) return faresReply({ ...prev, origin: prev.origin, destination: prev.destination })

  // "Find flights", "book a ticket", "cheapest day to fly" with no cities yet: ask where to, starting from what we know.
  if (!hits.length && (aboutFlights || wantsCheapDay || /(book|find|search|trip|travel|go)/.test(t)) && !prev.destination) {
    const from = prev.origin ?? home
    if (from) return { reply: `Where would you like to fly from ${city(from)}?`, suggestions: [...airports.filter((a) => a.code !== from).map((a) => a.city), "From another city"], ctx: { origin: from, date: date ?? prev.date, ask: "to" } }
    return { reply: "Where are you flying from?", suggestions: airports.map((a) => a.city), ctx: { date: date ?? prev.date, ask: "from" } }
  }

  for (const [re, r] of HELP) if (re.test(t)) return typeof r === "function" ? r(t) : r

  if (GREETING.test(t.trim())) {
    const n = await name()
    return { reply: `Hi${n ? ` ${n}` : ""}! Tell me where and when you'd like to fly, like "Delhi to Mumbai on Friday morning". I'll show live fares you can book right here.`, suggestions: ["Delhi to Bengaluru tomorrow", "Cheapest trips from Mumbai", "My trips"] }
  }
  if (THANKS.test(t.trim())) return { reply: "Happy to help. Anything else for your trip?", suggestions: ["My trips", "How does check-in work?"] }
  if (hits.length === 1 && origin === destination) return { reply: `Where are you flying to from ${city(origin)}?`, suggestions: airports.filter((a) => a.code !== origin).slice(0, 4).map((a) => `${city(origin)} to ${a.city}`), ctx: { origin } }

  return {
    reply: "I didn't quite get that. I can find flights (\"Mumbai to Dubai next Friday\"), the cheapest day to fly, trip ideas under a budget, your bookings, flight status and check-in help.",
    suggestions: ["Delhi to Bengaluru tomorrow", "Cheapest day to Dubai", "Cheapest trips from Delhi", "My trips"],
  }
}
