import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { adminRoute } from "@/lib/admin-auth"

export const GET = adminRoute("audit-logs", async (req) => {
  const p = new URL(req.url).searchParams
  const size = 40
  const page = Math.max(1, Number(p.get("page")) || 1)
  const q = (p.get("q") || "").trim().slice(0, 60)
  const args = [q ? `%${q.replace(/[%_\\]/g, "\\$&")}%` : null]
  const where = "$1::text is null or action ilike $1 or target ilike $1 or admin_name ilike $1"
  const [logs, [{ n }]] = await Promise.all([
    query(`select id, admin_name "adminName", role, action, target, details, created_at at from admin_audit_logs where ${where} order by created_at desc limit ${size} offset ${(page - 1) * size}`, args),
    query<{ n: number }>(`select count(*)::int n from admin_audit_logs where ${where}`, args),
  ])
  return NextResponse.json({ logs, total: n, page, pages: Math.max(1, Math.ceil(n / size)) })
})
