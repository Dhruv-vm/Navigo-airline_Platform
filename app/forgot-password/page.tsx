"use client"

import { useState } from "react"
import Link from "next/link"
import AuthShell from "@/components/auth-shell"
import { Notice, Spinner } from "@/components/ui/kit"

export default function ForgotPassword() {
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: "alert" | "clear"; text: string } | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      const res = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) })
      const d = await res.json()
      setMsg(res.ok ? { tone: "clear", text: d.message } : { tone: "alert", text: d.error })
    } catch { setMsg({ tone: "alert", text: "The request couldn't be sent. Please try again." }) } finally { setBusy(false) }
  }
  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email. The reset link works for 15 minutes." footer={<Link href="/login" className="font-bold text-accent hover:underline">Back to log in</Link>}>
      <form onSubmit={submit} className="space-y-5">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <button disabled={busy} className="btn btn-primary w-full">{busy && <Spinner />} Send reset link</button>
      </form>
    </AuthShell>
  )
}
