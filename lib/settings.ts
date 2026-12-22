import { query } from "@/lib/db"

export type AppSettings = {
  pricingMin: number
  pricingMax: number
  faceMatchDistance: number
}
export const DEFAULT_SETTINGS: AppSettings = { pricingMin: 0.8, pricingMax: 2, faceMatchDistance: 0.5 }
export const SETTING_LIMITS: Record<keyof AppSettings, [number, number]> = {
  pricingMin: [0.5, 1],
  pricingMax: [1, 3],
  faceMatchDistance: [0.35, 0.6],
}

let cache: { at: number; value: AppSettings } | null = null

export async function getSettings(): Promise<AppSettings> {
  if (cache && Date.now() - cache.at < 10_000) return cache.value
  const rows = await query<{ key: string; value: number }>("select key, value from app_settings")
  const value = { ...DEFAULT_SETTINGS }
  for (const r of rows) if (r.key in value) value[r.key as keyof AppSettings] = Number(r.value)
  cache = { at: Date.now(), value }
  return value
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  for (const [key, value] of Object.entries(patch)) {
    await query(
      "insert into app_settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()",
      [key, JSON.stringify(value)]
    )
  }
  cache = null
  return getSettings()
}
