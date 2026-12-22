/**
 * The Navigo sky. One scene serves both themes: by day a blue sky, sun and white cumulus;
 * by night a moonlit cloud deck with stars, a blinking jet and city lights glowing through the gaps.
 * Only CSS variables change between themes (see .sky-scene in globals.css).
 * Everything is generated from a seed, so server and client render the same markup.
 */

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, a: number, b: number) => Math.floor(a + r() * (b - a + 1))
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)]

function stars(seed: number, n: number, w: number, h: number, colors = ["#ffffff"]) {
  const r = rng(seed)
  return Array.from({ length: n }, () => `${int(r, 0, w)}px ${Math.floor(r() ** 1.6 * h)}px 0 0 ${pick(r, colors)}`).join(",")
}

function cityLights(seed: number, n: number, w: number, h: number) {
  const r = rng(seed)
  const centres = Array.from({ length: 9 }, () => [int(r, 0, w), int(r, Math.floor(h * 0.25), h)])
  const gauss = () => (r() + r() + r() - 1.5) * 1.6
  return Array.from({ length: n }, () => {
    const [cx, cy] = pick(r, centres)
    return `${Math.floor(cx + gauss() * 70)}px ${Math.floor(cy + gauss() * 22)}px ${pick(r, [1, 2, 3])}px ${pick(r, [0, 0.5, 1])}px ${pick(r, ["#ffcf7a", "#ffb057", "#ffd99b", "#fff1cf", "#ff9b4a"])}`
  }).join(",")
}

type Layer = "back" | "mid" | "front"
const STOPS: Record<Layer, [string, string, string, number, number]> = {
  back: ["--clb-top", "--clb-mid", "--clb-bot", 0, 260],
  mid: ["--clm-top", "--clm-mid", "--clm-bot", 20, 300],
  front: ["--cl-top", "--cl-mid", "--cl-bot", 40, 240],
}

