// Schema additions made after the first release, applied once when the server starts (instrumentation.ts).
// Requests never run DDL themselves: an ALTER TABLE inside a busy transaction can deadlock with the rows
// it holds. Code that needs these columns awaits schemaReady(), which resolves once, at startup.
import { query } from "@/lib/db"

const STATEMENTS = [
  `alter table users add column if not exists nav_points integer not null default 650 check (nav_points >= 0)`,
  `alter table bookings add column if not exists points_redeemed integer not null default 0`,
  `alter table bookings add column if not exists points_earned integer not null default 0`,
  `alter table bookings add column if not exists cancelled_at timestamptz`,
  `alter table bookings add column if not exists cancellation_fee numeric(12,2)`,
  `alter table bookings add column if not exists refund_amount numeric(12,2)`,
  `alter table users add column if not exists deleted_at timestamptz`,
  `create table if not exists rate_limits (key text primary key, count integer not null, reset_at timestamptz not null)`,
  `create table if not exists fare_history (
     route text not null, travel_date date not null, observed_on date not null, price numeric(12,2) not null,
     primary key (route, travel_date, observed_on))`,
]

const g = globalThis as unknown as { navigoSchema?: Promise<void> }

/** Applies the additions once per server process; later calls return the same promise. */
export function schemaReady(): Promise<void> {
  g.navigoSchema ??= (async () => {
    for (const sql of STATEMENTS) {
      await query(sql).catch((e) => { console.error("[migrate]", (e as Error).message); throw e })
    }
  })().catch((e) => { g.navigoSchema = undefined; throw e })
  return g.navigoSchema
}
