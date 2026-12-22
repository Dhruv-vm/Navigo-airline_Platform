"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import CheckoutShell, { CheckoutGate } from "@/components/checkout-shell"
import { authHeaders } from "@/lib/session"
import { Empty, Loading, Modal, Notice } from "@/components/ui/kit"
import { AlertCircle, Armchair, Check, DoorOpen, Minus, PencilLine, Plus, TriangleAlert, X } from "lucide-react"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type StoredFlight = {
  id: string | number
  flight_instance_id?: string | number
  airline: string
  origin: string
  destination: string
  departure_time: string
  arrival_time: string
  aircraft: string
  flight_number?: string
  stops?: number
  final_price: number
  base_price?: number
  available_seats?: number
  duration?: string
  travel_date?: string
}

type StoredPassenger = {
  id: string
  booking_id?: string
  passenger_index?: number
  passenger_type?: string
  age?: number | null
  title?: string
  first_name: string
  middle_name?: string | null
  last_name: string
  date_of_birth?: string | null
  gender?: string | null
  nationality?: string | null
  frequent_flyer?: string | null
  email?: string | null
  country_code?: string | null
  mobile?: string | null
  is_primary_contact?: boolean
  firstName?: string
  lastName?: string
  type?: string
}

type CheckoutSelection = {
  departFlight: StoredFlight
  returnFlight: StoredFlight | null
  passengers: number
  mode: string
  totalPrice: number
  origin: string | null
  destination: string | null
  savedAt: number
  bookingId?: string
  savedPassengers?: StoredPassenger[]
  cabin?: CabinKey
}

type ApiSeat = {
  id: string
  seatNumber: string
  row: number
  col: string
  cabinClass: string
  seatType: string
  price: number
  isWindow: boolean
  isAisle: boolean
  isAvailable: boolean
  isMine: boolean
  myPassengerId: string | null
}

type LegSeatMap = {
  flightInstanceId: string
  flight: StoredFlight
  label: string
  seats: ApiSeat[]
  hasSeatMap: boolean
}

type SelectionMap = Record<string, string>

const STORAGE_KEY = "navigo:checkoutSelection"

const AIRPORT_CITIES: Record<string, string> = {
  DEL: "Delhi",
  BOM: "Mumbai",
  BLR: "Bengaluru",
  MAA: "Chennai",
  CCU: "Kolkata",
  HYD: "Hyderabad",
  COK: "Kochi",
  GOI: "Goa",
  DXB: "Dubai",
  SIN: "Singapore",
  LHR: "London",
  JFK: "New York",
}

function buildFlightSearchUrl(selection: CheckoutSelection): string {
  const params = new URLSearchParams()
  if (selection.origin) params.set("origin", selection.origin)
  if (selection.destination) params.set("destination", selection.destination)
  if (selection.departFlight?.travel_date) params.set("depart", selection.departFlight.travel_date)
  if (selection.returnFlight?.travel_date) params.set("return", selection.returnFlight.travel_date)
  params.set("passengers", String(selection.passengers))
  if (selection.mode) params.set("mode", selection.mode)
  return `/flights?${params.toString()}`
}

function paxFirstName(p: StoredPassenger, _fallbackIndex?: number): string {
  return p.first_name || p.firstName || `Passenger`
}

function paxLastName(p: StoredPassenger, fallbackIndex: number): string {
  return p.last_name || p.lastName || `${fallbackIndex + 1}`
}

function paxInitials(p: StoredPassenger, fallbackIndex: number): string {
  const f = paxFirstName(p, fallbackIndex)
  const l = paxLastName(p, fallbackIndex)
  return `${f[0] ?? "P"}${l[0] ?? ""}`.toUpperCase()
}

function paxFullName(p: StoredPassenger, fallbackIndex: number): string {
  return `${paxFirstName(p, fallbackIndex)} ${paxLastName(p, fallbackIndex)}`.trim()
}

