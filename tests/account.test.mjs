// The traveller's own account: profile, password, saved travellers, deleting the account.
import { test } from "node:test"
import assert from "node:assert/strict"
import { Client, newTraveller } from "./helpers.mjs"

test("profile can be read and edited", async () => {
  const { client, user } = await newTraveller("acct")
  const me = await client.call("/api/account")
  assert.equal(me.status, 200)
  assert.equal(me.data.user.email, user.email)
  assert.equal((await client.call("/api/account", { method: "PATCH", body: { name: "Asha Rao", phone: "9876512345" } })).status, 200)
  assert.equal((await client.call("/api/account")).data.user.name, "Asha Rao")
  assert.equal((await client.call("/api/account", { method: "PATCH", body: { name: "<script>", phone: "" } })).status, 400)
})

test("changing the password needs the current one, and the new one works", async () => {
  const { client, user } = await newTraveller("pw")
  assert.equal((await client.call("/api/account", { method: "PATCH", body: { currentPassword: "wrong-one", newPassword: "newpass456" } })).status, 400)
  assert.equal((await client.call("/api/account", { method: "PATCH", body: { currentPassword: user.password, newPassword: "newpass456" } })).status, 200)
  const fresh = new Client()
  assert.equal((await fresh.call("/api/auth/login", { method: "POST", body: { email: user.email, password: "newpass456" } })).status, 200)
})

test("deleting the account signs out and frees the email", async () => {
  const { client, user } = await newTraveller("del")
  assert.equal((await client.call("/api/account", { method: "DELETE", body: { password: "nope" } })).status, 400)
  const r = await client.call("/api/account", { method: "DELETE", body: { password: user.password } })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  assert.equal((await client.call("/api/auth/me")).status, 401)
  assert.equal((await new Client().call("/api/auth/login", { method: "POST", body: { email: user.email, password: user.password } })).status, 401)
  assert.equal((await new Client().call("/api/auth/signup", { method: "POST", body: { name: "Again", email: user.email, phone: "9876500000", password: "testpass123" } })).status, 200)
})

test("account API refuses visitors", async () => {
  assert.equal((await new Client().call("/api/account")).status, 401)
})
