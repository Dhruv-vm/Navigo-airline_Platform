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

const globalForDb = globalThis as unknown as { navigoPool?: Pool }

function getPool(): Pool {
  if (!globalForDb.navigoPool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Add your Neon connection string to .env.local (see .env.example).")
    }
    globalForDb.navigoPool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX) || 20, // enough for bursts; Neon's pooler sits in front
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000, // Neon may need a moment to wake from idle
    })
    globalForDb.navigoPool.on("error", (err) => console.error("[db] idle client error:", err.message))
  }
  return globalForDb.navigoPool
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>
export type DbResult = { data: any; error: { message: string; code?: string } | null }

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await getPool().query(text, params as any[])
  return res.rows as T[]
}

export async function queryOne<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(text, params))[0] ?? null
}

export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const out = await fn(client)
    await client.query("COMMIT")
    return out
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {})
    throw err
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
