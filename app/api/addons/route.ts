import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute, AdminError, audit } from "@/lib/admin-auth"

const list = () => query("select id, name, category, price, active, description from addons order by sort_order, name")

export async function GET() {
  try {
    return NextResponse.json({ addons: await list() })
  } catch (err) {
    console.error("Add-ons failed:", err)
    return NextResponse.json({ error: "Add-ons are unavailable right now" }, { status: 500 })
  }
}

// PATCH { id, price?, active? }
export const PATCH = adminRoute("addons", async (req, admin) => {
  const { id, price, active } = await req.json()
  if (price !== undefined && !(Number(price) >= 0 && Number(price) <= 100000)) throw new AdminError("Enter a price between ₹0 and ₹1,00,000.")
  const [row] = await query(
    "update addons set price = coalesce($2, price), active = coalesce($3, active), updated_at = now() where id = $1 returning name",
    [id, price === undefined ? null : Number(price), typeof active === "boolean" ? active : null]
  )
  if (!row) throw new AdminError("Add-on not found", 404)
  await audit(admin, price !== undefined ? "ADDON_PRICE" : active ? "ADDON_ENABLED" : "ADDON_DISABLED", row.name, { price, active })
  return NextResponse.json({ addons: await list() })
})
