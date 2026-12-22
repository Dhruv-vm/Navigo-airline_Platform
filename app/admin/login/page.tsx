"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import AuthShell from "@/components/auth-shell"
import PasswordInput from "@/components/password-input"
import { Notice, Spinner } from "@/components/ui/kit"
import { saveAdminSession } from "@/lib/admin-client"
import { ADMIN_ROLES_META, type AdminRole } from "@/lib/admin-roles"

export default function AdminLogin() {
  const router = useRouter()
  const [f, setF] = useState({ email: "", password: "" })
  const [demo, setDemo] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { fetch("/api/auth/admin-demo").then((r) => r.json()).then((d) => setDemo(!!d.enabled)).catch(() => {}) }, [])

  const enter = async (url: string, body: unknown, key: string) => {
    setBusy(key); setError(null)
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      if (!d.admin) throw new Error("This is a passenger account. Use a staff email.")
      saveAdminSession(d.admin)
      router.push("/admin")
    } catch (e) { setError((e as Error).message); setBusy(null) }
  }
  return (
    <AuthShell title="Staff sign-in" subtitle="Flights, bookings, check-in and gates.">
      <form onSubmit={(e) => { e.preventDefault(); void enter("/api/auth/login", f, "form") }} className="space-y-5">
        {error && <Notice>{error}</Notice>}
        <div><label className="label" htmlFor="email">Staff email</label><input id="email" type="email" required autoComplete="username" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label" htmlFor="password">Password</label><PasswordInput id="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <button disabled={!!busy} className="btn btn-primary w-full">{busy === "form" && <Spinner />} Sign in</button>
      </form>
      {demo && (
        <div className="mt-10 border-t border-line pt-7">
          <h2 className="font-bold text-white">Try a demo role</h2><p className="mt-1 text-sm text-muted">Each role sees only what it needs.</p>
          <div className="mt-4 space-y-2">{(Object.keys(ADMIN_ROLES_META) as AdminRole[]).map((r) => <button key={r} disabled={!!busy} onClick={() => enter("/api/auth/admin-demo", { role: r }, r)} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-control border border-line bg-surface px-4 text-left transition-colors hover:border-line-strong"><span><span className="block text-[15px] font-bold text-ink">{ADMIN_ROLES_META[r].label}</span><span className="text-[13px] text-muted">{ADMIN_ROLES_META[r].description}</span></span>{busy === r && <Spinner />}</button>)}</div>
        </div>
      )}
    </AuthShell>
  )
}
