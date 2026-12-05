import { polygonDistance } from '../features/chart-types/map/labelPlacement'
import { SYMBOL_GRID } from './symbolGrid'

const outline = [[620, 162.18], [693, 74.42], [693, 479.89], [871, 265.89], [871, 762.82], [798, 850.58], [798, 457.11], [620, 671.11]]
const polygon = [outline]
export const UPCOMING_LOGO_FILL_PATH = `M${outline.map((point) => point.join(' ')).join(' ')}Z`

interface Pixel { index: number; x: number; y: number; opacity: number; delay: number }
let pixels: Pixel[] | undefined

export function getUpcomingLogoPixels() {
  if (pixels) return pixels
  const width = SYMBOL_GRID.cellWidth - 2, height = SYMBOL_GRID.cellHeight - 2
  // Keep a full cell of extra clearance so clipping and antialiasing stay identical.
  const clearance = Math.hypot(width, height) / 2 + Math.max(SYMBOL_GRID.cellWidth, SYMBOL_GRID.cellHeight)
  pixels = Array.from({ length: 26 * 36 }, (_, index) => {
    const column = index % 26, row = Math.floor(index / 26)
    const x = column * SYMBOL_GRID.cellWidth, y = row * SYMBOL_GRID.cellHeight
    if (![0, 314].some((offset) => polygonDistance([620 + x + width / 2 - offset, 74 + y + height / 2], polygon) >= -clearance)) return []
    const centerX = x < 282 ? 125.5 : 439.5
    const distance = Math.min(1, Math.hypot((x + 11 - centerX) / 500, (y + 11 - 388) / 388))
    const intensity = (1 - distance) ** 1.3
    const seed = (column * 7 + row * 11) % 10
    const variation = seed >= 8 ? 1.25 : 0.8 + seed * 0.02
    return [{ index, x: 620 + x, y: 74 + y, opacity: 0.04 + intensity * variation * 0.76, delay: 2400 + Math.round(distance * 420) }]
  }).flat()
  return pixels
}
