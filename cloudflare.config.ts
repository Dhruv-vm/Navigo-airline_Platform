import { bindings, defineConfig, defineWorker } from "cf/config";

// The Hyperdrive config that fronts Neon. The deploy script ("Deploy Navigo.command") creates it once
// and passes its ID here. Without it the Worker connects straight to DATABASE_URL (slower, still works).
const hyperdriveId = process.env.NAVIGO_HYPERDRIVE_ID;
// Local preview only (vite preview / dev:vinext): a Postgres that stands in for Hyperdrive.
const hyperdriveDevUrl = process.env.NAVIGO_HYPERDRIVE_DEV_URL;

// Secrets the Worker reads from process.env. Values are uploaded by the deploy script from your Mac and never
// live in this file. The always-needed ones are fixed; optional ones (email, live payments) are added by the
// deploy script only when you have set them, via NAVIGO_EXTRA_SECRETS.
const required = ["JWT_SECRET", "BIOMETRIC_KEY", "ADMIN_PASSWORD"];
const extra = (process.env.NAVIGO_EXTRA_SECRETS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const secrets = Object.fromEntries([...new Set([...required, ...extra])].map((name) => [name, bindings.secret()]));

export default defineConfig({
  worker: defineWorker({
    name: "navigo",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-22",
    // pg, crypto (JWT, AES-GCM for face data) and Buffer need Node.js APIs; secrets appear on process.env.
    compatibilityFlags: ["nodejs_compat"],
    // Run close to Neon rather than close to each visitor: pages make several DB round trips.
    placement: { mode: "smart" },
    observability: { enabled: true, headSamplingRate: 1 },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*", "!/brand/*", "!/models/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      ...secrets,
      ...(hyperdriveId ? { HYPERDRIVE: bindings.hyperdrive({ id: hyperdriveId, ...(hyperdriveDevUrl ? { dev: { connectionString: hyperdriveDevUrl } } : {}) }) } : {}),
    },
  }),
});
