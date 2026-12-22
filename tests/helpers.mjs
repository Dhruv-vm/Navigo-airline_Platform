// Shared helpers for the API tests. They talk to a running server (npm run dev) over HTTP,
// keep cookies like a browser does, and create their own users, bookings and faces.
import assert from "node:assert/strict"

export const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "")

/** A browser-like client: remembers Set-Cookie and sends it back, and sends Origin like a real page. */
export class Client {
  constructor(origin = BASE) {
    this.jar = new Map(); this.origin = origin
    // Each test client looks like a different visitor, as in real life, so per-address limits don't pile up across tests.
    this.ip = `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 254 + 1) | 0}`
  }
  cookie(name) { return this.jar.get(name) }
  async call(path, { method = "GET", body, headers = {} } = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "content-type": "application/json",
        origin: this.origin,
        "x-forwarded-for": this.ip,
        ...(this.jar.size ? { cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    })
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = c.split(";")
      const i = pair.indexOf("=")
      const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim()
      const expired = attrs.some((a) => /max-age=0/i.test(a.trim()))
      if (expired || !value) this.jar.delete(name); else this.jar.set(name, value)
      this.lastSetCookie = c
    }
    const text = await res.text()
    let data = {}
    try { data = text ? JSON.parse(text) : {} } catch { data = { raw: text } }
    return { status: res.status, data, headers: res.headers }
  }
}

export const unique = (tag) => `${tag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
export const isoDay = (daysAhead) => new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10)

/** Signs up a fresh traveller and returns a signed-in client. */
export async function newTraveller(tag = "test") {
  const c = new Client()
  const user = { name: "Test Traveller", email: `${unique(tag)}@navigo.dev`, phone: "9876500000", password: "testpass123" }
  const s = await c.call("/api/auth/signup", { method: "POST", body: user })
  assert.equal(s.status, 200, `signup: ${JSON.stringify(s.data)}`)
  const l = await c.call("/api/auth/login", { method: "POST", body: { email: user.email, password: user.password } })
  assert.equal(l.status, 200, `login: ${JSON.stringify(l.data)}`)
  return { client: c, user }
}

/** A staff client signed in through the development demo button. */
export async function newStaff(role = "SUPER_ADMIN") {
  const c = new Client()
  const r = await c.call("/api/auth/admin-demo", { method: "POST", body: { role } })
  assert.equal(r.status, 200, `admin demo sign-in (set ALLOW_DEMO_ADMIN=true): ${JSON.stringify(r.data)}`)
  return c
}

/** First flight on a route and date, with its all-in price per traveller. */
export async function findFlight(origin, destination, daysAhead) {
  const date = isoDay(daysAhead)
  const r = await new Client().call(`/api/flights?origin=${origin}&destination=${destination}&date=${date}`)
  assert.equal(r.status, 200)
  assert.ok(Array.isArray(r.data) && r.data.length, `no flights ${origin}-${destination} on ${date}`)
  const f = r.data[0]
  return { f, date, iid: f.flight_instance_id, fare: f.final_price, tax: f.tax_amount + f.fee_amount, perPax: f.final_price + f.tax_amount + f.fee_amount }
}

export const passenger = (firstName, email, primary = true, type = "adult") => ({
  type, title: type === "adult" ? "Mr" : "Mstr", firstName, lastName: "Test", dob: type === "infant" ? isoDay(-300) : type === "child" ? isoDay(-6 * 365) : "1995-01-01",
  gender: "Male", nationality: "India", email, countryCode: "+91", mobile: "9876500000", isPrimaryContact: primary,
})

/** Creates a draft booking at the honest price; returns ids. */
export async function draftBooking(client, flight, pax) {
  const fares = pax.reduce((n, p) => n + (p.type === "infant" ? 1500 : flight.fare), 0) // infants: flat lap fare
  const taxes = pax.reduce((n, p) => n + (p.type === "infant" ? 0 : flight.tax), 0)
  const body = { departFlightInstanceId: flight.iid, returnFlightInstanceId: null, passengers: pax, baseFare: fares, taxesAndFees: taxes, seatSelectionPrice: 0, mealsPrice: 0, totalPrice: fares + taxes }
  const r = await client.call("/api/bookings", { method: "POST", body })
  return { ...r, body, bookingId: r.data.bookingId, passengerIds: (r.data.passengers ?? []).map((p) => p.id), total: r.data.totalPrice ?? fares + taxes }
}

/** A unit-length 128-number "face", seeded so the same seed is the same person. */
export function face(seed) {
  let x = seed >>> 0 || 1
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) / 4294967296) * 2 - 1 }
  const v = Array.from({ length: 128 }, rnd)
  const n = Math.hypot(...v)
  return v.map((a) => a / n)
}
/** The same face, scanned again (a little camera noise). */
export const rescan = (v, seed = 7, noise = 0.004) => { const j = face(seed); return v.map((a, i) => a + j[i] * noise) }