function formatTime(timeStr?: string): string {
  if (!timeStr) return "--:--"

  const match = timeStr.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (match) {
    const hours = Number(match[1])
    const minutes = match[2]
    const period = hours >= 12 ? "PM" : "AM"
    const displayHour = hours % 12 === 0 ? 12 : hours % 12
    return `${displayHour}:${minutes} ${period}`
  }

  const d = new Date(timeStr)
  if (isNaN(d.getTime())) return "--:--"
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function formatDateLabel(timeStr?: string, travelDate?: string): string {
  const source = travelDate || timeStr
  if (!source) return ""
  if (/^\d{1,2}:\d{2}/.test(source) && !travelDate) return ""
  const d = new Date(source)
  if (isNaN(d.getTime())) return ""
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
}

// ---------------------------------------------------------------------------
// Cabin Class Config
// ---------------------------------------------------------------------------

const CABIN_CLASSES = [
  { key: "economy", label: "Economy" },
  { key: "premium_economy", label: "Premium economy" },
  { key: "business", label: "Business" },
  { key: "first", label: "First" },
] as const

type CabinKey = (typeof CABIN_CLASSES)[number]["key"]

const PAX_COLORS = [
  { ring: "border-cyan-400",   bg: "bg-cyan-400/10",   text: "text-cyan-300",   badge: "bg-cyan-400/20 text-cyan-200 border-cyan-400/30",   dot: "bg-cyan-400",   glow: "shadow-[0_0_18px_rgba(34,211,238,0.35)]"   },
  { ring: "border-amber-400",  bg: "bg-amber-400/10",  text: "text-amber-300",  badge: "bg-amber-400/20 text-amber-200 border-amber-400/30",  dot: "bg-amber-400",  glow: "shadow-[0_0_18px_rgba(251,191,36,0.35)]"  },
  { ring: "border-rose-400",   bg: "bg-rose-400/10",   text: "text-rose-300",   badge: "bg-rose-400/20 text-rose-200 border-rose-400/30",   dot: "bg-rose-400",   glow: "shadow-[0_0_18px_rgba(251,113,133,0.35)]" },
  { ring: "border-emerald-400",bg: "bg-emerald-400/10",text: "text-emerald-300",badge: "bg-emerald-400/20 text-emerald-200 border-emerald-400/30",dot: "bg-emerald-400",glow: "shadow-[0_0_18px_rgba(52,211,153,0.35)]"  },
]

function paxColor(index: number) {
  return PAX_COLORS[index % PAX_COLORS.length]
}

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

export default function SeatSelectionPage() {
  const router = useRouter()

  const [selection, setSelection] = useState<CheckoutSelection | null>(null)
  const [loadState, setLoadState] = useState<"loading" | "found" | "missing">("loading")

  const [legs, setLegs] = useState<LegSeatMap[]>([])
  const [legsLoading, setLegsLoading] = useState(true)
  const [legsError, setLegsError] = useState<string | null>(null)

  const [fetchedPassengers, setFetchedPassengers] = useState<StoredPassenger[] | null>(null)

  const [activeLegIndex, setActiveLegIndex] = useState(0)
  const [activePassengerIndex, setActivePassengerIndex] = useState(0)
  const [picks, setPicks] = useState<SelectionMap>({})
  const [activeCabin, setActiveCabin] = useState<CabinKey>("economy")
  const [zoom, setZoom] = useState(100)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [skipModalOpen, setSkipModalOpen] = useState(false)
  const [skipStep, setSkipStep] = useState<"cabin" | "mode" | "error">("cabin")
  const [skipCabin, setSkipCabin] = useState<CabinKey>("economy")
  const [skipErrorMessage, setSkipErrorMessage] = useState<string | null>(null)
  const [skipPartialNote, setSkipPartialNote] = useState<string | null>(null)
  const [legTransitionTimer, setLegTransitionTimer] = useState<NodeJS.Timeout | null>(null)
  const [seatNotice, setSeatNotice] = useState<{
    seatNumber: string
    legIndex: number
    legLabel: string
    autoSwitching?: boolean
  } | null>(null)

  function cancelAutoSwitch() {
    if (legTransitionTimer) {
      clearTimeout(legTransitionTimer)
      setLegTransitionTimer(null)
    }
    setSeatNotice((prev) => (prev ? { ...prev, autoSwitching: false } : null))
  }

  // 1. Load checkout selection from storage or support demo=1 query parameter
  // sessionStorage only exists in the browser, so it's read once after mount.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY)
        const parsed = raw ? (JSON.parse(raw) as CheckoutSelection) : null
        if (!parsed?.bookingId) { setLoadState("missing"); return }
        setSelection(parsed)
        setLoadState("found")
      } catch {
        setLoadState("missing")
      }
    }, 0)
    return () => clearTimeout(t)
  }, [])

  // 2. Fetch passengers for booking
  useEffect(() => {
    if (loadState !== "found" || !selection?.bookingId) return


    let cancelled = false
    fetch(`/api/bookings/${selection.bookingId}/passengers`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        const rows: StoredPassenger[] | undefined = data.passengers ?? data
        if (Array.isArray(rows) && rows.length) {
          setFetchedPassengers(rows)
        }
      })
      .catch((err) => console.warn("[seats] passenger fetch failed:", err))

    return () => {
      cancelled = true
    }
  }, [loadState, selection])

  // 3. Fetch seat maps for departure and return legs
  useEffect(() => {
    if (loadState !== "found" || !selection) return

    const fetchLegs = async () => {
      setLegsLoading(true)
      setLegsError(null)

      const legsToFetch: { flight: StoredFlight; label: string }[] = [
        { flight: selection.departFlight, label: "Departure" },
      ]
      if (selection.returnFlight) {
        legsToFetch.push({ flight: selection.returnFlight, label: "Return" })
      }

      try {
        const results = await Promise.all(
          legsToFetch.map(async ({ flight, label }) => {
            const instanceId = String(flight.flight_instance_id ?? flight.id)

            const res = await fetch(
              `/api/flights/${instanceId}/seats?bookingId=${selection.bookingId}`, { headers: authHeaders() }
            )
            const data = await res.json()
            if (!res.ok) throw new Error(data?.error || `Failed to load seats for ${label.toLowerCase()} flight`)

            return {
              flightInstanceId: instanceId,
              flight,
              label,
              seats: data.seats as ApiSeat[],
              hasSeatMap: data.hasSeatMap as boolean,
            }
          })
        )

        setLegs(results)

        if (results[0]?.seats?.length) {
          // Open the cabin chosen on the results page, if it has seats; otherwise the first cabin.
          const wanted = selection?.cabin && results[0].seats.some((x) => x.cabinClass === selection.cabin) ? selection.cabin : null
          const firstCabin = (wanted ?? results[0].seats[0].cabinClass) as CabinKey
          if (firstCabin) setActiveCabin(firstCabin)
        }

        setPicks((prev) => {
          const next = { ...prev }
          results.forEach((leg, legIndex) => {
            leg.seats.forEach((seat) => {
              if (seat.isMine && seat.myPassengerId) {
                next[`${legIndex}:${seat.myPassengerId}`] = seat.id
              }
            })
          })
          return next
        })
      } catch (err) {
        console.error("Failed to fetch seat maps:", err)
        setLegsError((err as Error)?.message || "Couldn't load seat maps. Please try again.")
      } finally {
        setLegsLoading(false)
      }
    }

    fetchLegs()
  }, [loadState, selection])

  // Infants fly on a lap and don't get a seat.
  const passengers: StoredPassenger[] = useMemo(() => {
    const seated = (list: StoredPassenger[]) => list.filter((p) => p.passenger_type !== "infant")
    if (fetchedPassengers?.length) return seated(fetchedPassengers)
    if (selection?.savedPassengers?.length) return seated(selection.savedPassengers)
    const count = selection?.passengers || 1
    return Array.from({ length: count }, (_, i) => ({
      id: `passenger-${i}`,
      first_name: "Passenger",
      last_name: `${i + 1}`,
      passenger_type: "adult",
    }))
  }, [selection, fetchedPassengers])

  const activeLeg = legs[activeLegIndex]
  const activePassenger = passengers[activePassengerIndex]

  const visibleSeats = useMemo(() => {
    if (!activeLeg) return []
    return activeLeg.seats.filter((s) => s.cabinClass === activeCabin)
  }, [activeLeg, activeCabin])

  const availableCabins = useMemo(() => {
    if (!activeLeg) return [...CABIN_CLASSES]
    const found = new Set(activeLeg.seats.map((s) => s.cabinClass))
    const filtered = CABIN_CLASSES.filter((c) => found.has(c.key))
    return filtered.length ? filtered : [...CABIN_CLASSES]
  }, [activeLeg])

  const cheapestInCabin = useMemo(() => {
    const priced = visibleSeats.filter((s) => s.price > 0)
    if (!priced.length) return null
    return Math.min(...priced.map((s) => s.price))
  }, [visibleSeats])

  const totalSeatPrice = useMemo(() => {
    let total = 0
    legs.forEach((leg, legIndex) => {
      passengers.forEach((p) => {
        const seatId = picks[`${legIndex}:${p.id}`]
        const seat = leg.seats.find((s) => s.id === seatId)
        if (seat) total += seat.price
      })
    })
    return Math.round(total)
  }, [legs, passengers, picks])

  const seatsSelectedCount = useMemo(() => {
    if (!activeLeg) return 0
    return passengers.filter((p) => !!picks[`${activeLegIndex}:${p.id}`]).length
  }, [activeLeg, activeLegIndex, passengers, picks])

  const allSeatsAssigned = useMemo(() => {
    return legs
      .map((leg, i) => ({ leg, i }))
      .filter(({ leg }) => leg.hasSeatMap)
      .every(({ i }) => passengers.every((p) => !!picks[`${i}:${p.id}`]))
  }, [legs, passengers, picks])

  function selectSeat(seat: ApiSeat) {
    if (!seat.isAvailable) return
    const legIdx = activeLegIndex
    const currentPax = activePassenger
    const key = `${legIdx}:${currentPax.id}`

    if (legTransitionTimer) {
      clearTimeout(legTransitionTimer)
      setLegTransitionTimer(null)
    }

    setPicks((prev) => {
      const next = { ...prev }
      Object.keys(next).forEach((k) => {
        if (k.startsWith(`${legIdx}:`) && next[k] === seat.id) delete next[k]
      })
      next[key] = seat.id
      return next
    })

    const legLabel = legs[legIdx]?.label ?? "Flight"

    // Check if other passengers on this leg still need seats
    const nextPaxIdx = passengers.findIndex(
      (p, i) => i > activePassengerIndex && !picks[`${legIdx}:${p.id}`] && p.id !== currentPax.id
    )

    if (nextPaxIdx !== -1) {
      setSeatNotice({
        seatNumber: seat.seatNumber,
        legIndex: legIdx,
        legLabel,
        autoSwitching: false,
      })
      setTimeout(() => {
        setActivePassengerIndex(nextPaxIdx)
      }, 500)
    } else if (legIdx < legs.length - 1) {
      // Current leg complete! Keep user on current leg so they clearly see the seat selected
      setSeatNotice({
        seatNumber: seat.seatNumber,
        legIndex: legIdx,
        legLabel,
        autoSwitching: true,
      })

      // Wait 2.2 seconds before auto-transitioning to next leg
      const timer = setTimeout(() => {
        setActiveLegIndex(legIdx + 1)
        setActivePassengerIndex(0)
        setSeatNotice({
          seatNumber: seat.seatNumber,
          legIndex: legIdx,
          legLabel,
          autoSwitching: false,
        })
      }, 2200)
      setLegTransitionTimer(timer)
    } else {
      setSeatNotice({
        seatNumber: seat.seatNumber,
        legIndex: legIdx,
        legLabel,
        autoSwitching: false,
      })
    }
  }

  function clearSeat(passengerId: string, legIndex: number = activeLegIndex) {
    if (legTransitionTimer) {
      clearTimeout(legTransitionTimer)
      setLegTransitionTimer(null)
    }
    setSeatNotice(null)
    setPicks((prev) => {
      const next = { ...prev }
      delete next[`${legIndex}:${passengerId}`]
      return next
    })
  }

  function pickedSeatIdsForLeg(source: SelectionMap, legIndex: number): Set<string> {
    const ids = new Set<string>()
    Object.entries(source).forEach(([key, seatId]) => {
      if (key.startsWith(`${legIndex}:`)) ids.add(seatId)
    })
    return ids
  }

  function passengersMissingSeat(source: SelectionMap, legIndex: number): StoredPassenger[] {
    return passengers.filter((p) => !source[`${legIndex}:${p.id}`])
  }

  function checkCabinAvailability(cabin: CabinKey): string | null {
    for (const [legIndex, leg] of legs.entries()) {
      if (!leg.hasSeatMap) continue
      const missing = passengersMissingSeat(picks, legIndex)
      if (!missing.length) continue
      const claimed = pickedSeatIdsForLeg(picks, legIndex)
      const free = leg.seats.filter((s) => s.cabinClass === cabin && s.isAvailable && !claimed.has(s.id))
      if (free.length < missing.length) {
        const cabinLabel = CABIN_CLASSES.find((c) => c.key === cabin)?.label ?? cabin
        return `Only ${free.length} ${cabinLabel} seat${free.length === 1 ? "" : "s"} left on the ${leg.label.toLowerCase()} flight, but ${missing.length} passenger${missing.length === 1 ? "" : "s"} still need${missing.length === 1 ? "s" : ""} one.`
      }
    }
    return null
  }

  function shuffleArray<T>(arr: T[]): T[] {
    const copy = [...arr]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
  }

  function findTogetherBlock(cabinSeats: ApiSeat[], claimed: Set<string>, count: number): ApiSeat[] | null {
    const byRow = new Map<number, ApiSeat[]>()
    cabinSeats.forEach((s) => {
      const arr = byRow.get(s.row) || []
      arr.push(s)
      byRow.set(s.row, arr)
    })
    const rowEntries = shuffleArray(Array.from(byRow.entries()))
    for (const [, rowSeats] of rowEntries) {
      const sorted = [...rowSeats].sort((a, b) => a.col.localeCompare(b.col))
      const groups = shuffleArray(groupByAisle(sorted))
      for (const group of groups) {
        for (let start = 0; start <= group.length - count; start++) {
          const slice = group.slice(start, start + count)
          if (slice.every((s) => s.isAvailable && !claimed.has(s.id))) return slice
        }
      }
    }
    return null
  }

  function runAutoAssign(cabin: CabinKey, mode: "random" | "together") {
    let anyPartial = false

    setPicks((prev) => {
      const next = { ...prev }

      legs.forEach((leg, legIndex) => {
        if (!leg.hasSeatMap) return
        const missing = passengersMissingSeat(next, legIndex)
        if (!missing.length) return

        const claimed = pickedSeatIdsForLeg(next, legIndex)
        const cabinSeats = leg.seats.filter((s) => s.cabinClass === cabin)

        let assigned: ApiSeat[] = []

        if (mode === "together") {
          const block = findTogetherBlock(cabinSeats, claimed, missing.length)
          if (block) assigned = block
          else anyPartial = true
        }

        if (assigned.length < missing.length) {
          const usedIds = new Set(assigned.map((s) => s.id))
          const pool = shuffleArray(
            cabinSeats.filter((s) => s.isAvailable && !claimed.has(s.id) && !usedIds.has(s.id))
          )
          assigned = [...assigned, ...pool.slice(0, missing.length - assigned.length)]
        }

        missing.forEach((p, i) => {
          const seat = assigned[i]
          if (seat) next[`${legIndex}:${p.id}`] = seat.id
        })
      })

      return next
    })

    setActiveCabin(cabin)
    setSkipPartialNote(
      anyPartial ? "Couldn't fit everyone in one row on every leg — closest available seats were used instead." : null
    )
    setSkipModalOpen(false)
  }

  function openSkipModal() {
    setSkipCabin(activeCabin)
    setSkipErrorMessage(null)
    setSkipStep("cabin")
    setSkipModalOpen(true)
  }

  function handleSkipCheck() {
    const reason = checkCabinAvailability(skipCabin)
    if (reason) {
      setSkipErrorMessage(reason)
      setSkipStep("error")
    } else {
      setSkipStep("mode")
    }
  }

  async function handleEditFlight() {
    if (!selection?.bookingId) {
      if (selection) router.push(buildFlightSearchUrl(selection))
      return
    }
    try {
      await fetch(`/api/bookings/${selection.bookingId}/seats`, { method: "DELETE" })
    } catch (err) {
      console.warn("Failed to release held seats before editing flight:", err)
    }
    router.push(buildFlightSearchUrl(selection))
  }

  async function handleContinue() {
    if (submitting || !selection?.bookingId || !allSeatsAssigned) return
    setSubmitting(true)
    setSubmitError(null)

    try {
      const payload = {
        legs: legs
          .map((leg, originalIndex) => ({ leg, originalIndex }))
          .filter(({ leg }) => leg.hasSeatMap)
          .map(({ leg, originalIndex }) => ({
            flightInstanceId: leg.flightInstanceId,
            seats: passengers
              .map((p) => {
                const seatId = picks[`${originalIndex}:${p.id}`]
                const seat = leg.seats.find((s) => s.id === seatId)
                if (!seat) return null
                return { passengerId: p.id, seatId: seat.id, seatNumber: seat.seatNumber, price: Math.round(seat.price) }
              })
              .filter((s): s is NonNullable<typeof s> => s !== null),
          })),
      }

      if (payload.legs.every((l) => l.seats.length === 0)) {
        router.push("/checkout/addons")
        return
      }

      const res = await fetch(`/api/bookings/${selection.bookingId}/seats`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (!res.ok) {
        setSubmitError(data?.error || "Couldn't save your seat selection. Please try again.")
        if (data?.conflict) {
          setLegsLoading(true)
          const refreshed = await Promise.all(
            legs.map(async (leg) => {
              const r = await fetch(`/api/flights/${leg.flightInstanceId}/seats?bookingId=${selection.bookingId}`, { headers: authHeaders() })
              const d = await r.json()
              return { ...leg, seats: d.seats as ApiSeat[], hasSeatMap: d.hasSeatMap }
            })
          )
          setLegs(refreshed)
          setLegsLoading(false)
        }
        setSubmitting(false)
        return
      }

      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...selection, holdExpiresAt: data.holdExpiresAt, seatSelectionPrice: data.seatSelectionPrice ?? totalSeatPrice,
          // Seat numbers per flight, so later steps can name them ("Seats 2E and 3B").
          seatNumbers: Object.fromEntries(payload.legs.map((l) => [l.flightInstanceId, l.seats.map((x) => x.seatNumber)])),
        })
      )
      router.push("/checkout/addons")
    } catch (err) {
      console.error("Failed to save seat selection:", err)
      setSubmitError("Something went wrong saving your seats. Please try again.")
      setSubmitting(false)
    }
  }

  if (loadState === "loading") {
    return (
      <PageShell>
        <CenteredMessage text="Opening your booking" />
      </PageShell>
    )
  }

  if (loadState === "missing" || !selection) return <CheckoutGate state={null} />

  if (legsLoading) {
    return (
      <PageShell selection={selection} router={router}>
        <CenteredMessage text="Loading the seat map" />
      </PageShell>
    )
  }

  if (legsError) {
    return (
      <PageShell selection={selection} router={router}>
        <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 text-center px-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-300">
            <AlertCircle className="w-7 h-7" />
          </div>
          <p className="text-slate-300 font-display font-bold text-lg">{legsError}</p>
          <button
            onClick={() => window.location.reload()}
            className="btn btn-primary"
          >
            Try again
          </button>
        </div>
      </PageShell>
    )
  }

  const cabinMeta = CABIN_CLASSES.find((c) => c.key === activeCabin)
  const activeLegFlight = legs[activeLegIndex]?.flight ?? selection.departFlight
  const isRoundTrip = legs.length > 1

  return (
    <PageShell selection={selection} router={router}>
      <div className="rise mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-tight text-white sm:text-[34px]">Pick your seats</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] text-muted">
            <span className="chip chip-sky"><Armchair className="h-3.5 w-3.5" aria-hidden /> {activeLegFlight.origin} to {activeLegFlight.destination}</span>
            <span>{activeLegFlight.airline} <span className="font-board text-sm">{activeLegFlight.flight_number}</span>, {activeLegFlight.aircraft}</span>
            <span>{formatDateLabel(activeLegFlight.departure_time, activeLegFlight.travel_date)}, {formatTime(activeLegFlight.departure_time)}</span>
          </p>
        </div>
        <button onClick={handleEditFlight} className="btn btn-quiet btn-sm"><PencilLine aria-hidden /> Change flight</button>
      </div>
      {isRoundTrip && <LegTabs legs={legs} activeIndex={activeLegIndex} onChangeIndex={setActiveLegIndex} passengers={passengers} picks={picks} />}

      <div className="mt-6 grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-3">
          <CabinClassRail cabins={availableCabins} seats={activeLeg?.seats ?? []} active={activeCabin} onChange={setActiveCabin} />
        </div>

        {/* CENTER COLUMN: Aircraft Cabin Fuselage & Seat Map */}
        <div className="col-span-12 lg:col-span-6 space-y-4">
          {activeLeg && !activeLeg.hasSeatMap ? (
            <NoSeatMapCard />
          ) : activeLeg && visibleSeats.length === 0 ? (
            <EmptyCabinCard cabinLabel={cabinMeta?.label ?? activeCabin} />
          ) : activeLeg ? (
            <SeatMapCard
              leg={activeLeg}
              visibleSeats={visibleSeats}
              picks={picks}
              activeLegIndex={activeLegIndex}
              activePassenger={activePassenger}
              activePassengerIndex={activePassengerIndex}
              passengers={passengers}
              activeCabin={activeCabin}
              cabinLabel={cabinMeta?.label ?? "Cabin"}
              cheapestInCabin={cheapestInCabin}
              seatsSelectedCount={seatsSelectedCount}
              totalPassengers={passengers.length}
              zoom={zoom}
              onZoomChange={setZoom}
              onSelectSeat={selectSeat}
              pickingFor={paxFullName(activePassenger, activePassengerIndex)}
              pickingColor={paxColor(activePassengerIndex).dot}
            />
          ) : null}
        </div>

        {/* RIGHT COLUMN: Your seats & Total Price */}
        <div className="col-span-12 lg:col-span-3">
          <SeatSummary
            legs={legs}
            passengers={passengers}
            picks={picks}
            activeLegIndex={activeLegIndex}
            activePassengerIndex={activePassengerIndex}
            totalSeatPrice={totalSeatPrice}
            allSeatsAssigned={allSeatsAssigned}
            submitting={submitting}
            submitError={submitError}
            onSelectPassenger={setActivePassengerIndex}
            onSelectLeg={setActiveLegIndex}
            onClearSeat={clearSeat}
            onContinue={handleContinue}
            onSkip={openSkipModal}
          />
        </div>
      </div>

      {seatNotice && (
        <div role="status" className="slide-up fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-full border border-line bg-surface/95 py-2 pl-2 pr-3 shadow-[var(--pop-shadow)] backdrop-blur-xl">
          <span className="pop-in grid h-8 w-8 place-items-center rounded-full bg-clear text-on-fill"><Check className="h-4 w-4" strokeWidth={3} aria-hidden /></span>
          <p className="text-[14px] text-ink"><strong className="font-board">{seatNotice.seatNumber}</strong> is yours.{" "}
            <span className="text-muted">{seatNotice.autoSwitching ? "Opening your return flight." : activeLegIndex !== seatNotice.legIndex ? "Now pick one for the way back." : ""}</span></p>
          {seatNotice.autoSwitching ? <button type="button" onClick={cancelAutoSwitch} className="btn btn-quiet btn-sm">Stay here</button>
            : <button type="button" onClick={() => setSeatNotice(null)} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink" aria-label="Dismiss"><X className="h-4 w-4" aria-hidden /></button>}
        </div>
      )}

      {/* Helper floating note if auto-assignment was partial */}
      {skipPartialNote && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-raised border border-gold/40 shadow-[0_12px_40px_rgba(0,0,0,0.6)] backdrop-blur-xl">
          <span className="text-amber-400 text-base shrink-0"><TriangleAlert className="inline-block h-[1.15em] w-[1.15em] shrink-0" aria-hidden /></span>
          <p className="text-xs text-slate-200">{skipPartialNote}</p>
          <button
            onClick={() => setSkipPartialNote(null)}
            className="ml-3 text-slate-500 hover:text-white text-xs cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="inline-block h-[1.15em] w-[1.15em] shrink-0" aria-hidden />
          </button>
        </div>
      )}

      {/* Skip / Auto-Assign Modal */}
      {skipModalOpen && (
        <SkipSeatModal
          step={skipStep}
          cabin={skipCabin}
          seats={activeLeg?.seats ?? []}
          errorMessage={skipErrorMessage}
          onCabinChange={setSkipCabin}
          onCheck={handleSkipCheck}
          onBackToCabin={() => setSkipStep("cabin")}
          onChooseMode={(mode) => runAutoAssign(skipCabin, mode)}
          onClose={() => setSkipModalOpen(false)}
        />
      )}
    </PageShell>
  )
}

