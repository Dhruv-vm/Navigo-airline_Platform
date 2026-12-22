// Server-side database access for Neon (PostgreSQL).
//
//   query(sql, params)  plain parameterised SQL, returns rows
//   tx(fn)              runs fn inside BEGIN/COMMIT on one connection
//   db.from("table")    small chainable helper for simple CRUD; returns { data, error }
//
// There is deliberately no offline fallback: if the database is unreachable the
// caller gets an error instead of silently writing to a local file.
import { Pool, types, type PoolClient } from "pg"

// Keep dates as "YYYY-MM-DD" and timestamps as ISO strings so nothing shifts by timezone.
types.setTypeParser(types.builtins.DATE, (v) => v)
types.setTypeParser(types.builtins.TIMESTAMPTZ, (v) => new Date(v).toISOString())
types.setTypeParser(types.builtins.NUMERIC, Number)
types.setTypeParser(types.builtins.INT8, Number)

/**
 * Two runtimes, two connection strategies:
 *  - Node (next dev / next start): one long-lived pool per process.
 *  - Cloudflare Workers: a socket can't be shared between requests, so each query or transaction
 *    opens its own short connection. Through Hyperdrive (the HYPERDRIVE binding) that costs almost
 *    nothing, because Hyperdrive keeps the real connections to Neon warm at the edge.
 */
export const onWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers"

type WorkerEnv = { HYPERDRIVE?: { connectionString: string }; DATABASE_URL?: string }
// Cache the loaded module, never a pending promise: on Workers a promise started by one request can't be
// awaited by another. import() is idempotent, so concurrent first requests just each await it.
let workerEnv: WorkerEnv | null = null
async function loadWorkerEnv(): Promise<WorkerEnv> {
  workerEnv ??= ((await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ "cloudflare:workers")) as { env: WorkerEnv }).env
  return workerEnv
}

async function connectionString(): Promise<string> {
  const env = onWorkers ? await loadWorkerEnv() : {}
  const s = env.HYPERDRIVE?.connectionString || env.DATABASE_URL || process.env.DATABASE_URL
  if (!s) throw new Error("DATABASE_URL is not set. Add your Neon connection string to .env.local (see .env.example).")
  return s
}

const globalForDb = globalThis as unknown as { navigoPool?: Pool }

async function getPool(): Promise<Pool> {
  if (!globalForDb.navigoPool) {
    globalForDb.navigoPool = new Pool({
      connectionString: await connectionString(),
      max: Number(process.env.DB_POOL_MAX) || 20, // enough for bursts; Neon's pooler sits in front
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000, // Neon may need a moment to wake from idle
    })
    globalForDb.navigoPool.on("error", (err) => console.error("[db] idle client error:", err.message))
  }
  return globalForDb.navigoPool
}

// Workers: one small pool per request. A request may hold at most 6 open sockets, so the pool caps itself at 5
// and queues the rest (a page pricing many routes at once would otherwise fail to connect). Sockets can't be
// shared between requests, so vinext's cacheForRequest gives every request its own pool; Hyperdrive keeps the
// real Neon connections warm, so opening these is cheap.
type PoolFactory = () => Promise<Pool>
let requestPool: PoolFactory | null = null
async function loadRequestPool(): Promise<PoolFactory> {
  if (!requestPool) {
    const { cacheForRequest } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "vinext/cache")
    requestPool ??= cacheForRequest(async () => {
      const pool = new Pool({ connectionString: await connectionString(), max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 15_000 })
      pool.on("error", (err) => console.error("[db] idle client error:", err.message))
      return pool
    })
  }
  return requestPool
}

async function workerPool(): Promise<Pool> {
  return (await loadRequestPool())()
}

/** Socket errors from the Workers runtime can arrive without a message; say what failed. */
function named(err: unknown): never {
  if (err instanceof Error && !err.message) err.message = "Database connection failed"
  throw err
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>
export type DbResult = { data: any; error: { message: string; code?: string } | null }

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const pool = onWorkers ? await workerPool() : await getPool()
  const res = await pool.query(text, params as any[]).catch(named)
  return res.rows as T[]
}

export async function queryOne<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(text, params))[0] ?? null
}

async function inTransaction<T>(client: PoolClient, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  try {
    await client.query("BEGIN")
    const out = await fn(client)
    await client.query("COMMIT")
    return out
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    throw err
  }
}

export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await (onWorkers ? await workerPool() : await getPool()).connect().catch(named)
  try {
    return await inTransaction(client, fn)
  } finally {
    client.release()
  }
}

const IDENT = /^[a-z_][a-z0-9_]*$/
const ident = (name: string) => {
  if (!IDENT.test(name)) throw new Error(`Invalid SQL identifier: ${name}`)
  return `"${name}"`
}

// table -> embedded table -> how they join
const RELATIONS: Record<string, Record<string, { one: boolean; local: string; foreign: string }>> = {
  flight_instances: { flights: { one: true, local: "flight_id", foreign: "id" } },
  flights: { flight_instances: { one: false, local: "id", foreign: "flight_id" } },
  bookings: {
    booking_passengers: { one: false, local: "id", foreign: "booking_id" },
    booking_seats: { one: false, local: "id", foreign: "booking_id" },
  },
  booking_passengers: { bookings: { one: true, local: "booking_id", foreign: "id" } },
  booking_seats: { booking_passengers: { one: true, local: "passenger_id", foreign: "id" } },
}

