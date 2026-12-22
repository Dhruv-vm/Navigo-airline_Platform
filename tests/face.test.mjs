// One face, one traveller: P2 can't check in or board with P1's face.
import { test } from "node:test"
import assert from "node:assert/strict"
import { Client, draftBooking, face, findFlight, newTraveller, passenger, rescan } from "./helpers.mjs"

test("each traveller needs their own face, at check-in and at the gate", async () => {
  const { client, user } = await newTraveller("face")
  const flight = await findFlight("DEL", "HYD", 5)
  const b = await draftBooking(client, flight, [passenger("Pone", user.email, true), passenger("Ptwo", user.email, false)])
  assert.equal(b.status, 200, JSON.stringify(b.data))
  const paid = await client.call(`/api/bookings/${b.bookingId}/confirm`, { method: "POST", body: { amountPaid: flight.perPax * 2, paymentMethod: "upi" } })
  assert.equal(paid.status, 200, JSON.stringify(paid.data))

  const seed = Date.now() % 1_000_000_007
  const P1 = face(seed), P2 = face(seed + 1)
  const [p1, p2] = b.passengerIds
  const checkIn = (pid, descriptor) => client.call("/api/checkin/smart", { method: "POST", body: { bookingId: b.bookingId, passengerId: pid, flightInstanceId: flight.iid, consent: true, descriptor } })
  const gate = (token, descriptor) => new Client().call("/api/gate/verify", { method: "POST", body: { token, gate: "A1", descriptor } })

  const one = await checkIn(p1, P1)
  assert.equal(one.status, 200, JSON.stringify(one.data))
  assert.equal((await checkIn(p2, rescan(P1))).status, 409, "P2 with P1's face")
  assert.equal((await checkIn(p2, P1)).status, 409, "P2 with P1's exact scan")
  const two = await checkIn(p2, P2)
  assert.equal(two.status, 200, JSON.stringify(two.data))
  assert.equal((await checkIn(p1, P2)).status, 409, "P1 re-checking in with P2's face")

  assert.equal((await gate(two.data.qrToken, rescan(P1, 3))).data.status, "DENIED", "P1's face on P2's pass")
  assert.equal((await gate(one.data.qrToken, rescan(P1, 4))).data.status, "ALLOWED")
  assert.equal((await gate(one.data.qrToken, rescan(P1, 5))).data.status, "DENIED", "a pass works once")
  assert.equal((await gate(two.data.qrToken, rescan(P2, 6))).data.status, "ALLOWED")
})
