"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import AuthShell from "@/components/auth-shell"
import PasswordInput from "@/components/password-input"
import { Notice, Spinner } from "@/components/ui/kit"
import { login } from "@/lib/session"

function Signup() {
  const router = useRouter()
  const raw = useSearchParams().get("next") ?? "/"
  const next = /^\/(?![/\\])/.test(raw) ? raw : "/"
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null)
    const send = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    try {
      const res = await send("/api/auth/signup", f)
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      const auth = await send("/api/auth/login", { email: f.email, password: f.password })
      const a = await auth.json()
      if (!auth.ok || !a.user) { router.push("/login?created=1"); return }
      await login()
      router.push(next)
    } catch (err) { setError((err as Error).message || "Your account couldn't be created. Please try again."); setBusy(false) }
  }
  return (
    <AuthShell title="Create your account" subtitle="Keep your trips, travellers and passes in one place." footer={<>Already have an account? <Link href={`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-accent hover:underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice>{error}</Notice>}
        <div><label className="label" htmlFor="name">Full name</label><input id="name" required autoComplete="name" className="input" value={f.name} onChange={set("name")} /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" required autoComplete="email" className="input" value={f.email} onChange={set("email")} /></div>
        <div><label className="label" htmlFor="phone">Mobile number</label><input id="phone" type="tel" required pattern="[0-9+\s]{10,15}" title="Enter a mobile number with at least 10 digits" autoComplete="tel" className="input" value={f.phone} onChange={set("phone")} /></div>
        <div><label className="label" htmlFor="password">Password</label><PasswordInput id="password" required minLength={8} autoComplete="new-password" aria-describedby="pw-hint" value={f.password} onChange={set("password")} /><p id="pw-hint" className="mt-1.5 text-[13px] text-muted">At least 8 characters</p></div>
        <button disabled={busy} className="btn btn-primary w-full">{busy && <Spinner />} Create account</button>
      </form>
    </AuthShell>
  )
}
export default function SignupPage() { return <Suspense><Signup /></Suspense> }
