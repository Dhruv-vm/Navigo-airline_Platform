// Minimal typing for the Workers runtime module that lib/db.ts loads only when running on Cloudflare.
// (The full generated Worker types live in .cloudflare/types and stay out of the app's type check,
// because they replace the browser's fetch/Response types.)
declare module "cloudflare:workers" {
  export const env: Record<string, unknown>
}
