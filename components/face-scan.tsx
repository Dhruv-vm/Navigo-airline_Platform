"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Check, MoveLeft, MoveRight, RotateCcw } from "lucide-react"
import { Notice, Spinner } from "@/components/ui/kit"
import { loadFaceModels, openCamera, scanFace, type ScanUpdate } from "@/lib/face/scanner"

/** Live face scan. Calls onComplete once with a 128-number descriptor. */
export default function FaceScan({ onComplete, autoStart = false }: { onComplete: (descriptor: number[]) => void; autoStart?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const done = useRef(onComplete)
  const [run, setRun] = useState(autoStart ? 1 : 0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [u, setU] = useState<ScanUpdate>({ step: "searching", message: "Put your face inside the oval", progress: 0 })
  useEffect(() => { done.current = onComplete })

  useEffect(() => {
    if (!run) return
    const ctrl = new AbortController()
    let stream: MediaStream | null = null
    ;(async () => {
      try {
        const models = loadFaceModels()
        models.catch(() => {})
        stream = await openCamera("user")
        if (ctrl.signal.aborted || !video.current) return stream.getTracks().forEach((t) => t.stop())
        video.current.srcObject = stream
        await video.current.play().catch(() => {})
        await models
        if (ctrl.signal.aborted) return
        setReady(true)
        const descriptor = await scanFace(video.current, setU, ctrl.signal)
        if (descriptor) {
          stream.getTracks().forEach((t) => t.stop())
          done.current(descriptor)
        }
      } catch (e) {
        if (!ctrl.signal.aborted) setError((e as Error).message || "The face scan couldn't start. Check your connection and try again.")
      }
    })()
    return () => { ctrl.abort(); stream?.getTracks().forEach((t) => t.stop()) }
  }, [run])

  const restart = () => { setError(null); setReady(false); setU({ step: "searching", message: "Put your face inside the oval", progress: 0 }); setRun((n) => n + 1) }
  const left = u.message.endsWith("left"), right = u.message.endsWith("right")
  const color = u.step === "done" ? "#34d399" : u.step === "searching" ? "#94a3b8" : "#38bdf8"

  if (error) {
    return (
      <div className="space-y-4"><Notice>{error}</Notice><button onClick={restart} className="btn btn-primary w-full"><RotateCcw /> Try again</button></div>
    )
  }
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="relative mx-auto aspect-[3/4] max-h-[52dvh] overflow-hidden rounded-3xl bg-black">
        {run > 0 && <video ref={video} playsInline muted className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`} />}
        <svg viewBox="0 0 300 400" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <defs><mask id="oval"><rect width="300" height="400" fill="#fff" /><ellipse cx="150" cy="196" rx="100" ry="134" fill="#000" /></mask></defs>
          <rect width="300" height="400" fill="#020617" fillOpacity="0.72" mask="url(#oval)" />
          <ellipse cx="150" cy="196" rx="104" ry="138" fill="none" stroke="rgb(148 163 184 / 0.35)" strokeWidth="3" />
          <ellipse cx="150" cy="196" rx="104" ry="138" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.round(u.progress * 100)} 100`} transform="rotate(-90 150 196) translate(0 0)" style={{ transition: "stroke-dasharray 220ms ease-out, stroke 200ms" , transformBox: "view-box" }} />
        </svg>
        {run > 0 && !ready && <div className="absolute inset-0 grid place-items-center"><div className="flex flex-col items-center gap-3 text-sm font-semibold text-slate-300"><Spinner className="h-7 w-7 text-sky-signal" />Starting the camera</div></div>}
        {run === 0 && (
          <div className="absolute inset-0 grid place-items-center"><button onClick={() => setRun(1)} className="btn btn-primary"><Camera /> Start face scan</button></div>
        )}
        {left && <MoveLeft aria-hidden className="absolute left-4 top-1/2 h-9 w-9 -translate-y-1/2 animate-pulse text-accent" />}
        {right && <MoveRight aria-hidden className="absolute right-4 top-1/2 h-9 w-9 -translate-y-1/2 animate-pulse text-accent" />}
        {u.step === "done" && <span className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-clear text-on-fill"><Check className="h-9 w-9" strokeWidth={3} /></span>}
      </div>
      <p aria-live="polite" className="mt-4 min-h-7 text-center text-lg font-bold text-white">{run === 0 ? "Find good light and take off sunglasses" : ready ? u.message : ""}</p>
    </div>
  )
}
