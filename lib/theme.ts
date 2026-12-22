"use client"

import { useSyncExternalStore } from "react"

export type Theme = "light" | "dark"
const KEY = "navigo:theme"

const listeners = new Set<() => void>()
const read = (): Theme => (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light")

function apply(t: Theme) {
  const d = document.documentElement
  d.dataset.theme = t
  d.style.colorScheme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#020617" : "#f2f6fb")
  try { localStorage.setItem(KEY, t) } catch {}
  listeners.forEach((l) => l())
}

/** Switches theme. With a click point, the new theme grows out of it as a circle. */
export function setTheme(t: Theme, from?: { x: number; y: number }) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!from || still || !doc.startViewTransition) return apply(t)
  const r = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y))
  const s = document.documentElement.style
  s.setProperty("--vt-x", `${from.x}px`); s.setProperty("--vt-y", `${from.y}px`); s.setProperty("--vt-r", `${r}px`)
  doc.startViewTransition(() => apply(t))
}

export const useTheme = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, read, () => "light" as Theme)
