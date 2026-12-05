export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
export interface Insets { top: number; right: number; bottom: number; left: number }
export type CoordinateSpace = 'canvas' | 'content' | 'plot' | 'data' | 'parent'

export function segmentIntersectsRect(rect: Rect, a: { x: number; y: number }, b: { x: number; y: number }) {
  let low = 0, high = 1
  for (const [origin, delta, min, max] of [[a.x, b.x - a.x, rect.x, rect.x + rect.width], [a.y, b.y - a.y, rect.y, rect.y + rect.height]]) {
    if (!delta) { if (origin < min || origin > max) return false; continue }
    const t1 = (min - origin) / delta, t2 = (max - origin) / delta
    low = Math.max(low, Math.min(t1, t2)); high = Math.min(high, Math.max(t1, t2))
    if (low > high) return false
  }
  return true
}

export const insetRect = (rect: Rect, insets: Insets): Rect => ({
  x: rect.x + insets.left,
  y: rect.y + insets.top,
  width: Math.max(0, rect.width - insets.left - insets.right),
  height: Math.max(0, rect.height - insets.top - insets.bottom),
})

export const rotatedSize = ({ width, height }: Size, degrees: number): Size => {
  const radians = Math.abs(degrees) * Math.PI / 180
  return {
    width: Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians)),
    height: Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians)),
  }
}