/** A seamlessly tiling band of cumulus, twice the width so it can drift by -50%. */
function CloudBand({ seed, layer, rmin, rmax, step, solid = true, gaps = 0 }: { seed: number; layer: Layer; rmin: number; rmax: number; step: number; solid?: boolean; gaps?: number }) {
  const W = 1440, H = 260, base = 150
  const r = rng(seed)
  const circles: [number, number, number][] = []
  let x = -rmax
  while (x < W + rmax) {
    if (gaps && r() < gaps) { x += int(r, step * 2, step * 4); continue }
    const rad = int(r, rmin, rmax)
    circles.push([x, base + int(r, -Math.floor(rad * 0.15), Math.floor(rad * 0.35)), rad])
    x += int(r, Math.floor(step * 0.6), Math.floor(step * 1.3))
  }
  const [a, b, c, y1, y2] = STOPS[layer]
  const id = `cg-${layer}-${seed}`
  const dots = (dx: number) => circles.flatMap(([cx, cy, rad]) => [-W, 0, W].map((off) => <circle key={`${dx}-${cx}-${off}`} cx={cx + off + dx} cy={cy} r={rad} />))
  return (
    <svg className="block h-full w-full" viewBox={`0 0 ${2 * W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={y1} x2="0" y2={y2}>
          <stop offset="0" style={{ stopColor: `var(${a})` }} /><stop offset=".42" style={{ stopColor: `var(${b})` }} /><stop offset="1" style={{ stopColor: `var(${c})` }} />
        </linearGradient>
      </defs>
      <g fill={`url(#${id})`}>{dots(0)}{dots(W)}{solid && <rect x="0" y={Math.round(base + rmin * 0.4)} width={2 * W} height={H} />}</g>
    </svg>
  )
}

function Puff({ seed, width }: { seed: number; width: number }) {
  const r = rng(seed)
  const n = int(r, 4, 6)
  const id = `cg-puff-${seed}`
  return (
    <svg viewBox="0 0 200 110" width={width} aria-hidden>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="22" x2="0" y2="100">
          <stop offset="0" style={{ stopColor: "var(--cl-top)" }} /><stop offset=".42" style={{ stopColor: "var(--cl-mid)" }} /><stop offset="1" style={{ stopColor: "var(--clp-bot)" }} />
        </linearGradient>
      </defs>
      <g fill={`url(#${id})`}>
        {Array.from({ length: n }, (_, i) => {
          const rad = i === Math.floor(n / 2) || i === Math.floor(n / 2) - 1 ? int(r, 30, 42) : int(r, 18, 34)
          return <circle key={i} cx={Math.round(30 + i * (140 / n) + int(r, -6, 6))} cy={Math.round(78 - rad * 0.5)} r={rad} />
        })}
        <rect x="22" y="62" width="156" height="34" rx="17" />
      </g>
    </svg>
  )
}

export default function SkyScene({ seed = 1, height = 900, deck = 240, puffs = 3, orb = { right: 140, top: 110 }, city = true, jets = 1, className = "" }: {
  seed?: number; height?: number; deck?: number | false; puffs?: number; orb?: { right?: number | string; left?: number | string; top: number } | false; city?: boolean; jets?: number; className?: string
}) {
  const r = rng(seed)
  return (
    <div aria-hidden className={`sky-scene pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" style={{ background: "var(--sky)" }} />
      <i className="sky-stars" style={{ boxShadow: stars(seed, 240, 1600, height) }} />
      <i className="sky-stars sky-stars-2" style={{ boxShadow: stars(seed + 1, 40, 1600, height, ["#ffffff", "#dbe4ff", "#ffe9c4"]) }} />
      <i className="sky-stars sky-stars-3" style={{ boxShadow: stars(seed + 2, 120, 1600, height, ["#cfd9ff", "#ffffff"]) }} />
      {Array.from({ length: jets }, (_, i) => <i key={i} className="sky-jet" style={{ top: int(r, 60, Math.floor(height * 0.3)), animationDelay: `-${int(r, 0, 30)}s`, animationDuration: `${int(r, 34, 50)}s` }} />)}
      {orb && <div className="sky-orb" style={{ right: orb.right, left: orb.left, top: orb.top }} />}
      {Array.from({ length: puffs }, (_, i) => (
        <div key={i} className="sky-puff" style={{ top: int(r, Math.floor(height * 0.06), Math.floor(height * 0.42)), animationDuration: `${int(r, 90, 160)}s`, animationDelay: `-${int(r, 0, 140)}s` }}>
          <Puff seed={seed * 10 + i} width={int(r, 120, 220)} />
        </div>
      ))}
      {deck && (
        <div className="sky-deck" style={{ height: deck }}>
          <div className="sky-ground">
            {city && <><div className="sky-cityglow" /><i className="sky-city" style={{ top: Math.floor(deck * 0.05), boxShadow: cityLights(seed + 7, 900, 1600, Math.floor(deck * 0.6)) }} /></>}
          </div>
          <div className="sky-drift" style={{ height: Math.floor(deck * 0.72), bottom: Math.floor(deck * 0.24), animationDuration: "240s" }}><CloudBand seed={seed + 1} layer="back" rmin={50} rmax={110} step={80} solid={false} gaps={0.3} /></div>
          <div className="sky-drift" style={{ height: Math.floor(deck * 0.62), bottom: Math.floor(deck * 0.06), animationDuration: "150s" }}><CloudBand seed={seed + 2} layer="mid" rmin={40} rmax={95} step={70} solid={false} gaps={0.38} /></div>
          <div className="sky-drift" style={{ height: Math.floor(deck * 0.36), bottom: -Math.floor(deck * 0.03), animationDuration: "95s" }}><CloudBand seed={seed + 3} layer="front" rmin={45} rmax={100} step={70} /></div>
        </div>
      )}
    </div>
  )
}
