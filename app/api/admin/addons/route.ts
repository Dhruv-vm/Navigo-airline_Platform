import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"

// What travellers actually bought, grouped by the add-on they chose at checkout.
export const GET = adminRoute("addons", async () =>
  NextResponse.json({
    sales: await query(
      `select a.addon_id id, min(a.title) title, count(*)::int units, sum(a.price) revenue from booking_addons a
       join bookings b on b.id = a.booking_id where b.status = 'confirmed' group by 1 order by revenue desc`),
  })
)
