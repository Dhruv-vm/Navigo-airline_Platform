// Staff console: sessions and roles.
import { test } from "node:test"
import assert from "node:assert/strict"
import { Client, newStaff } from "./helpers.mjs"

test("staff sign-in sets an httpOnly admin cookie", async () => {
  const c = await newStaff("SUPER_ADMIN")
  assert.ok(c.cookie("navigo_admin"))
  assert.match(c.lastSetCookie, /HttpOnly/i)
  assert.equal((await c.call("/api/admin/stats")).status, 200)
})

test("admin APIs refuse visitors", async () => {
  assert.equal((await new Client().call("/api/admin/stats")).status, 401)
})

test("each role only reaches its own areas", async () => {
  const gate = await newStaff("GATE_STAFF")
  assert.equal((await gate.call("/api/admin/gates")).status, 200)
  assert.equal((await gate.call("/api/admin/pricing")).status, 403)
  const finance = await newStaff("FINANCE")
  assert.equal((await finance.call("/api/admin/flights")).status, 403)
})

test("staff logout ends the console session", async () => {
  const c = await newStaff("SUPER_ADMIN")
  await c.call("/api/auth/logout?scope=admin", { method: "POST" })
  assert.equal((await c.call("/api/admin/stats")).status, 401)
})