function LegTabs({ legs, activeIndex, onChangeIndex, passengers, picks }: {
  legs: LegSeatMap[]; activeIndex: number; onChangeIndex: (i: number) => void; passengers: StoredPassenger[]; picks: SelectionMap
}) {
  return (
    <div role="tablist" aria-label="Flight" className="grid gap-2 sm:grid-cols-2">
      {legs.map((leg, i) => {
        const on = activeIndex === i
        const numbers = passengers.map((p) => leg.seats.find((s) => s.id === picks[`${i}:${p.id}`])?.seatNumber).filter(Boolean)
        const done = numbers.length === passengers.length
        return (
          <button key={leg.flightInstanceId} role="tab" aria-selected={on} onClick={() => onChangeIndex(i)}
            className={`flex min-h-16 items-center justify-between gap-4 rounded-panel border px-5 py-3 text-left transition-colors ${on ? "border-amber-glow bg-raised" : "border-line bg-surface hover:border-line-strong"}`}>
            <span>
              <span className="block text-[13px] text-muted">{i === 1 ? "Return" : "Departing"}</span>
              <span className="block text-[15px] font-bold text-white">{AIRPORT_CITIES[leg.flight.origin] || leg.flight.origin} to {AIRPORT_CITIES[leg.flight.destination] || leg.flight.destination}</span>
            </span>
            {done ? <span className="chip chip-clear"><Check className="h-3.5 w-3.5" aria-hidden /> {numbers.join(", ")}</span> : <span className="num text-sm text-muted">{numbers.length} of {passengers.length} picked</span>}
          </button>
        )
      })}
    </div>
  )
}

