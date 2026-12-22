// After booking: cancel with a refund, change seat, add extras.
import { test } from "node:test"
import assert from "node:assert/strict"
import { Client, draftBooking, findFlight, newTraveller, passenger } from "./helpers.mjs"

async function paidBooking(tag, route = ["DEL", "BLR", 25]) {
  const { client, user } = await newTraveller(tag)
  const flight = await findFlight(...route)
  const b = await draftBooking(client, flight, [passenger("Manage", user.email)])
  const pay = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax, paymentMethod: "card" } })
  assert.equal(pay.status, 200, JSON.stringify(pay.data))
  return { client, flight, b, pay: pay.data }
}

test("a fresh booking far out cancels for free and frees the seat", async () => {
  const { client, flight, b, pay } = await paidBooking("cxfree")
  const seats = (await client.call(`/api/bookings/${b.bookingId}/seats`)).data.seats
  const q = (await client.call(`/api/bookings/${b.bookingId}/cancel`)).data
  assert.equal(q.ok, true)
  assert.equal(q.free, true, "booked minutes ago, flying in 25 days")
  assert.equal(q.refund, pay.amountPaid)
  const done = await client.call(`/api/bookings/${b.bookingId}/cancel`, { method: "POST", body: { refund: q.refund } })
  assert.equal(done.status, 200, JSON.stringify(done.data))
  const map = (await new Client().call(`/api/flights/${flight.iid}/seats`)).data.seats
  assert.equal(map.find((s) => s.seatNumber === seats[0].seatNumber)?.isAvailable, true, "seat released")
  assert.equal((await client.call(`/api/bookings/${b.bookingId}/cancel`)).data.ok, false, "can't cancel twice")
  assert.equal((await client.call("/api/points")).data.balance, 650, "earned points taken back")
})

test("a cancel with a stale refund amount is refused", async () => {
  const { client, b } = await paidBooking("cxstale", ["BOM", "HYD", 26])
  const r = await client.call(`/api/bookings/${b.bookingId}/cancel`, { method: "POST", body: { refund: 1 } })
  assert.equal(r.status, 409)
})

test("someone else can't cancel your booking", async () => {
  const { b } = await paidBooking("cxowner", ["HYD", "MAA", 27])
  const stranger = (await newTraveller("stranger")).client
  assert.equal((await stranger.call(`/api/bookings/${b.bookingId}/cancel`)).status, 404)
})

test("seat change: free move in the same cabin, upgrades refused", async () => {
  const { client, flight, b } = await paidBooking("seatchg", ["BLR", "BOM", 28])
  const map = (await client.call(`/api/flights/${flight.iid}/seats`)).data.seats.filter((s) => s.isAvailable !== false)
  const pid = b.passengerIds[0]
  const free = map.find((s) => s.cabinClass === "economy")
  const r = await client.call(`/api/bookings/${b.bookingId}/manage`, { method: "POST", body: { action: "seat", flightInstanceId: flight.iid, passengerId: pid, seatNumber: free.seatNumber } })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  const upgrade = map.find((s) => s.price > 0)
  if (upgrade) {
    const u = await client.call(`/api/bookings/${b.bookingId}/manage`, { method: "POST", body: { action: "seat", flightInstanceId: flight.iid, passengerId: pid, seatNumber: upgrade.seatNumber } })
    assert.equal(u.status, 409)
  }
})

test("extras after booking are charged at catalogue prices", async () => {
  const { client, b } = await paidBooking("extra2", ["CCU", "BLR", 29])
  const list = (await client.call("/api/addons")).data
  const item = (Array.isArray(list) ? list : list.addons ?? []).find((a) => a.active !== false && Number(a.price) > 0)
  if (!item) return
  const cheap = await client.call(`/api/bookings/${b.bookingId}/manage`, { method: "POST", body: { action: "extras", items: [{ id: item.id, qty: 1 }], amountPaid: 1 } })
  assert.equal(cheap.status, 400)
  const ok = await client.call(`/api/bookings/${b.bookingId}/manage`, { method: "POST", body: { action: "extras", items: [{ id: item.id, qty: 1 }], amountPaid: Number(item.price) } })
  assert.equal(ok.status, 200, JSON.stringify(ok.data))
  assert.equal(ok.data.total, Number(item.price))
})

test("the receipt shows the PNR and the amount paid, and only to the owner", async () => {
  const { client, b, pay } = await paidBooking("receipt", ["BOM", "CCU", 30])
  const res = await fetch(`${(await import("./helpers.mjs")).BASE}/api/bookings/${b.bookingId}/receipt`, { headers: { cookie: [...client.jar].map(([k, v]) => `${k}=${v}`).join("; ") } })
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.ok(html.includes(pay.pnr))
  assert.ok(html.includes(Number(pay.amountPaid).toLocaleString("en-IN")))
  const stranger = (await newTraveller("rcpt2")).client
  assert.equal((await stranger.call(`/api/bookings/${b.bookingId}/receipt`)).status, 404)
})
