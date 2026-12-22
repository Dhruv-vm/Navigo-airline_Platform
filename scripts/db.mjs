// Navigo database tool.
//   npm run db:setup     create/upgrade tables, then add flights on routes that have none
//   npm run db:migrate   copy everything from Supabase (or the old .data cache) into Neon
//   npm run db:check     show what is in the database
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"
import { buildTimetable } from "../db/seed-flights.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
for (const file of [".env.local", ".env"]) {
  const p = path.join(root, file)
  if (!fs.existsSync(p)) continue
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2")
  }
}
if (!process.env.DATABASE_URL) {
  console.error("\nDATABASE_URL is missing.\nCreate a project at https://console.neon.tech, copy the pooled connection string,\nand add it to .env.local as:\n\n  DATABASE_URL=postgresql://...\n")
  process.exit(1)
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 20000 })
client.on("notice", () => {})
const TABLES = ["users", "flights", "flight_instances", "bookings", "booking_passengers", "booking_seats", "saved_passengers"]

async function setup() {
  await client.query(fs.readFileSync(path.join(root, "db/schema.sql"), "utf8"))
  console.log("Tables ready.")
}

async function insertRows(table, rows) {
  if (!rows.length) return 0
  const { rows: meta } = await client.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = $1", [table])
  const known = new Set(meta.map((m) => m.column_name))
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => known.has(c))
  let added = 0
  for (let i = 0; i < rows.length; i += 500) {
    const res = await client.query(
      `insert into ${table} (${cols.join(", ")}) select ${cols.join(", ")} from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict do nothing`,
      [JSON.stringify(rows.slice(i, i + 500))]
    )
    added += res.rowCount
  }
  return added
}

// Adds timetable flights only for routes that have none, so flights you already have are never duplicated.
async function seedFlights() {
  const { rows } = await client.query("select distinct origin || '-' || destination route from flights")
  const have = new Set(rows.map((r) => r.route))
  const added = await insertRows("flights", buildTimetable().filter((f) => !have.has(`${f.origin}-${f.destination}`)))
  console.log(added ? `Added ${added} flights on routes that had none. Dates are created automatically when someone searches.` : "Every route already has flights.")
}

async function readSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  const data = {}
  for (const table of TABLES) {
    data[table] = []
    for (let from = 0; ; from += 1000) {
      const res = await fetch(`${url}/rest/v1/${table}?select=*&order=id&limit=1000&offset=${from}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`)
      const page = await res.json()
      data[table].push(...page)
      if (page.length < 1000) break
    }
  }
  return data
}

const CAPACITY = (aircraft = "") =>
  aircraft.includes("380") ? [399, 56, 76, 14] : aircraft.includes("777") ? [304, 24, 42, 8] : aircraft.includes("787") ? [216, 20, 16, 4] : [144, 18, 12, 6]

