// Children and infants: ages, the one-infant-per-adult rule, and lap fares, all checked by the server.
import { test } from "node:test"
import assert from "node:assert/strict"
import { draftBooking, findFlight, newTraveller, passenger } from "./helpers.mjs"

const INFANT_FARE = 1500

test("an adult, a child and an infant: child pays the fare, infant the lap fare", async () => {
  const { client, user } = await newTraveller("family")
  const flight = await findFlight("DEL", "MAA", 16)
  const pax = [passenger("Mum", user.email, true), passenger("Kid", user.email, false, "child"), passenger("Baby", user.email, false, "infant")]
  const b = await draftBooking(client, flight, pax)
  assert.equal(b.status, 200, JSON.stringify(b.data))
  assert.equal(b.body.totalPrice, flight.perPax * 2 + INFANT_FARE)
  const paid = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: b.body.totalPrice, paymentMethod: "upi" } })
  assert.equal(paid.status, 200, JSON.stringify(paid.data))
  const seats = (await client.call(`/api/bookings/${b.bookingId}/seats`)).data.seats
  assert.equal(seats.length, 2, "the infant gets no seat")
})

test("more infants than adults is refused", async () => {
  const { client, user } = await newTraveller("twins")
  const flight = await findFlight("BOM", "BLR", 17)
  const r = await draftBooking(client, flight, [passenger("Dad", user.email, true), passenger("BabyA", user.email, false, "infant"), passenger("BabyB", user.email, false, "infant")])
  assert.equal(r.status, 400)
})

test("ages must match the traveller type", async () => {
  const { client, user } = await newTraveller("ages")
  const flight = await findFlight("HYD", "DEL", 17)
  const grownUpChild = { ...passenger("Big", user.email, false, "child"), dob: "1990-01-01" }
  assert.equal((await draftBooking(client, flight, [passenger("Lead", user.email), grownUpChild])).status, 400)
  const kidAsAdult = { ...passenger("Small", user.email, false, "adult"), dob: new Date(Date.now() - 5 * 365 * 86_400_000).toISOString().slice(0, 10) }
  assert.equal((await draftBooking(client, flight, [passenger("Lead", user.email), kidAsAdult])).status, 400)
})

test("a booking needs at least one adult", async () => {
  const { client, user } = await newTraveller("noadult")
  const flight = await findFlight("BLR", "CCU", 17)
  assert.equal((await draftBooking(client, flight, [passenger("Solo", user.email, true, "child")])).status, 400)
})
