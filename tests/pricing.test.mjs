// Prices are decided by the server: tampered totals, seat prices, extras and underpayment are refused.
import { test } from "node:test"
import assert from "node:assert/strict"
import { draftBooking, findFlight, newTraveller, passenger } from "./helpers.mjs"

test("a tampered total is refused and the honest one accepted", async () => {
  const { client, user } = await newTraveller("price")
  const flight = await findFlight("BOM", "MAA", 9)
  const pax = [passenger("Price", user.email)]
  const bad = await client.call("/api/bookings", { method: "POST", body: { departFlightInstanceId: flight.iid, returnFlightInstanceId: null, passengers: pax, baseFare: flight.fare, taxesAndFees: flight.tax, seatSelectionPrice: 0, mealsPrice: 0, totalPrice: 100 } })
  assert.equal(bad.status, 409)
  const ok = await draftBooking(client, flight, pax)
  assert.equal(ok.status, 200, JSON.stringify(ok.data))
})

test("seat prices come from the server, not the browser", async () => {
  const { client, user } = await newTraveller("seat")
  const flight = await findFlight("DEL", "HYD", 11)
  const b = await draftBooking(client, flight, [passenger("Seat", user.email)])
  const map = await client.call(`/api/flights/${flight.iid}/seats`)
  const seats = map.data.seats.filter((s) => s.isAvailable !== false)
  const eco = seats.find((s) => s.cabinClass === "economy")
  const upgrade = seats.find((s) => s.cabinClass !== "economy")
  const pid = b.passengerIds[0]
  if (upgrade) {
    const r = await client.call(`/api/bookings/${b.bookingId}/seats`, { method: "POST", body: { legs: [{ flightInstanceId: flight.iid, seats: [{ passengerId: pid, seatNumber: upgrade.seatNumber, price: 1 }] }] } })
    assert.equal(r.status, 200)
    assert.equal(r.data.seatSelectionPrice, upgrade.price, "upgrade priced by the server")
  }
  const r = await client.call(`/api/bookings/${b.bookingId}/seats`, { method: "POST", body: { legs: [{ flightInstanceId: flight.iid, seats: [{ passengerId: pid, seatNumber: eco.seatNumber, price: 99999 }] }] } })
  assert.equal(r.status, 200)
  assert.equal(r.data.seatSelectionPrice, 0, "standard seat is included")
})

test("underpaying is refused and paying in full confirms", async () => {
  const { client, user } = await newTraveller("pay")
  const flight = await findFlight("BLR", "DEL", 12)
  const b = await draftBooking(client, flight, [passenger("Pay", user.email)])
  assert.equal((await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: 10, paymentMethod: "upi" } })).status, 400)
  const ok = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax, paymentMethod: "upi" } })
  assert.equal(ok.status, 200, JSON.stringify(ok.data))
  assert.match(ok.data.pnr, /^[A-Z2-9]{6}$/)
})

test("extras are charged at catalogue prices, whatever the browser says", async () => {
  const { client, user } = await newTraveller("extras")
  const flight = await findFlight("MAA", "BOM", 13)
  const b = await draftBooking(client, flight, [passenger("Extra", user.email)])
  const catalogue = (await client.call("/api/addons")).data
  const items = (Array.isArray(catalogue) ? catalogue : catalogue.addons ?? []).filter((a) => a.active !== false && Number(a.price) > 0)
  if (!items.length) return
  const bag = items[0]
  // Claims the extra costs ₹1 and pays only the fare plus ₹1.
  const cheat = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax + 1, paymentMethod: "upi", addons: [{ id: bag.id, title: bag.name, price: 1 }] } })
  assert.equal(cheat.status, 400, "paying ₹1 for an extra is refused")
  const honest = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax + Number(bag.price), paymentMethod: "upi", addons: [{ id: bag.id, title: bag.name, price: Number(bag.price) }] } })
  assert.equal(honest.status, 200, JSON.stringify(honest.data))
})
