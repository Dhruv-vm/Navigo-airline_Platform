import { readFile } from "node:fs/promises"
import path from "node:path"
import { ImageResponse } from "next/og"

export const alt = "Navigo: flights, seats and face check-in"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/** Share preview: day sky, the route arc and the promise in one line. */
export default async function OpengraphImage() {
  const icon = `data:image/png;base64,${(await readFile(path.join(process.cwd(), "app/icon.png"))).toString("base64")}`
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(180deg,#5aa9ee 0%,#9fd0fa 60%,#e8f4ff 100%)", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 40, fontWeight: 800, color: "#0b1736" }}>
          <img src={icon} width={64} height={64} alt="" style={{ borderRadius: 32 }} />
          NAVIGO
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 96, fontWeight: 800, color: "#0b1736", letterSpacing: -2 }}>
          DEL <div style={{ display: "flex", width: 260, height: 6, background: "#fbbf24", borderRadius: 3 }} /> BLR
        </div>
        <div style={{ display: "flex", fontSize: 38, color: "#0b1736" }}>All-in fares, your exact seat, board with your face.</div>
      </div>
    ),
    size,
  )
}
