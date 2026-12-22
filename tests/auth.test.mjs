// Sign-in, sessions and attempt limits.
import { test } from "node:test"
import assert from "node:assert/strict"
import { BASE, Client, newTraveller, unique } from "./helpers.mjs"

test("sign-in sets an httpOnly session cookie and never returns the token", async () => {
  const { client } = await newTraveller("auth")
  assert.ok(client.cookie("navigo_session"), "navigo_session cookie set")
  assert.match(client.lastSetCookie, /HttpOnly/i)
  assert.match(client.lastSetCookie, /SameSite=lax/i)
  const me = await client.call("/api/auth/me")
  assert.equal(me.status, 200)
  assert.ok(me.data.user?.email)
})

test("the login response carries no token", async () => {
  const c = new Client()
  const email = `${unique("tok")}@navigo.dev`
  await c.call("/api/auth/signup", { method: "POST", body: { name: "T", email, phone: "9876500000", password: "testpass123" } })
  const l = await c.call("/api/auth/login", { method: "POST", body: { email, password: "testpass123" } })
  assert.equal(l.status, 200)
  assert.equal(l.data.token, undefined)
})

test("logout clears the session", async () => {
  const { client } = await newTraveller("logout")
  await client.call("/api/auth/logout", { method: "POST" })
  assert.equal(client.cookie("navigo_session"), undefined)
  assert.equal((await client.call("/api/auth/me")).status, 401)
})

test("a change sent from another website with the session cookie is ignored", async () => {
  const { client } = await newTraveller("csrf")
  const evil = new Client("https://evil.example")
  evil.jar = new Map(client.jar)
  const r = await evil.call("/api/bookings", { method: "POST", body: {} })
  assert.equal(r.status, 401, "cross-site POST must not be authenticated")
})

test("password guessing is limited", async () => {
  const c = new Client()
  const email = `${unique("guess")}@navigo.dev`
  const codes = []
  for (let i = 0; i < 10; i++) codes.push((await c.call("/api/auth/login", { method: "POST", body: { email, password: `wrong${i}` } })).status)
  assert.deepEqual(codes.slice(0, 8), Array(8).fill(401))
  assert.equal(codes[8], 429)
})

test("security headers are sent", async () => {
  const res = await fetch(BASE + "/")
  assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors 'self'/)
  assert.equal(res.headers.get("x-content-type-options"), "nosniff")
  assert.ok(res.headers.get("strict-transport-security"))
})