const CABIN_TINT: Record<string, string> = {
  economy: "linear-gradient(135deg,#38bdf8,#2563eb)", premium_economy: "linear-gradient(135deg,#34d399,#0d9488)",
  business: "linear-gradient(135deg,#a78bfa,#6d28d9)", first: "linear-gradient(135deg,#fbbf24,#b45309)",
}

function CabinClassRail({ cabins, seats, active, onChange }: { cabins: readonly (typeof CABIN_CLASSES)[number][]; seats: ApiSeat[]; active: CabinKey; onChange: (k: CabinKey) => void }) {
  return (
    <fieldset className="panel p-4 lg:sticky lg:top-24">
      <legend className="sr-only">Cabin</legend>
      <p className="mb-3 px-1 text-base font-bold text-white" aria-hidden>Choose a cabin</p>
      <div className="grid gap-2.5 sm:max-lg:grid-cols-2">
        {cabins.map((c) => {
          const on = active === c.key
          const inCabin = seats.filter((s) => s.cabinClass === c.key)
          const prices = inCabin.map((s) => s.price)
          const free = inCabin.filter((s) => s.isAvailable)
          const windows = free.filter((s) => s.isWindow).length
          const legroom = free.filter((s) => s.seatType === "extra_legroom").length
          const pct = inCabin.length ? (free.length / inCabin.length) * 100 : 0
          return (
            <button key={c.key} type="button" aria-pressed={on} onClick={() => onChange(c.key)}
              className={`group relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 ${on ? "border-transparent bg-raised shadow-[0_10px_30px_-12px_rgb(15_23_42/0.35)] ring-2 ring-amber-glow" : "border-line hover:-translate-y-0.5 hover:border-line-strong hover:bg-raised/50"}`}>
              <span className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#fff] shadow-[0_6px_14px_-6px_rgb(15_23_42/0.6)]" style={{ background: CABIN_TINT[c.key] }}><Armchair className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className="text-[15px] font-bold text-white">{c.label}</span>{prices.length > 0 && <span className={`num shrink-0 whitespace-nowrap text-sm font-bold ${on ? "text-accent" : "text-ink"}`}>{Math.min(...prices) > 0 ? `+₹${Math.min(...prices).toLocaleString("en-IN")}` : "Included"}</span>}</span>
                  <span className="block text-[12px] text-muted">{free.length ? `${free.length} of ${inCabin.length} free${windows ? `, ${windows} by a window` : ""}${legroom ? `, ${legroom} extra legroom` : ""}` : "Sold out"}</span>
                </span>
              </span>
              <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: CABIN_TINT[c.key] }} /></span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 px-1 text-[12px] leading-relaxed text-muted">A standard economy seat is included. Upgrade prices are per seat, per flight, and rise as a cabin fills.</p>
    </fieldset>
  )
}

function groupByAisle(sortedCols: ApiSeat[]): ApiSeat[][] {
  const groups: ApiSeat[][] = []
  let current: ApiSeat[] = []
  sortedCols.forEach((seat) => {
    current.push(seat)
    if (seat.isAisle) {
      groups.push(current)
      current = []
    }
  })
  if (current.length) groups.push(current)
  return groups
}

function SeatMapCard({
  visibleSeats,
  picks,
  activeLegIndex,
  activePassenger,
  passengers,
  activeCabin,
  cabinLabel,
  cheapestInCabin,
  seatsSelectedCount,
  totalPassengers,
  zoom,
  onZoomChange,
  onSelectSeat,
  pickingFor,
  pickingColor,
}: {
  pickingFor: string
  pickingColor: string
  leg: LegSeatMap
  visibleSeats: ApiSeat[]
  picks: SelectionMap
  activeLegIndex: number
  activePassenger: StoredPassenger
  activePassengerIndex: number
  passengers: StoredPassenger[]
  activeCabin: CabinKey
  cabinLabel: string
  cheapestInCabin: number | null
  seatsSelectedCount: number
  totalPassengers: number
  zoom: number
  onZoomChange: (z: number) => void
  onSelectSeat: (seat: ApiSeat) => void
}) {
  const rows = useMemo(() => {
    const byRow = new Map<number, ApiSeat[]>()
    visibleSeats.forEach((seat) => {
      const arr = byRow.get(seat.row) || []
      arr.push(seat)
      byRow.set(seat.row, arr)
    })
    return Array.from(byRow.entries()).sort((a, b) => a[0] - b[0])
  }, [visibleSeats])

  const seatOwnerMap = useMemo(() => {
    const map: Record<string, number> = {}
    passengers.forEach((p, i) => {
      const seatId = picks[`${activeLegIndex}:${p.id}`]
      if (seatId) map[seatId] = i
    })
    return map
  }, [passengers, picks, activeLegIndex])

  const firstRowSeats = rows[0]?.[1] ?? []
  const sortedCols = [...firstRowSeats].sort((a, b) => a.col.localeCompare(b.col))
  const colGroups = groupByAisle(sortedCols)

  const podSize = activeCabin === "first" ? 92 : activeCabin === "business" ? 72 : 46
  const scaledPod = Math.round(podSize * (zoom / 100))
  const [hover, setHover] = useState<ApiSeat | null>(null)
  const place = (x: ApiSeat) => (x.isWindow ? "Window" : x.isAisle ? "Aisle" : "Middle")
  const mine = visibleSeats.find((x) => x.id === picks[`${activeLegIndex}:${activePassenger.id}`])
  const shown = hover ?? mine ?? null
  const windows = Math.max(4, rows.length * 2)

  return (
    <div className="panel relative overflow-hidden">
      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-lg font-bold text-white">{cabinLabel}</h2>
          {cheapestInCabin != null && <p className="num text-[13px] text-muted">From ₹{Math.round(cheapestInCabin).toLocaleString("en-IN")} a seat</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <LegendChip variant="available" label="Free" cabin={activeCabin} />
          <LegendChip variant="selected" label="Yours" cabin={activeCabin} />
          <LegendChip variant="booked" label="Taken" cabin={activeCabin} />
        </div>
      </div>

      <div className="relative overflow-x-auto px-4 pb-6 pt-6" style={{ background: "radial-gradient(120% 60% at 50% 0%, color-mix(in oklab, var(--color-sky-signal) 10%, transparent), transparent 70%)" }}>
        {/* Fuselage: nose with cockpit windows, a cabin wall with portholes on each side, and the tail. */}
        <div className="relative mx-auto w-fit min-w-full sm:min-w-0">
          <svg viewBox="0 0 400 130" className="mx-auto -mb-px block h-[110px] w-[min(100%,560px)]" preserveAspectRatio="none" aria-hidden>
            <path d="M0 130 C 0 50, 120 2, 200 2 C 280 2, 400 50, 400 130" className="fill-raised/70 stroke-line-strong" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <path d="M150 48 Q 200 26 250 48 L 240 60 Q 200 46 160 60 Z" className="fill-sky-signal/25" />
          </svg>
          <p className="pointer-events-none absolute inset-x-0 top-[70px] text-center text-[12px] font-semibold text-muted">Front of the plane</p>
          <div className="relative mx-auto w-[min(100%,560px)] rounded-b-[40px] border-x-[1.5px] border-b-[1.5px] border-line-strong bg-raised/70 px-8 pb-6 pt-2">
            {[0, 1].map((side) => (
              <div key={side} aria-hidden className={`absolute top-3 bottom-8 flex flex-col justify-between ${side ? "right-2.5" : "left-2.5"}`}>
                {Array.from({ length: windows }, (_, i) => <span key={i} className="h-3 w-2 rounded-full bg-sky-signal/30 ring-1 ring-sky-signal/20" />)}
              </div>
            ))}

            <div className="mb-3 flex justify-center">
              <div className="flex items-center" style={{ gap: Math.max(24, scaledPod * 0.4) }}>
                {colGroups.map((group, gi) => (
                  <div key={gi} className="flex items-center" style={{ gap: Math.max(6, scaledPod * 0.12) }}>
                    {group.map((x) => <span key={x.col} className="text-center text-[12px] font-bold text-muted" style={{ width: scaledPod }}>{x.col}</span>)}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col items-center" style={{ gap: Math.max(9, scaledPod * 0.16) }}>
              {rows.map(([rowNum, rowSeats]) => {
                const sorted = [...rowSeats].sort((a, b) => a.col.localeCompare(b.col))
                const groups = groupByAisle(sorted)
                const isExitRow = rowNum === 12 || rowNum === 14
                return (
                  <div key={rowNum} className="flex flex-col items-center">
                    {isExitRow && <p className="my-2 flex items-center gap-2 rounded-full bg-amber-glow/15 px-3 py-1 text-[12px] font-bold text-accent"><DoorOpen className="h-4 w-4" aria-hidden /> Emergency exit row</p>}
                    <div className="flex items-center" style={{ gap: Math.max(24, scaledPod * 0.4) }}>
                      {groups.map((group, gi) => (
                        <div key={gi} className="relative flex items-center" style={{ gap: Math.max(6, scaledPod * 0.12) }}>
                          {gi === 1 && <span className="absolute top-1/2 -translate-y-1/2 text-center text-[11px] font-bold tabular-nums text-muted" style={{ left: -Math.max(24, scaledPod * 0.4), width: Math.max(24, scaledPod * 0.4) }}>{rowNum}</span>}
                          {group.map((seat) => {
                            const ownerIdx = seatOwnerMap[seat.id]
                            const isMe = picks[`${activeLegIndex}:${activePassenger.id}`] === seat.id
                            const isOtherPax = ownerIdx !== undefined && !isMe
                            const color = ownerIdx !== undefined ? paxColor(ownerIdx) : null
                            return (
                              <span key={seat.id} onMouseEnter={() => setHover(seat)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(seat)} onBlur={() => setHover(null)}>
                                <GoldSeatPod seat={seat} size={scaledPod} cabin={activeCabin} isMe={isMe} isOtherPax={isOtherPax} color={color} ownerIndex={ownerIdx}
                                  showPrice={cheapestInCabin == null || seat.price > cheapestInCabin} onClick={() => onSelectSeat(seat)} />
                              </span>
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-6 text-center text-[12px] font-semibold text-muted">Back of the plane</p>
          </div>
        </div>
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
        <div className="flex min-h-11 min-w-0 items-center gap-3" aria-live="polite">
          {shown ? (
            <>
              <span className={`grid h-11 min-w-11 place-items-center rounded-xl px-2 font-board text-[15px] font-extrabold ${shown.isAvailable || shown.id === mine?.id ? "bg-amber-glow text-on-fill" : "bg-raised text-muted"}`}>{shown.seatNumber}</span>
              <span className="min-w-0 text-[13px] leading-tight">
                <span className="block font-bold text-ink">{place(shown)} seat{shown.seatType === "extra_legroom" ? ", extra legroom" : ""}</span>
                <span className="block text-muted">{!shown.isAvailable && shown.id !== mine?.id ? "Already taken" : shown.id === mine?.id ? `Picked for ${pickingFor}` : `${shown.price > 0 ? `+₹${Math.round(shown.price).toLocaleString("en-IN")}` : "Included in your fare"}, tap to pick`}</span>
              </span>
            </>
          ) : (
            <p className="flex items-center gap-2.5 text-[13px] text-muted"><span className={`h-2.5 w-2.5 animate-pulse rounded-full ${pickingColor}`} /> Picking for <strong className="text-ink">{pickingFor}</strong>. Tap a free seat.</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="num text-[13px] font-semibold"><span className={seatsSelectedCount === totalPassengers ? "text-clear" : "text-accent"}>{seatsSelectedCount} of {totalPassengers}</span> <span className="text-muted">picked</span></span>
          <div className="flex items-center rounded-full border border-line bg-surface">
            <button onClick={() => onZoomChange(Math.max(70, zoom - 10))} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink" aria-label="Zoom out"><Minus className="h-4 w-4" /></button>
            <span className="num w-11 text-center text-[12px] text-muted">{zoom}%</span>
            <button onClick={() => onZoomChange(Math.min(150, zoom + 10))} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink" aria-label="Zoom in"><Plus className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}

const CABIN_HEX: Record<string, string> = { economy: "#0ea5e9", premium_economy: "#10b981", business: "#8b5cf6", first: "#f59e0b" }
const PAX_HEX = ["#22d3ee", "#fbbf24", "#fb7185", "#34d399"]
type SeatState = "free" | "mine" | "other" | "taken"
const mix = (c: string, pct: number, base = "var(--color-surface)") => `color-mix(in oklab, ${c} ${pct}%, ${base})`

/**
 * Top-down seat drawn in SVG so it follows the light and dark themes.
 * Economy and premium are classic seats; business is a pod with a side console and ottoman; first adds a gold-trimmed suite door.
 */
function SeatGlyph({ cabin, state, tint, label, size, id }: { cabin: string; state: SeatState; tint?: string; label?: string; size: number; id: string }) {
  const c = CABIN_HEX[cabin] ?? CABIN_HEX.economy
  const tone = state === "mine" ? "#f59e0b" : state === "other" ? tint ?? c : state === "taken" ? "var(--color-muted)" : c
  const shell = state === "taken" ? "var(--color-raised)" : "var(--color-surface)"
  const edge = state === "taken" ? "var(--color-line)" : state === "free" ? mix(c, 45, "var(--color-line-strong)") : tone
  const cushion = state === "mine" ? `url(#g-${id})` : state === "taken" ? "var(--color-line)" : mix(tone, state === "other" ? 55 : 26)
  const back = state === "mine" ? "#d97706" : state === "taken" ? "var(--color-line-strong)" : mix(tone, state === "other" ? 75 : 45)
  const pod = cabin === "business" || cabin === "first"
  const badge = pod ? { x: 61, y: 44 } : { x: 50, y: 62 }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="block overflow-visible">
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <pattern id={`h-${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.2" height="7" fill="var(--color-line-strong)" opacity="0.55" /></pattern>
      </defs>
      {pod ? (
        <>
          <rect x="4" y="4" width="92" height="92" rx="22" fill={shell} stroke={cabin === "first" && state === "free" ? c : edge} strokeWidth={cabin === "first" ? 3 : 2.5} />
          <rect x="10" y="12" width="21" height="76" rx="9" fill={state === "taken" ? "var(--color-line)" : mix(tone, 12)} />
          <circle cx="20.5" cy="24" r="4" fill={state === "taken" ? "var(--color-line-strong)" : tone} opacity={state === "taken" ? 0.6 : 0.9} />
          <rect x="13.5" y="44" width="14" height="20" rx="4" fill={state === "taken" ? "var(--color-raised)" : mix(tone, 22)} />
          <rect x="36" y="11" width="52" height="62" rx="15" fill={cushion} />
          <rect x="36" y="11" width="52" height="21" rx="12" fill={back} />
          <rect x="50" y="15" width="24" height="7" rx="3.5" fill="#fff" opacity={state === "taken" ? 0.25 : 0.55} />
          <rect x="43" y="77" width="38" height="13" rx="6.5" fill={back} opacity="0.8" />
          {cabin === "first" && <rect x="90" y="30" width="3" height="40" rx="1.5" fill={state === "taken" ? "var(--color-line-strong)" : c} />}
        </>
      ) : (
        <>
          <rect x="7" y="5" width="86" height="90" rx="24" fill={shell} stroke={edge} strokeWidth="2.5" />
          <rect x="16" y="11" width="68" height="27" rx="13" fill={back} />
          <rect x="35" y="15" width="30" height="8" rx="4" fill="#fff" opacity={state === "taken" ? 0.25 : 0.55} />
          <rect x="16" y="41" width="68" height="44" rx="14" fill={cushion} />
          <rect x="9" y="36" width="6" height="46" rx="3" fill={edge} opacity="0.7" />
          <rect x="85" y="36" width="6" height="46" rx="3" fill={edge} opacity="0.7" />
          {cabin === "premium_economy" && <rect x="32" y="88" width="36" height="5" rx="2.5" fill={back} opacity="0.8" />}
        </>
      )}
      {state === "taken" && <rect x="4" y="4" width="92" height="92" rx="22" fill={`url(#h-${id})`} />}
      {state === "mine" && (
        <g>
          <circle cx={badge.x} cy={badge.y} r="15" fill="#fff" />
          <path d={`M${badge.x - 7} ${badge.y} l5 5 l9 -10`} fill="none" stroke="#d97706" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {state === "other" && (
        <g>
          <circle cx={badge.x} cy={badge.y} r="15" fill={tone} />
          <text x={badge.x} y={badge.y + 6} textAnchor="middle" fontSize="17" fontWeight="800" fill="#0b1730">{label}</text>
        </g>
      )}
      {state === "taken" && (
        <g transform={`translate(${badge.x - 9} ${badge.y - 11})`} fill="none" stroke="var(--color-muted)" strokeWidth="3" strokeLinecap="round">
          <rect x="1.5" y="9" width="15" height="11" rx="3" fill="var(--color-raised)" />
          <path d="M4.5 9V6a4.5 4.5 0 0 1 9 0v3" />
        </g>
      )}
    </svg>
  )
}

function GoldSeatPod({ seat, size, cabin, isMe, isOtherPax, onClick, showPrice = true, ownerIndex }: {
  seat: ApiSeat; size: number; cabin: CabinKey; isMe: boolean; isOtherPax: boolean; color: (typeof PAX_COLORS)[number] | null; onClick: () => void; showPrice?: boolean; ownerIndex?: number
}) {
  const taken = !seat.isAvailable && !isMe && !isOtherPax
  const state: SeatState = isMe ? "mine" : isOtherPax ? "other" : taken ? "taken" : "free"
  const c = CABIN_HEX[cabin] ?? CABIN_HEX.economy
  const legroom = seat.seatType === "extra_legroom"
  return (
    <button
      onClick={onClick}
      disabled={taken}
      aria-label={`Seat ${seat.seatNumber}, ${seat.isWindow ? "window" : seat.isAisle ? "aisle" : "middle"}${legroom ? ", extra legroom" : ""}${taken ? ", taken" : isMe ? ", your seat" : `, ${seat.price > 0 ? `₹${Math.round(seat.price).toLocaleString("en-IN")}` : "included"}`}`}
      style={{ width: size, height: size, ["--seat-glow" as string]: isMe ? "#f59e0b" : c }}
      className={`seat-btn group relative shrink-0 rounded-[24%] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-signal ${taken ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:-translate-y-1 hover:[filter:drop-shadow(0_8px_14px_color-mix(in_oklab,var(--seat-glow)_45%,transparent))]"} ${isMe ? "seat-pop [filter:drop-shadow(0_8px_16px_rgb(245_158_11/0.45))]" : ""}`}
    >
      <SeatGlyph cabin={cabin} state={state} tint={ownerIndex !== undefined ? PAX_HEX[ownerIndex % PAX_HEX.length] : undefined} label={seat.col} size={size} id={seat.id} />
      {legroom && state === "free" && <span className="absolute -bottom-1 left-1/2 h-1 w-1/2 -translate-x-1/2 rounded-full" style={{ background: c }} aria-hidden />}
      {showPrice && state === "free" && seat.price > 0 && size >= 60 && (
        <span className="absolute -right-1.5 -top-1.5 rounded-full border border-line bg-surface px-1.5 py-0.5 text-[10px] font-bold leading-none text-ink shadow-sm">+₹{Math.round(seat.price).toLocaleString("en-IN")}</span>
      )}
    </button>
  )
}

function LegendChip({ variant, label, cabin }: { variant: "available" | "selected" | "booked" | "locked"; label: string; cabin: string }) {
  const state: SeatState = variant === "selected" ? "mine" : variant === "available" ? "free" : "taken"
  return (
    <div className="flex items-center gap-1.5">
      <SeatGlyph cabin={cabin === "business" || cabin === "first" ? "economy" : cabin} state={state} size={20} id={`legend-${variant}`} />
      <span className="text-[13px] text-muted">{label}</span>
    </div>
  )
}

function SeatSummary({ legs, passengers, picks, activeLegIndex, activePassengerIndex, totalSeatPrice, allSeatsAssigned, submitting, submitError, onSelectPassenger, onSelectLeg, onClearSeat, onContinue, onSkip }: {
  legs: LegSeatMap[]; passengers: StoredPassenger[]; picks: SelectionMap; activeLegIndex: number; activePassengerIndex: number
  totalSeatPrice: number; allSeatsAssigned: boolean; submitting: boolean; submitError: string | null
  onSelectPassenger: (i: number) => void; onSelectLeg: (legIndex: number) => void; onClearSeat: (passengerId: string, legIndex?: number) => void; onContinue: () => void; onSkip: () => void
}) {
  const left = legs.reduce((n, _, l) => n + passengers.filter((p) => !picks[`${l}:${p.id}`]).length, 0)
  return (
    <div className="panel sticky top-24 p-5">
      <h2 className="text-base font-bold text-white">Your seats</h2>
      <ul className="mt-4 space-y-5">
        {passengers.map((p, pIdx) => (
          <li key={p.id}>
            <p className="mb-2 flex items-center gap-2.5">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-on-fill ${paxColor(pIdx).dot}`}>{paxInitials(p, pIdx)}</span>
              <span className="min-w-0 truncate text-[15px] font-bold text-ink">{paxFullName(p, pIdx)}</span>
            </p>
            <div className="space-y-1.5">
              {legs.map((leg, l) => {
                const seat = leg.seats.find((s) => s.id === picks[`${l}:${p.id}`])
                const on = activeLegIndex === l && activePassengerIndex === pIdx
                return (
                  <div key={leg.flightInstanceId} className={`flex min-h-12 items-center rounded-control border transition-colors ${on ? "border-amber-glow bg-raised" : "border-line hover:border-line-strong"}`}>
                    <button type="button" aria-pressed={on} onClick={() => { onSelectLeg(l); onSelectPassenger(pIdx) }} className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 px-3.5 text-left">
                      <span className="font-board text-[13px] text-slate-300">{leg.flight.origin} → {leg.flight.destination}</span>
                      {seat ? <span className="num text-[13px] text-muted">{seat.price > 0 ? `₹${Math.round(seat.price).toLocaleString("en-IN")}` : "Included"} <span className="font-board ml-1.5 text-[15px] font-bold text-accent">{seat.seatNumber}</span></span>
                        : <span className={`text-[13px] font-semibold ${on ? "text-accent" : "text-muted"}`}>{on ? "Pick on the map" : "Not picked"}</span>}
                    </button>
                    {seat && <button type="button" onClick={() => onClearSeat(p.id, l)} aria-label={`Remove seat ${seat.seatNumber}`} className="flex h-11 w-10 shrink-0 items-center justify-center text-muted hover:text-alert"><X className="h-4 w-4" aria-hidden /></button>}
                  </div>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="perforation my-5" />
      <div className="flex items-baseline justify-between gap-3"><span className="font-bold text-ink">Seats total</span><span className={`num text-2xl font-extrabold ${totalSeatPrice > 0 ? "text-accent" : "text-clear"}`}>{totalSeatPrice > 0 ? `₹${Math.round(totalSeatPrice).toLocaleString("en-IN")}` : "Included"}</span></div>
      {submitError && <div className="mt-4"><Notice>{submitError}</Notice></div>}
      <button onClick={onContinue} disabled={!allSeatsAssigned || submitting} className="btn pill-cta mt-5 w-full">{submitting ? "Holding your seats" : allSeatsAssigned ? "Continue to extras" : (() => { const l = legs.findIndex((_, li) => passengers.some((p) => !picks[`${li}:${p.id}`])); const p = l >= 0 ? passengers.find((x) => !picks[`${l}:${x.id}`]) : undefined; return p ? `Pick a seat for ${p.first_name}${legs.length > 1 ? `, ${legs[l].flight.origin} to ${legs[l].flight.destination}` : ""}` : "Pick your seats" })()}</button>
      {!allSeatsAssigned && <p className="num mt-2.5 text-center text-[13px] text-muted">{left} {left === 1 ? "seat" : "seats"} left to pick</p>}
      <button onClick={onSkip} className="btn btn-ghost btn-sm mt-2 w-full">Pick seats for me</button>
    </div>
  )
}

function SkipSeatModal({ step, cabin, seats, errorMessage, onCabinChange, onCheck, onBackToCabin, onChooseMode, onClose }: {
  step: "cabin" | "mode" | "error"; cabin: CabinKey; seats: ApiSeat[]; errorMessage: string | null
  onCabinChange: (c: CabinKey) => void; onCheck: () => void; onBackToCabin: () => void; onChooseMode: (mode: "random" | "together") => void; onClose: () => void
}) {
  return (
    <Modal open onClose={onClose} title={step === "error" ? "Not enough seats" : "Pick seats for me"}
      footer={step === "cabin" ? <button onClick={onCheck} className="btn btn-primary">Next</button> : <button onClick={onBackToCabin} className="btn btn-quiet">Choose another cabin</button>}>
      {step === "cabin" && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {CABIN_CLASSES.map((c) => {
            const inCabin = seats.filter((s) => s.cabinClass === c.key)
          const prices = inCabin.map((s) => s.price)
            if (!prices.length) return null
            return (
              <button key={c.key} aria-pressed={cabin === c.key} onClick={() => onCabinChange(c.key)} className={`rounded-control border p-4 text-left transition-colors ${cabin === c.key ? "border-amber-glow bg-raised" : "border-line hover:border-line-strong"}`}>
                <span className="block font-bold text-white">{c.label}</span><span className="num text-sm text-muted">{Math.min(...prices) > 0 ? `+₹${Math.min(...prices).toLocaleString("en-IN")} per seat` : "Included in your fare"}</span>
              </button>
            )
          })}
        </div>
      )}
      {step === "mode" && (
        <div className="space-y-2.5">
          {([["together", "Sit together", "Seats next to each other, where they're free"], ["random", "Any free seats", "The first open seats in this cabin"]] as const).map(([m, t, d]) => (
            <button key={m} onClick={() => onChooseMode(m)} className="w-full rounded-control border border-line p-4 text-left transition-colors hover:border-amber-glow"><span className="block font-bold text-white">{t}</span><span className="text-sm text-muted">{d}</span></button>
          ))}
        </div>
      )}
      {step === "error" && <p className="text-[15px] leading-relaxed text-slate-300">{errorMessage}</p>}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// 9. PageShell & Stepper
// ---------------------------------------------------------------------------

function PageShell({ children, selection }: { children?: ReactNode; selection?: CheckoutSelection | null; router?: ReturnType<typeof useRouter> }) {
  // Read the URL after mount so the server and first client render match.
  const [expired, setExpired] = useState(false)
  useEffect(() => { const id = setTimeout(() => setExpired(window.location.search.includes("expired")), 0); return () => clearTimeout(id) }, [])
  return (
    <CheckoutShell step={2} back={{ href: "/checkout/passengers", label: "Back to travellers" }} >
      <PageStyles />
      {expired && selection && (
        <div className="mb-5"><Notice tone="amber">Your 15-minute seat hold ran out, so the seats were released. Choose again to continue.</Notice></div>
      )}
      {children}
    </CheckoutShell>
  )
}


function CenteredMessage({ text }: { text: string }) {
  return <Loading label={text} />
}

function EmptyCabinCard({ cabinLabel }: { cabinLabel: string }) {
  return <div className="panel"><Empty title={`No ${cabinLabel.toLowerCase()} seats on this flight`}>Choose another cabin.</Empty></div>
}

function NoSeatMapCard() {
  return <div className="panel"><Empty title="This flight has no seat map">Your seat is given to you at check-in, free of charge.</Empty></div>
}

// ---------------------------------------------------------------------------
// 10. PageStyles
// ---------------------------------------------------------------------------

function PageStyles() {
  return (
    <style jsx global>{`

      @keyframes seatPop {
        0% { transform: scale(0.85); }
        50% { transform: scale(1.15); }
        100% { transform: scale(1); }
      }
      .seat-pop {
        animation: seatPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
      }

      @media (prefers-reduced-motion: reduce) {
        .seat-pop {
          animation: none !important;
        }
      }
    `}</style>
  )
}