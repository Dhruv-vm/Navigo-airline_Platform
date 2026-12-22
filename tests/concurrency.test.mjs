// Many people at once: races must end with exactly one winner, clear errors for the rest, and no 500s.
import { test } from "node:test"
import assert from "node:assert/strict"
import { Client, draftBooking, findFlight, newTraveller, passenger } from "./helpers.mjs"

const statuses = (rs) => rs.map((r) => r.status)
const no500 = (rs, what) => assert.ok(rs.every((r) => r.status < 500), `${what}: server errors ${JSON.stringify(statuses(rs))}`)

test("10 travellers grab the same seat at once: one gets it", async () => {
  const flight = await findFlight("SIN", "DEL", 18)
  const people = await Promise.all(Array.from({ length: 10 }, (_, i) => newTraveller(`race${i}`)))
  const drafts = await Promise.all(people.map(({ client, user }) => draftBooking(client, flight, [passenger("Race", user.email)])))
  drafts.forEach((d) => assert.equal(d.status, 200, JSON.stringify(d.data)))
  const map = await new Client().call(`/api/flights/${flight.iid}/seats`)
  const seat = map.data.seats.find((s) => s.cabinClass === "economy" && s.isAvailable !== false)
  const tries = await Promise.all(people.map(({ client }, i) => client.call(`/api/bookings/${drafts[i].bookingId}/seats`, {
    method: "POST", body: { legs: [{ flightInstanceId: flight.iid, seats: [{ passengerId: drafts[i].passengerIds[0], seatNumber: seat.seatNumber, price: 0 }] }] },
  })))
  no500(tries, "seat race")
  assert.equal(tries.filter((r) => r.status === 200).length, 1, `exactly one winner: ${JSON.stringify(statuses(tries))}`)
  assert.ok(tries.filter((r) => r.status !== 200).every((r) => r.status === 409), "losers get a clear 'taken' answer")
})

test("double-tapping Pay creates one PNR", async () => {
  const { client, user } = await newTraveller("dbl")
  const flight = await findFlight("DXB", "BOM", 19)
  const b = await draftBooking(client, flight, [passenger("Double", user.email)])
  const pays = await Promise.all(Array.from({ length: 5 }, () => client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax, paymentMethod: "card" } })))
  no500(pays, "double pay")
  const pnrs = new Set(pays.filter((r) => r.status === 200).map((r) => r.data.pnr))
  assert.equal(pnrs.size, 1, `one PNR, got ${[...pnrs]}: ${JSON.stringify(statuses(pays))}`)
})

test("the same points can't be spent twice at the same moment", async () => {
  const { client, user } = await newTraveller("pts2x")
  const flight = await findFlight("BLR", "HYD", 20)
  const [a, b] = await Promise.all([draftBooking(client, flight, [passenger("One", user.email)]), draftBooking(client, flight, [passenger("Two", user.email)])])
  const due = flight.perPax - 325
  const pays = await Promise.all([a, b].map((d) => client.call(`/api/bookings/${d.bookingId}/confirm`, { method: "POST", body: { amountPaid: due, paymentMethod: "upi", redeemedPoints: 650 } })))
  no500(pays, "points race")
  const ok = pays.filter((r) => r.status === 200)
  const spent = ok.reduce((n, r) => n + (r.data.pointsRedeemed ?? 0), 0)
  const earned = ok.reduce((n, r) => n + (r.data.pointsEarned ?? 0), 0)
  const balance = (await client.call("/api/points")).data.balance
  // Payments are settled one at a time: the second can only use the 650 plus what the first just earned.
  assert.equal(balance, 650 - spent + earned, `balance ${balance} = 650 - ${spent} + ${earned}`)
  assert.ok(balance >= 0)
  assert.ok(spent <= 650 + earned)
})

test("cancelling twice at once refunds once", async () => {
  const { client, user } = await newTraveller("cx2")
  const flight = await findFlight("MAA", "CCU", 21)
  const b = await draftBooking(client, flight, [passenger("Cancel", user.email)])
  assert.equal((await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax, paymentMethod: "upi" } })).status, 200)
  const quote = (await client.call(`/api/bookings/${b.bookingId}/cancel`)).data
  assert.ok(quote.ok, JSON.stringify(quote))
  const tries = await Promise.all(Array.from({ length: 4 }, () => client.call(`/api/bookings/${b.bookingId}/cancel`, { method: "POST", body: { refund: quote.refund } })))
  no500(tries, "cancel race")
  assert.equal(tries.filter((r) => r.status === 200).length, 1, JSON.stringify(statuses(tries)))
})

test("a burst of 60 searches and 15 bookings at once: no server errors", async () => {
  const flight = await findFlight("DEL", "BOM", 22)
  const searches = Array.from({ length: 60 }, (_, i) => new Client().call(`/api/flights?origin=${["DEL", "BOM", "BLR"][i % 3]}&destination=${["BOM", "BLR", "DEL"][i % 3]}&date=${flight.date}`))
  const people = await Promise.all(Array.from({ length: 15 }, (_, i) => newTraveller(`burst${i}`)))
  const bookings = people.map(({ client, user }) => draftBooking(client, flight, [passenger("Burst", user.email)]))
  const rs = await Promise.all([...searches, ...bookings])
  no500(rs, "burst")
  assert.ok(rs.slice(60).every((r) => r.status === 200 || r.status === 409), JSON.stringify(statuses(rs.slice(60))))
})

test("two travellers checking in with the same face at the same moment: one succeeds", async () => {
  const { face } = await import("./helpers.mjs")
  const { client, user } = await newTraveller("facerace")
  const flight = await findFlight("BOM", "DEL", 6)
  const b = await draftBooking(client, flight, [passenger("Aone", user.email, true), passenger("Atwo", user.email, false)])
  assert.equal((await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax * 2, paymentMethod: "upi" } })).status, 200)
  const same = face((Date.now() % 1_000_000_007) + 99)
  const tries = await Promise.all(b.passengerIds.map((pid) => client.call("/api/checkin/smart", { method: "POST", body: { bookingId: b.bookingId, passengerId: pid, flightInstanceId: flight.iid, consent: true, descriptor: same } })))
  no500(tries, "face race")
  assert.deepEqual(statuses(tries).sort(), [200, 409])
})
