import { NextResponse } from "next/server"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"
import { DEFAULT_SETTINGS, getSettings, saveSettings, SETTING_LIMITS, type AppSettings } from "@/lib/settings"

export const GET = adminRoute(["settings", "pricing"], async () => NextResponse.json({ settings: await getSettings(), limits: SETTING_LIMITS, defaults: DEFAULT_SETTINGS }))

export const PUT = adminRoute(["settings", "pricing"], async (req, admin) => {
  const body = await req.json()
  const patch: Partial<AppSettings> = {}
  for (const key of Object.keys(SETTING_LIMITS) as (keyof AppSettings)[]) {
    if (body[key] === undefined) continue
    if (key === "faceMatchDistance" && admin.role !== "SUPER_ADMIN") throw new AdminError("Only a Super Admin can change face matching.", 403)
    const [min, max] = SETTING_LIMITS[key]
    const value = Number(body[key])
    if (!(value >= min && value <= max)) throw new AdminError(`${key} must be between ${min} and ${max}.`)
    patch[key] = value
  }
  const before = await getSettings()
  const settings = await saveSettings(patch)
  await audit(admin, "SETTINGS_CHANGED", Object.keys(patch).join(", "), { before, after: settings })
  return NextResponse.json({ settings })
})
