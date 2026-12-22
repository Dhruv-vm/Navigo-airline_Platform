import Shell from "@/components/shell"

/** Shown while a page's code loads: a quiet skeleton in the page's own panels, no spinner. */
export default function Loading() {
  return (
    <Shell>
      <div aria-busy="true" aria-label="Loading" className="space-y-5">
        <div className="h-12 w-64 animate-pulse rounded-2xl bg-white/10" />
        <div className="panel h-56 animate-pulse" />
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="panel h-28 animate-pulse" /><div className="panel h-28 animate-pulse" /><div className="panel h-28 animate-pulse" />
        </div>
      </div>
    </Shell>
  )
}
