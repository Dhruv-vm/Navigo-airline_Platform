import crypto from "crypto"
import { getJwtSecret } from "@/lib/secret"

// A boarding token is short on purpose: the QR stays coarse enough for any gate camera to read.
//   NVG2.<check-in id>.<nonce>.<signature>
// Everything else about the traveller is looked up live, so a pass can never show stale details.
const sign = (body: string) => crypto.createHmac("sha256", getJwtSecret()).update(`navigo-pass:${body}`).digest("base64url").slice(0, 27)

export function createPassToken(checkInId: string): string {
  const body = `NVG2.${checkInId}.${crypto.randomBytes(9).toString("base64url")}`
  return `${body}.${sign(body)}`
}

/** Accepts the raw token or the link a phone camera opens. */
export function readPassToken(input: string): string {
  const raw = input.trim()
  const m = raw.match(/[?&]token=([^&#\s]+)/)
  return m ? decodeURIComponent(m[1]) : raw
}

export function verifyPassToken(token: string): { checkInId: string } | null {
  const parts = token.split(".")
  if (parts.length !== 4 || parts[0] !== "NVG2") return null
  const expected = Buffer.from(sign(parts.slice(0, 3).join(".")))
  const given = Buffer.from(parts[3])
  return given.length === expected.length && crypto.timingSafeEqual(given, expected) ? { checkInId: parts[1] } : null
}
