import crypto from "crypto"

/** Signing secret for sessions and boarding passes. Required in production. */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET must be set in production")
  return "navigo-development-only-secret"
}

// Face descriptors are encrypted at rest with AES-256-GCM.
// Set BIOMETRIC_KEY to rotate this key independently of JWT_SECRET.
const key = () => crypto.scryptSync(process.env.BIOMETRIC_KEY || getJwtSecret(), "navigo-biometrics-v1", 32)
let cachedKey: Buffer | null = null
const getKey = () => (cachedKey ??= key())

export function encryptDescriptor(descriptor: number[]): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv)
  const body = Buffer.concat([cipher.update(Buffer.from(new Float32Array(descriptor).buffer)), cipher.final()])
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64")).join(".")
}

export function decryptDescriptor(payload: string): number[] {
  const [iv, tag, body] = payload.split(".").map((p) => Buffer.from(p, "base64"))
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv)
  decipher.setAuthTag(tag)
  const raw = Buffer.concat([decipher.update(body), decipher.final()])
  return Array.from(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)))
}

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex")
