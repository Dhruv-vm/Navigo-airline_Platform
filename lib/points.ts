// NavPoints, kept on the server. The balance lives on the user's row; the browser only displays it.
import type { PoolClient } from "pg"
import { query } from "@/lib/db"
import { schemaReady } from "@/lib/migrate"

export const POINTS_PER_RUPEE = 2
export const WELCOME_POINTS = 650
/** A booking can't be paid entirely with points: at least this much is charged. */
export const MIN_CASH = 50

/** Waits for the startup schema step (lib/migrate.ts), which adds the points columns. */
export const ensurePoints = () => schemaReady()

export async function getPoints(userId: string): Promise<number> {
  await ensurePoints()
  const [row] = await query<{ nav_points: number }>("select nav_points from users where id = $1", [userId])
  return Number(row?.nav_points ?? 0)
}

/** Points earned for a paid amount: 4% of it, between 120 and 600. */
export const earnedFor = (paid: number) => Math.max(120, Math.min(600, Math.round(Math.max(0, paid) * 0.04)))

/** Most points this bill can take, so at least MIN_CASH is still paid. */
export const maxRedeemable = (owed: number) => Math.max(0, Math.floor((owed - MIN_CASH) * POINTS_PER_RUPEE))

/**
 * Inside the confirm transaction: locks the user's balance, spends at most what they have
 * and what the bill allows, then credits the points this payment earns.
 */
export async function settlePoints(c: PoolClient, userId: string, requested: number, owed: number, paid: number) {
  const row = (await c.query<{ nav_points: number }>("select nav_points from users where id = $1 for update", [userId])).rows[0]
  const balance = Number(row?.nav_points ?? 0)
  const redeemed = Math.min(Math.max(0, Math.floor(requested)), balance, maxRedeemable(owed))
  const earned = earnedFor(paid)
  const after = balance - redeemed + earned
  await c.query("update users set nav_points = $2 where id = $1", [userId, after])
  return { redeemed, earned, balance: after }
}

/** On cancellation: gives back the points spent and takes back the points earned (never below zero). */
export async function reversePoints(c: PoolClient, userId: string, redeemed: number, earned: number) {
  const row = (await c.query<{ nav_points: number }>("select nav_points from users where id = $1 for update", [userId])).rows[0]
  const after = Math.max(0, Number(row?.nav_points ?? 0) + redeemed - earned)
  await c.query("update users set nav_points = $2 where id = $1", [userId, after])
  return after
}