function splitTopLevel(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ""
  for (const ch of s) {
    if (ch === "(") depth++
    if (ch === ")") depth--
    if (ch === "," && depth === 0) {
      out.push(cur.trim())
      cur = ""
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function buildSelect(table: string, alias: string, cols: string, depth = 0): string {
  return splitTopLevel(cols)
    .map((col) => {
      if (col === "*") return `${alias}.*`
      const embed = col.match(/^([a-z_]+)\s*\(([\s\S]*)\)$/)
      if (!embed) return `${alias}.${ident(col)}`
      const [, name, inner] = embed
      const rel = RELATIONS[table]?.[name]
      if (!rel) throw new Error(`No relation ${table} -> ${name}`)
      const a = `e${depth + 1}`
      const body = buildSelect(name, a, inner, depth + 1)
      const from = `from ${ident(name)} ${a} where ${a}.${ident(rel.foreign)} = ${alias}.${ident(rel.local)}`
      return rel.one
        ? `(select to_jsonb(x) from (select ${body} ${from} limit 1) x) as ${ident(name)}`
        : `(select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (select ${body} ${from}) x) as ${ident(name)}`
    })
    .join(", ")
}

class QueryBuilder implements PromiseLike<DbResult> {
  private op: "select" | "insert" | "update" | "delete" = "select"
  private cols = "*"
  private rows: Row[] = []
  private conflict: string[] | null = null
  private where: { sql: (p: string) => string; val: unknown }[] = []
  private sort = ""
  private max: number | null = null
  private mode: "many" | "single" | "maybe" = "many"

  constructor(private table: string) {}

  select(cols = "*") { this.cols = cols; return this }
  insert(v: Row | Row[]) { this.op = "insert"; this.rows = Array.isArray(v) ? v : [v]; return this }
  upsert(v: Row | Row[], o: { onConflict: string }) {
    this.insert(v)
    this.conflict = o.onConflict.split(",").map((s) => s.trim())
    return this
  }
  update(v: Row) { this.op = "update"; this.rows = [v]; return this }
  delete() { this.op = "delete"; return this }

  private filter(col: string, op: string, val: unknown) {
    const c = `t.${ident(col)}`
    this.where.push({ sql: (p) => `${c} ${op} ${p}`, val })
    return this
  }
  eq(c: string, v: unknown) { return this.filter(c, "=", v) }
  neq(c: string, v: unknown) { return this.filter(c, "<>", v) }
  lt(c: string, v: unknown) { return this.filter(c, "<", v) }
  lte(c: string, v: unknown) { return this.filter(c, "<=", v) }
  gt(c: string, v: unknown) { return this.filter(c, ">", v) }
  gte(c: string, v: unknown) { return this.filter(c, ">=", v) }
  in(c: string, v: unknown[]) {
    const col = `t.${ident(c)}`
    this.where.push({ sql: (p) => `${col} = any(${p})`, val: v })
    return this
  }
  order(c: string, o?: { ascending?: boolean }) {
    this.sort = ` order by t.${ident(c)} ${o?.ascending === false ? "desc nulls last" : "asc"}`
    return this
  }
  limit(n: number) { this.max = Math.max(0, Math.floor(n)); return this }
  single() { this.mode = "single"; return this }
  maybeSingle() { this.mode = "maybe"; return this }

  private build(): { text: string; params: unknown[] } {
    const params: unknown[] = []
    const bind = (v: unknown) => `$${params.push(v)}`
    const t = ident(this.table)
    const returning = () => buildSelect(this.table, "t", this.cols)
    const filters = () => (this.where.length ? ` where ${this.where.map((w) => w.sql(bind(w.val))).join(" and ")}` : "")

    if (this.op === "insert") {
      const keys = [...new Set(this.rows.flatMap((r) => Object.keys(r)))]
      const values = this.rows
        .map((r) => `(${keys.map((k) => (r[k] === undefined ? "default" : bind(r[k]))).join(", ")})`)
        .join(", ")
      const onConflict = this.conflict
        ? ` on conflict (${this.conflict.map(ident).join(", ")}) do update set ${keys
            .filter((k) => !this.conflict!.includes(k) && k !== "id")
            .map((k) => `${ident(k)} = excluded.${ident(k)}`)
            .join(", ")}`
        : ""
      return { text: `insert into ${t} as t (${keys.map(ident).join(", ")}) values ${values}${onConflict} returning ${returning()}`, params }
    }
    if (this.op === "update") {
      const set = Object.entries(this.rows[0]).filter(([, v]) => v !== undefined)
      const sets = set.map(([k, v]) => `${ident(k)} = ${bind(v)}`).join(", ")
      if (!this.where.length) throw new Error("Refusing to update without a filter")
      return { text: `update ${t} t set ${sets}${filters()} returning ${returning()}`, params }
    }
    if (this.op === "delete") {
      if (!this.where.length) throw new Error("Refusing to delete without a filter")
      return { text: `delete from ${t} t${filters()}`, params }
    }
    const cap = this.max !== null ? ` limit ${this.max}` : ""
    return { text: `select ${returning()} from ${t} t${filters()}${this.sort}${cap}`, params }
  }

  private async run(): Promise<DbResult> {
    try {
      const { text, params } = this.build()
      const rows = await query(text, params)
      if (this.mode === "many") return { data: this.op === "delete" ? null : rows, error: null }
      if (rows.length === 0 && this.mode === "single") return { data: null, error: { message: "Row not found", code: "NOT_FOUND" } }
      return { data: rows[0] ?? null, error: null }
    } catch (err: any) {
      console.error(`[db] ${this.op} ${this.table}:`, err.message)
      return { data: null, error: { message: err.message, code: err.code } }
    }
  }

  then<A = DbResult, B = never>(
    ok?: ((v: DbResult) => A | PromiseLike<A>) | null,
    fail?: ((e: any) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    return this.run().then(ok, fail)
  }
}

export const db = { from: (table: string) => new QueryBuilder(table) }
