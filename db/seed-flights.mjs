// Builds the Navigo timetable: 3-4 daily flights on every route between served airports.
const DOMESTIC = ["DEL", "BLR", "BOM", "MAA", "HYD", "CCU"]
const AIRPORTS = [...DOMESTIC, "DXB", "SIN", "SFO"]
const ROUTES = {
  "BLR-DEL": [165, 5800], "BOM-DEL": [130, 4950], "DEL-MAA": [170, 5400], "DEL-HYD": [135, 4800], "CCU-DEL": [135, 4900],
  "BLR-BOM": [105, 4200], "BLR-MAA": [55, 3200], "BLR-HYD": [70, 3400], "BLR-CCU": [150, 5600], "BOM-MAA": [115, 4400],
  "BOM-HYD": [85, 3600], "BOM-CCU": [155, 5800], "HYD-MAA": [70, 3200], "CCU-MAA": [135, 4700], "CCU-HYD": [125, 4500],
  "DEL-SIN": [330, 21000], "BOM-SIN": [315, 19800], "MAA-SIN": [240, 15500], "HYD-SIN": [275, 17500], "CCU-SIN": [250, 16000], "BLR-SIN": [285, 18500],
  "DEL-DXB": [225, 19500], "BLR-DXB": [245, 19000], "BOM-DXB": [200, 18000], "DXB-MAA": [260, 19500], "DXB-HYD": [240, 18500], "CCU-DXB": [290, 20500],
  "DXB-SIN": [450, 38000], "SFO-SIN": [880, 79000], "DXB-SFO": [950, 84000],
  "DEL-SFO": [960, 72000], "BOM-SFO": [990, 74000], "BLR-SFO": [1020, 76000], "MAA-SFO": [960, 72000], "HYD-SFO": [960, 72000], "CCU-SFO": [960, 72000],
}
const T = {
  domestic: [["IndiGo", "Airbus A320neo", "06:30", 0, 0.86], ["Air India", "Airbus A320neo", "11:45", 5, 1.02], ["Navigo Airlines", "Airbus A321neo", "17:15", 0, 1.12], ["Akasa Air", "Boeing 737 MAX", "21:15", 0, 0.88]],
  sin: [["Singapore Airlines", "Boeing 787-8 Dreamliner", "11:00", 0, 1], ["IndiGo", "Airbus A321neo", "06:15", 15, 0.74], ["Air India", "Boeing 787-8 Dreamliner", "15:45", 10, 0.9], ["Navigo Airlines", "Airbus A321neo", "21:30", 0, 0.96]],
  dxb: [["Emirates", "Boeing 777-300ER", "09:00", 0, 1], ["IndiGo", "Airbus A321neo", "06:45", 10, 0.72], ["Air India", "Boeing 787-8 Dreamliner", "14:15", 0, 0.88], ["Qatar Airways", "Boeing 787-8 Dreamliner", "22:15", 15, 0.94]],
  sfo: [["Air India", "Boeing 777-300ER", "02:30", 0, 1], ["Singapore Airlines", "Boeing 777-300ER", "13:00", 45, 1.08], ["Emirates", "Airbus A380-800", "19:45", 60, 1.15]],
}
const PREFIX = { IndiGo: "6E", "Air India": "AI", "Navigo Airlines": "NVG", "Akasa Air": "QP", "Singapore Airlines": "SQ", Emirates: "EK", "Qatar Airways": "QR" }

export function buildTimetable() {
  const out = []
  let n = 101
  for (const o of AIRPORTS) for (const d of AIRPORTS) {
    const route = ROUTES[[o, d].sort().join("-")]
    if (o === d || !route) continue
    const kind = [o, d].includes("SFO") ? "sfo" : [o, d].includes("SIN") ? "sin" : [o, d].includes("DXB") ? "dxb" : "domestic"
    for (const [airline, aircraft, dep, extra, mult] of T[kind]) {
      const mins = route[0] + extra
      const [h, m] = dep.split(":").map(Number)
      const arr = (h * 60 + m + mins) % 1440
      const num = n++
      out.push({
        id: `nvg-${o}-${d}-${dep.replace(":", "")}`.toLowerCase(), airline, flight_number: `${PREFIX[airline]}-${num}`, origin: o, destination: d,
        departure_time: `${dep}:00`, arrival_time: `${String(Math.floor(arr / 60)).padStart(2, "0")}:${String(arr % 60).padStart(2, "0")}:00`,
        duration: `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`, aircraft, base_price: Math.round((route[1] * mult) / 10) * 10,
        rating: 4 + ((num * 7) % 10) / 10, rating_count: 80 + ((num * 37) % 900), on_time_pct: 82 + (num % 16),
      })
    }
  }
  return out
}
