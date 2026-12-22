"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { KeyRound, ScanFace, Sparkles, Trash2, UserRound, Users } from "lucide-react"
import Shell from "@/components/shell"
import HoldButton from "@/components/ui/hold-button"
import { Empty } from "@/components/ui/kit"
import { logout, useSession } from "@/lib/session"
import { inr } from "@/lib/flight-utils"
import { pointsToDiscount, useNavPoints } from "@/lib/navpoints"

type Me = { id: string; name: string; email: string; phone: string | null; created_at: string; trips: number }
type Saved = { id: string; title: string | null; first_name: string; last_name: string; date_of_birth: string | null }

const send = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || "That didn't save. Please try again.")
  return d
}

function Section({ icon, title, note, children, tone }: { icon: ReactNode; title: string; note?: string; children: ReactNode; tone?: "danger" }) {
  return (
    <section className={`panel p-6 sm:p-7 ${tone === "danger" ? "!border-alert/30" : ""}`}>
      <div className="flex items-start gap-3.5">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tone === "danger" ? "bg-alert/10 text-alert" : "bg-accent/15 text-accent"}`}>{icon}</span>
        <div className="min-w-0"><h2 className="text-lg font-bold text-white">{title}</h2>{note && <p className="text-[14px] text-muted">{note}</p>}</div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

function Status({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null
  return <p role={msg.ok ? "status" : "alert"} className={`text-sm font-semibold ${msg.ok ? "text-clear" : "text-alert"}`}>{msg.text}</p>
}

export default function AccountPage() {
  const router = useRouter()
  const { status } = useSession()
  const points = useNavPoints()
  const [me, setMe] = useState<Me | null>(null)
  const [saved, setSaved] = useState<Saved[] | null>(null)
  const [hasFace, setHasFace] = useState<boolean | null>(null)
  const [profile, setProfile] = useState({ name: "", phone: "" })
  const [pw, setPw] = useState({ current: "", next: "" })
  const [delPw, setDelPw] = useState("")
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string } | null>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const say = (k: string, ok: boolean, text: string) => setMsg((m) => ({ ...m, [k]: { ok, text } }))

  useEffect(() => {
    if (status !== "user") return
    send("/api/account", "GET").then((d) => { setMe(d.user); setProfile({ name: d.user.name, phone: d.user.phone ?? "" }) }).catch(() => {})
    send("/api/saved-passengers", "GET").then((d) => setSaved(d.passengers ?? [])).catch(() => setSaved([]))
    fetch("/api/biometrics/profile").then((r) => r.json()).then((d) => setHasFace(Boolean(d.hasProfile))).catch(() => setHasFace(false))
  }, [status])

  const run = async (k: string, fn: () => Promise<string>) => {
    setBusy(k); setMsg((m) => ({ ...m, [k]: null }))
    try { say(k, true, await fn()) } catch (e) { say(k, false, (e as Error).message) } finally { setBusy(null) }
  }
  const saveProfile = (e: FormEvent) => { e.preventDefault(); void run("profile", async () => (await send("/api/account", "PATCH", profile)).message) }
  const changePw = (e: FormEvent) => { e.preventDefault(); void run("password", async () => { const d = await send("/api/account", "PATCH", { currentPassword: pw.current, newPassword: pw.next }); setPw({ current: "", next: "" }); return d.message }) }
  const removeSaved = (id: string) => void run("saved", async () => { await send(`/api/saved-passengers?id=${encodeURIComponent(id)}`, "DELETE"); setSaved((l) => (l ?? []).filter((x) => x.id !== id)); return "Traveller removed." })
  const removeFace = () => void run("face", async () => { await send("/api/biometrics/profile", "DELETE"); setHasFace(false); return "Your face data is deleted." })
  const deleteAccount = () => void run("delete", async () => { await send("/api/account", "DELETE", { password: delPw }); await logout(); router.push("/?deleted=1"); return "Account deleted." })

  if (status === "loading") return <Shell width="max-w-3xl"><div className="panel h-64 animate-pulse" /></Shell>
  if (status === "guest") return <Shell width="max-w-3xl"><Empty title="Log in to see your account" action={<Link href="/login?next=/account" className="pill-cta flex min-h-11 items-center rounded-full px-5 text-[14px]">Log in</Link>}>Your profile, saved travellers and points live here.</Empty></Shell>

  return (
    <Shell width="max-w-3xl">
      <header className="mb-8">
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Your account</h1>
        <p className="mt-2 text-muted">{me ? <>{me.email}, member since {new Date(me.created_at).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</> : "Loading…"}</p>
      </header>

      <div className="space-y-5">
        <Section icon={<UserRound className="h-5 w-5" />} title="Profile" note="Used to fill your details when you book.">
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="name">Full name</label><input id="name" className="input" value={profile.name} autoComplete="name" onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="phone">Mobile number</label><input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="email">Email</label><input id="email" className="input" value={me?.email ?? ""} disabled /></div>
            <div className="flex items-center gap-4 sm:col-span-2"><button className="pill-cta flex min-h-11 items-center rounded-full px-5 text-[14px]" disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save profile"}</button><Status msg={msg.profile ?? null} /></div>
          </form>
        </Section>

        <Section icon={<Sparkles className="h-5 w-5" />} title="NavPoints" note="Earned on every booking, spent at payment.">
          <p className="text-[15px] text-ink"><span className="num font-brand text-3xl font-bold text-accent">{points.toLocaleString("en-IN")}</span> points, worth <b>{inr(pointsToDiscount(points))}</b> off your next booking.</p>
        </Section>

        <Section icon={<Users className="h-5 w-5" />} title="Saved travellers" note="People you book for. They appear as quick-fill on the Travellers step.">
          {saved === null ? <p className="text-sm text-muted">Loading…</p> : saved.length === 0 ? <p className="text-sm text-muted">No saved travellers yet. Tick &ldquo;Save new travellers&rdquo; when you book.</p> : (
            <ul className="divide-y divide-line">
              {saved.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-3">
                  <span><span className="block font-semibold text-ink">{[x.title, x.first_name, x.last_name].filter(Boolean).join(" ")}</span>{x.date_of_birth && <span className="text-[13px] text-muted">Born {new Date(x.date_of_birth).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}</span>
                  <button type="button" onClick={() => removeSaved(x.id)} aria-label={`Remove ${x.first_name}`} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-alert/10 hover:text-alert"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2"><Status msg={msg.saved ?? null} /></div>
        </Section>

        <Section icon={<ScanFace className="h-5 w-5" />} title="Face check-in" note="Only an encrypted face pattern is kept, never a photo.">
          {hasFace ? (
            <div className="flex flex-wrap items-center gap-4"><p className="text-[15px] text-ink">Your face is saved for quick check-in.</p><button type="button" onClick={removeFace} className="btn btn-quiet" disabled={busy === "face"}>Delete my face data</button><Status msg={msg.face ?? null} /></div>
          ) : <p className="text-[15px] text-ink">No face saved. <Link href="/check-in" className="font-bold text-sky-signal hover:underline">Set it up at check-in</Link>. <Status msg={msg.face ?? null} /></p>}
        </Section>

        <Section icon={<KeyRound className="h-5 w-5" />} title="Password">
          <form onSubmit={changePw} className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="cur">Current password</label><input id="cur" className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div><label className="label" htmlFor="new">New password</label><input id="new" className="input" type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
            <div className="flex items-center gap-4 sm:col-span-2"><button className="btn btn-quiet" disabled={!pw.current || pw.next.length < 8 || busy === "password"}>{busy === "password" ? "Changing…" : "Change password"}</button><Status msg={msg.password ?? null} /></div>
          </form>
        </Section>

        <Section icon={<Trash2 className="h-5 w-5" />} title="Delete account" note="Removes your profile, saved travellers, face data and points. Past bookings stay for tax records, without your name or contact details." tone="danger">
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            <div><label className="label" htmlFor="delpw">Your password</label><input id="delpw" className="input" type="password" autoComplete="current-password" value={delPw} onChange={(e) => setDelPw(e.target.value)} /></div>
            <HoldButton className="sm:mt-[30px]" disabled={!delPw || busy === "delete"} onConfirm={deleteAccount}>{busy === "delete" ? "Deleting…" : "Hold to delete my account"}</HoldButton>
          </div>
          <div className="mt-3"><Status msg={msg.delete ?? null} /></div>
        </Section>
      </div>
    </Shell>
  )
}
