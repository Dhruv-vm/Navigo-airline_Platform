"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import AuthShell from "@/components/auth-shell"
import PasswordInput from "@/components/password-input"
import { Notice, Spinner } from "@/components/ui/kit"
import { login } from "@/lib/session"
import { saveAdminSession } from "@/lib/admin-client"

function Login() {
  const router = useRouter()
  const params = useSearchParams()
  const raw = params.get("next") ?? "/"
  const next = /^\/(?![/\\])/.test(raw) ? raw : "/" // only ever return to a page on this site
  const [form, setForm] = useState({ email: "", password: "" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      if (d.isAdmin) { saveAdminSession(d.admin); router.push("/admin"); return }
      await login()
      router.push(next)
    } catch (err) { setError((err as Error).message || "You couldn't be logged in. Please try again."); setBusy(false) }
  }
  return (
    <AuthShell title={params.get("reason") === "book" ? "Log in to book" : "Welcome back"} subtitle={params.get("reason") === "book" ? "Your flight is saved. Log in or create an account, and we'll take you straight to traveller details." : "Log in to see your trips, seats and boarding passes."} footer={<>New to Navigo? <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-accent hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        {params.get("created") && !error && <Notice tone="clear">Your account is ready. Log in to continue.</Notice>}
        {params.get("reset") && !error && <Notice tone="clear">Your password was changed. Log in with the new one.</Notice>}
        {error && <Notice>{error}</Notice>}
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" required autoComplete="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div>
          <div className="flex justify-between"><label className="label" htmlFor="password">Password</label><Link href="/forgot-password" className="text-[13px] font-semibold text-sky-signal hover:underline">Forgot password?</Link></div>
          <PasswordInput id="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button disabled={busy} className="btn btn-primary w-full">{busy && <Spinner />} Log in</button>
      </form>
    </AuthShell>
  )
}
export default function LoginPage() { return <Suspense><Login /></Suspense> }
