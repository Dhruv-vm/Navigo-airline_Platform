"use client"

/** Last resort when the root layout itself fails: no app CSS is guaranteed, so styles are inline. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "linear-gradient(180deg,#070b25,#121b47)", color: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ textAlign: "center", padding: 24, maxWidth: 440 }}>
          <p style={{ fontSize: 13, color: "#a3b0da", margin: 0 }}>Navigo</p>
          <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>We hit turbulence</h1>
          <p style={{ color: "#a3b0da", lineHeight: 1.5, margin: 0 }}>The app couldn&apos;t load. Your bookings are safe.{error.digest ? ` Reference ${error.digest}.` : ""}</p>
          <button onClick={reset} style={{ marginTop: 24, border: 0, borderRadius: 999, padding: "12px 22px", fontWeight: 700, background: "linear-gradient(180deg,#ffd36b,#fbbf24)", color: "#1b1300", cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  )
}
