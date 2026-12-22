// Deploys Navigo to Cloudflare Workers. Run through "Deploy Navigo.command", or: node scripts/cloudflare-deploy.mjs
//
// What it does, in order:
//   1. Reads your Neon address from .env.local (it is never printed).
//   2. Keeps production secrets in .env.cloudflare (created once, git-ignored). Same values every deploy,
//      so sessions and encrypted face data keep working across releases.
//   3. Creates the Hyperdrive config "navigo-neon" once (Cloudflare's connection pool in front of Neon).
//   4. Builds the Worker and uploads it with the secrets.
//   5. Checks the live site answers.
import { execFileSync, spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
process.chdir(root)

const SITE = process.env.NAVIGO_SITE_URL || "https://navigo.vmdportfolio.workers.dev"
const HYPERDRIVE_NAME = "navigo-neon"
const SECRETS_FILE = ".env.cloudflare"
const OPTIONAL = ["RESEND_API_KEY", "MAIL_FROM", "RAZORPAY_KEY_SECRET", "PAYMENT_GATEWAY_MODE"]

const step = (n, text) => console.log(`\n${n}/5 ${text}`)
const fail = (msg) => { console.error(`\n✖ ${msg}`); process.exit(1) }

function readEnv(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2")
  }
  return out
}

/** Runs the Cloudflare CLI and returns its parsed JSON (the API result). Output is never echoed: it can hold IDs only, but stay quiet anyway. */
function cf(args) {
  const res = spawnSync("npx", ["cf", ...args], { encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] })
  if (res.status !== 0) fail(`Cloudflare CLI failed: cf ${args[0]} ${args[1] ?? ""}\n${(res.stderr || "").split("\n").filter((l) => !/password/i.test(l)).slice(-8).join("\n")}`)
  const text = res.stdout.trim()
  try {
    const parsed = JSON.parse(text.slice(text.search(/[[{]/)))
    return parsed?.result ?? parsed
  } catch {
    return text
  }
}

// 1. Neon address -----------------------------------------------------------------------------------
step(1, "Reading your database address from .env.local…")
const local = readEnv(".env.local")
if (!local.DATABASE_URL) fail("DATABASE_URL is missing from .env.local. Run Navigo.command once first; it sets this up.")
const db = new URL(local.DATABASE_URL)
console.log("  found (not shown)")

// 2. Production secrets -----------------------------------------------------------------------------
step(2, "Preparing production secrets…")
const prev = readEnv(SECRETS_FILE)
const random = (bytes) => crypto.randomBytes(bytes).toString("base64url")
const secrets = {
  // Own signing key for production sessions (separate from local development).
  JWT_SECRET: prev.JWT_SECRET || random(48),
  // Face data in Neon is shared with local development, so keep the key that encrypted it.
  BIOMETRIC_KEY: prev.BIOMETRIC_KEY || local.BIOMETRIC_KEY || local.JWT_SECRET || random(48),
  // Staff console password. Demo role buttons are off in production.
  ADMIN_PASSWORD: prev.ADMIN_PASSWORD || local.ADMIN_PASSWORD || random(15),
}
for (const k of OPTIONAL) if (prev[k] || local[k]) secrets[k] = prev[k] || local[k]
const fileBody = [
  "# Navigo production secrets for Cloudflare. Created by scripts/cloudflare-deploy.mjs. Never commit this file.",
  "# Changing JWT_SECRET signs everyone out; changing BIOMETRIC_KEY makes stored face scans unreadable.",
  ...Object.entries(secrets).map(([k, v]) => `${k}=${JSON.stringify(v)}`),
  "",
].join("\n")
fs.writeFileSync(SECRETS_FILE, fileBody, { mode: 0o600 })
const extra = Object.keys(secrets).filter((k) => OPTIONAL.includes(k))
console.log(`  ${Object.keys(secrets).length} secrets ready in ${SECRETS_FILE}${extra.length ? ` (incl. ${extra.join(", ")})` : ""}`)
if (!secrets.RESEND_API_KEY) console.log("  note: no RESEND_API_KEY, so emails are not sent in production yet")

// 3. Hyperdrive ---------------------------------------------------------------------------------------
step(3, `Connecting Cloudflare to Neon (Hyperdrive "${HYPERDRIVE_NAME}")…`)
const list = cf(["hyperdrive", "list", "--per-page", "100"])
let hyperdrive = Array.isArray(list) ? list.find((h) => h.name === HYPERDRIVE_NAME) : null
if (!hyperdrive) {
  // Hyperdrive pools connections itself, so it talks to Neon's direct endpoint, not the "-pooler" one.
  const host = db.hostname.replace("-pooler.", ".")
  hyperdrive = cf([
    "hyperdrive", "create",
    "--name", HYPERDRIVE_NAME,
    "--origin-scheme", "postgresql",
    "--origin-host", host,
    "--origin-port", db.port || "5432",
    "--origin-database", decodeURIComponent(db.pathname.slice(1)) || "neondb",
    "--origin-user", decodeURIComponent(db.username),
    "--origin-password", decodeURIComponent(db.password),
  ])
  if (!hyperdrive?.id) fail("Hyperdrive was not created. Check the message above.")
  console.log("  created")
} else console.log("  already set up")

// 4. Build and deploy --------------------------------------------------------------------------------
step(4, "Building and uploading the Worker (about a minute)…")
const buildEnv = {
  ...process.env,
  NODE_ENV: "production",
  NAVIGO_HYPERDRIVE_ID: hyperdrive.id,
  NAVIGO_EXTRA_SECRETS: extra.join(","),
  NEXT_PUBLIC_SITE_URL: SITE,
}
delete buildEnv.NAVIGO_HYPERDRIVE_DEV_URL
execFileSync("npx", ["vite", "build"], { stdio: "inherit", env: buildEnv })
let message = "Navigo deploy"
try { message = execFileSync("git", ["log", "-1", "--format=%h %s"], { encoding: "utf8" }).trim().slice(0, 100) } catch {}
execFileSync("npx", ["cf", "deploy", "--prebuilt", "--secrets-file", SECRETS_FILE, "--message", message], { stdio: "inherit", env: buildEnv })

// 5. Smoke test --------------------------------------------------------------------------------------
step(5, `Checking ${SITE}…`)
let ok = true
for (const p of ["/", "/login", "/api/explore", "/robots.txt"]) {
  let status = 0
  for (let i = 0; i < 6 && status !== 200; i++) {
    try { status = (await fetch(SITE + p, { redirect: "manual" })).status } catch { status = 0 }
    if (status !== 200) await new Promise((r) => setTimeout(r, 3000))
  }
  console.log(`  ${status === 200 ? "✓" : "✖"} ${p} ${status}`)
  if (status !== 200) ok = false
}
console.log(ok ? `\n✔ Navigo is live at ${SITE}` : "\nSome checks failed. The Cloudflare dashboard > Workers > navigo > Logs shows why.")
console.log(`  Staff sign-in password: in ${SECRETS_FILE} (ADMIN_PASSWORD).`)