async function migrate() {
  let source = "Supabase"
  let data = null
  try {
    data = await readSupabase()
  } catch (err) {
    console.log(`Could not read Supabase (${err.message}).`)
  }
  const cache = path.join(root, ".data/navigo_db.json")
  const local = fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, "utf8")) : null
  if (data && !data.users.length) console.log("Supabase returned no users. Row level security hides them from the public key;\nadd SUPABASE_SERVICE_ROLE_KEY to .env.local and run this again to include them.")
  if (!data || !data.flights.length) {
    if (!local) throw new Error("Nothing to migrate: Supabase is unreachable and there is no .data/navigo_db.json.")
    data = local
    source = "local cache (.data/navigo_db.json)"
  }
  for (const t of TABLES) data[t] ??= []
  console.log(`Source: ${source}`)
  if (source === "Supabase" && data.users.length && !data.bookings.length) console.log("Supabase returned no bookings. If you expected some, add SUPABASE_SERVICE_ROLE_KEY and run this again.")
  const found = Object.fromEntries(TABLES.map((t) => [t, data[t].length]))

  const flights = new Map(data.flights.map((f) => [f.id, f]))
  const ids = (t) => new Set(data[t].map((r) => r.id))
  const users = ids("users"), instances = ids("flight_instances"), bookings = ids("bookings"), pax = ids("booking_passengers")
  const used = new Set(data.bookings.flatMap((b) => [b.depart_flight_instance_id, b.return_flight_instance_id]).concat(data.booking_seats.map((s) => s.flight_instance_id)))
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })

  // seats_* used to count remaining seats; Navigo now stores capacity and derives availability.
  // One row per flight+date; a row that a booking points to wins. Unused past dates are skipped.
  const seen = new Map()
  const moved = new Map()
  data.flight_instances = data.flight_instances
    .filter((i) => flights.has(i.flight_id))
    .sort((a, b) => Number(used.has(b.id)) - Number(used.has(a.id)))
    .filter((i) => {
      const k = `${i.flight_id}|${String(i.travel_date).slice(0, 10)}`
      if (seen.has(k)) { moved.set(i.id, seen.get(k)); return false }
      if (!used.has(i.id) && String(i.travel_date) < today) return false
      seen.set(k, i.id)
      return true
    })
    .map((i) => {
      const f = flights.get(i.flight_id)
      const [e, p, b, x] = CAPACITY(f.aircraft)
      return { ...i, seats_economy: e, seats_premium_economy: p, seats_business: b, seats_first: x, status: i.status || "SCHEDULED", tax_amount: i.tax_amount ?? Math.round(f.base_price * 0.12), fee_amount: i.fee_amount ?? 450, created_at: i.created_at ?? new Date().toISOString(), updated_at: i.updated_at ?? new Date().toISOString() }
    })
  const keptInst = ids("flight_instances")
  for (const b of data.bookings) for (const c of ["depart_flight_instance_id", "return_flight_instance_id"]) b[c] = moved.get(b[c]) ?? b[c]
  for (const s of data.booking_seats) s.flight_instance_id = moved.get(s.flight_instance_id) ?? s.flight_instance_id

  // Seats held by an unpaid draft older than the 15-minute hold are dead weight, so they are dropped.
  const live = new Set(data.bookings.filter((b) => b.status !== "draft").map((b) => b.id))
  const now = new Date().toISOString()
  const stamp = (r) => ({ ...r, created_at: r.created_at ?? now, updated_at: r.updated_at ?? r.created_at ?? now })
  const plan = {
    users: data.users.filter((u) => u.email && u.password).map(stamp),
    flights: data.flights.map((f) => stamp({ ...f, active: true, stops: f.stops ?? 0, aircraft: f.aircraft || "Airbus A320neo" })),
    flight_instances: data.flight_instances,
    bookings: data.bookings.filter((b) => !b.depart_flight_instance_id || keptInst.has(b.depart_flight_instance_id)).map((b) => stamp({ ...b, user_id: users.has(b.user_id) ? b.user_id : null, return_flight_instance_id: keptInst.has(b.return_flight_instance_id) ? b.return_flight_instance_id : null, status: b.status || "draft", passenger_count: b.passenger_count ?? 1 })),
    booking_passengers: data.booking_passengers.filter((p) => bookings.has(p.booking_id)).map((p) => stamp({ ...p, passenger_index: p.passenger_index ?? 0, passenger_type: p.passenger_type || "adult", is_primary_contact: !!p.is_primary_contact, first_name: p.first_name || "Traveler", last_name: p.last_name || "" })),
    booking_seats: data.booking_seats.filter((s) => live.has(s.booking_id) && instances.has(s.flight_instance_id) && keptInst.has(s.flight_instance_id)).map((s) => stamp({ ...s, passenger_id: pax.has(s.passenger_id) ? s.passenger_id : null, cabin_class: s.cabin_class || "economy" })),
    saved_passengers: data.saved_passengers.filter((p) => users.has(p.user_id)).map(stamp),
  }
  await client.query("begin")
  try {
    for (const t of TABLES) {
      const added = await insertRows(t, plan[t])
      const skipped = found[t] - plan[t].length
      console.log(`  ${t.padEnd(20)} found ${String(found[t]).padStart(6)}   copied ${String(added).padStart(6)}${skipped ? `   skipped ${skipped}` : ""}`)
    }
    await client.query("commit")
  } catch (err) {
    await client.query("rollback")
    throw err
  }
  console.log("Skipped rows are past dates nobody booked, duplicates, expired seat holds, or bookings for flights that no longer exist.")
  console.log("Done. Supabase and the old cache were only read, never changed.")
}

async function check() {
  for (const t of [...TABLES, "smart_checkins", "user_biometric_profiles", "seat_blocks", "addons", "admin_audit_logs"]) {
    const { rows } = await client.query(`select count(*)::int n from ${t}`)
    console.log(`  ${t.padEnd(24)} ${rows[0].n}`)
  }
}

try {
  await client.connect()
  const cmd = process.argv[2] || "setup"
  if (cmd === "setup") { await setup(); await seedFlights() }
  else if (cmd === "migrate") { await setup(); await migrate(); await seedFlights() }
  else if (cmd === "check") await check()
  else throw new Error(`Unknown command: ${cmd}`)
} catch (err) {
  console.error("\nFailed:", err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
