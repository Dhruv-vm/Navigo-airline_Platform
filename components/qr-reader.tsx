"use client"

import { useEffect, useRef, useState } from "react"
import jsQR from "jsqr"
import { Camera, ImageUp } from "lucide-react"
import { Notice, Spinner } from "@/components/ui/kit"
import { openCamera } from "@/lib/face/scanner"

/** Reads a QR code from the camera or from an uploaded screenshot. */
export default function QrReader({ onRead }: { onRead: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const cb = useRef(onRead)
  const [on, setOn] = useState(false)
  const [live, setLive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { cb.current = onRead })

  useEffect(() => {
    if (!on) return
    let stream: MediaStream | null = null
    let stop = false
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!
    const tick = () => {
      const v = video.current
      if (stop || !v) return
      if (v.readyState >= 2 && v.videoWidth) {
        canvas.width = v.videoWidth
        canvas.height = v.videoHeight
        ctx.drawImage(v, 0, 0)
        const hit = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })
        if (hit?.data) { stop = true; stream?.getTracks().forEach((t) => t.stop()); cb.current(hit.data); return }
      }
      setTimeout(tick, 120)
    }
    openCamera("environment")
      .then(async (s) => {
        stream = s
        if (stop || !video.current) return s.getTracks().forEach((t) => t.stop())
        video.current.srcObject = s
        await video.current.play().catch(() => {})
        setLive(true)
        tick()
      })
      .catch((e) => { setError(e.message); setOn(false) })
    return () => { stop = true; setLive(false); stream?.getTracks().forEach((t) => t.stop()) }
  }, [on])

  const fromFile = async (file?: File) => {
    if (!file) return
    setError(null)
    try {
      const bmp = await createImageBitmap(file)
      for (const scale of [1, 0.5, 2]) {
        const c = document.createElement("canvas")
        c.width = Math.min(2400, bmp.width * scale); c.height = (c.width / bmp.width) * bmp.height
        const ctx = c.getContext("2d")!
        ctx.drawImage(bmp, 0, 0, c.width, c.height)
        const hit = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
        if (hit?.data) return cb.current(hit.data)
      }
      setError("No QR code was found in that picture. Use the saved boarding pass image.")
    } catch {
      setError("That file couldn't be opened as a picture.")
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative mx-auto grid aspect-square w-full max-w-[360px] place-items-center overflow-hidden rounded-3xl bg-black">
        {on ? <video ref={video} playsInline muted className="h-full w-full object-cover" /> : <button onClick={() => { setError(null); setOn(true) }} className="btn btn-primary"><Camera /> Scan boarding pass</button>}
        {on && !live && <Spinner className="absolute h-8 w-8 text-sky-signal" />}
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-6" fill="none" stroke={on ? "#fbbf24" : "rgb(148 163 184 / .35)"} strokeWidth="1.6" strokeLinecap="round"><path d="M2 20V8a6 6 0 0 1 6-6h12M80 2h12a6 6 0 0 1 6 6v12M98 80v12a6 6 0 0 1-6 6H80M20 98H8a6 6 0 0 1-6-6V80" /></svg>
      </div>
      {error && <Notice>{error}</Notice>}
      <label className="btn btn-quiet w-full cursor-pointer"><ImageUp /> Use a saved pass image<input type="file" accept="image/*" className="sr-only" onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = "" }} /></label>
    </div>
  )
}
