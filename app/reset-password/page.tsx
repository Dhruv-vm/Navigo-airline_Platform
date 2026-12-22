"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import AuthShell from "@/components/auth-shell"
import PasswordInput from "@/components/password-input"
import { Notice, Spinner } from "@/components/ui/kit"

function Reset() {
  const token = useSearchParams().get("token")
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(token ? null : "This reset link is incomplete. Request a new one.")
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null)
    try {
      const res = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error)
      router.push("/login?reset=1")
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }
  return (
    <AuthShell title="Choose a new password" subtitle="You'll use it the next time you log in." footer={<Link href="/forgot-password" className="font-bold text-accent hover:underline">Get a new reset link</Link>}>
      <form onSubmit={submit} className="space-y-5">
        {error && <Notice>{error}</Notice>}
        <div><label className="label" htmlFor="password">New password</label><PasswordInput id="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /><p className="mt-1.5 text-[13px] text-muted">At least 8 characters</p></div>
        <button disabled={busy || !token} className="btn btn-primary w-full">{busy && <Spinner />} Change password</button>
      </form>
    </AuthShell>
  )
}
export default function ResetPassword() { return <Suspense><Reset /></Suspense> }
