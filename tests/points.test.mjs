// NavPoints live on the server: a traveller can't spend points they don't have.
import { test } from "node:test"
import assert from "node:assert/strict"
import { draftBooking, findFlight, newTraveller, passenger } from "./helpers.mjs"

test("new travellers start with the welcome balance", async () => {
  const { client } = await newTraveller("pts")
  const r = await client.call("/api/points")
  assert.equal(r.status, 200)
  assert.equal(r.data.balance, 650)
})

test("claiming a million points doesn't make the flight free", async () => {
  const { client, user } = await newTraveller("ptscheat")
  const flight = await findFlight("HYD", "BLR", 14)
  const b = await draftBooking(client, flight, [passenger("Cheat", user.email)])
  const r = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: 50, paymentMethod: "upi", redeemedPoints: 1_000_000 } })
  assert.equal(r.status, 400, "only 650 points (₹325) can come off, so ₹50 doesn't cover it")
})

test("points are spent and earned by the server on payment", async () => {
  const { client, user } = await newTraveller("ptsuse")
  const flight = await findFlight("CCU", "DEL", 15)
  const b = await draftBooking(client, flight, [passenger("Points", user.email)])
  const due = flight.perPax - 325 // 650 points = ₹325
  const r = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: due, paymentMethod: "upi", redeemedPoints: 650 } })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  assert.equal(r.data.pointsRedeemed, 650)
  assert.ok(r.data.pointsEarned >= 120)
  assert.equal((await client.call("/api/points")).data.balance, r.data.pointsEarned)
})
