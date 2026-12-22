import Image from "next/image"

/** The Navigo pin on its sky disc. The disc keeps the navy flight trail readable on dark backgrounds. */
export function LogoMark({ size = 42, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center rounded-full ring-1 ring-white/15 ${className}`}
      style={{ width: size, height: size, background: "radial-gradient(circle at 50% 35%, #e7f5fe 0%, #b9e2f9 60%, #7cc4ee 100%)" }}
    >
      <Image src="/brand/mark.png" alt="" width={175} height={192} priority style={{ height: size * 0.76, width: "auto", transform: "translate(-6%, 5%)" }} />
    </span>
  )
}

export default function Logo({ size = 42, tagline = true }: { size?: number; tagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="flex flex-col justify-center leading-none">
        <span className="font-brand block font-extrabold tracking-[0.02em] text-white" style={{ fontSize: size * 0.42, lineHeight: 1 }}>NAVIGO</span>
        {tagline && <span className="block font-semibold text-accent" style={{ fontSize: Math.max(11, size * 0.27), lineHeight: 1, marginTop: size * 0.12 }}>Your Travel Partner</span>}
      </span>
    </span>
  )
}
