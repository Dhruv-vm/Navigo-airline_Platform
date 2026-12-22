// Shared by browser and server: comparing 128-number face descriptors.
export const DESCRIPTOR_LENGTH = 128

export function faceDistance(a: number[], b: number[]): number {
  let sum = 0
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) sum += (a[i] - b[i]) ** 2
  return Math.sqrt(sum)
}

/** A real FaceNet-style descriptor: 128 finite numbers with a length close to 1-ish, not all zero. */
export function isDescriptor(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length !== DESCRIPTOR_LENGTH || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return false
  const norm = Math.sqrt(v.reduce((s, n) => s + n * n, 0))
  return norm > 0.5 && norm < 3
}
