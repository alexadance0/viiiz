import { measureTextWidth } from '../../core/textMetrics'
import type { ChartTextStyle } from '../../core/types'
import { segmentIntersectsRect, type Rect } from './geometry'

export interface PointLabelCandidate { id: string; x: number; y: number; text: string; style: ChartTextStyle; visible: boolean; position: string; radius: number; forced?: boolean; hideOverlap?: boolean; previousY?: number; nextY?: number }
type Position = 'top' | 'bottom' | 'left' | 'right'
export interface PointLabelPlacement { position: Position; visible: boolean; distance: number }
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

export function layoutPointValueLabels(points: PointLabelCandidate[], segments: Array<[{ x: number; y: number }, { x: number; y: number }]>, plot: Rect, hideOverlap: boolean, obstacles: Rect[] = []) {
  const result = new Map<string, PointLabelPlacement>(), occupied: Rect[] = [...obstacles]
  const buckets = new Map<number, typeof segments>()
  const bucket = (x: number) => Math.floor((x - plot.x) / 64)
  for (const segment of segments) {
    const left = Math.max(0, bucket(Math.min(segment[0].x, segment[1].x)))
    const right = Math.min(Math.ceil(plot.width / 64), bucket(Math.max(segment[0].x, segment[1].x)))
    for (let index = left; index <= right; index++) {
      if (!buckets.has(index)) buckets.set(index, [])
      buckets.get(index)!.push(segment)
    }
  }
  // Manual decisions reserve their space before automatically placed labels.
  for (const point of [...points].sort((a, b) => Number(b.forced || b.position !== 'auto') - Number(a.forced || a.position !== 'auto'))) {
    if (!point.visible) continue
    const width = Math.max(...point.text.split('\n').map((line) => measureTextWidth(line, point.style.size, point.style.fontFamily, point.style.weight))) + 4
    // Line spacing is a baseline-to-baseline distance, not extra ink on the last line.
    const height = point.style.size + point.style.size * point.style.lineHeight / 100 * (point.text.split('\n').length - 1) + 2
    const distance = Math.max(5, point.radius + 4)
    const valley = point.previousY != null && point.nextY != null && point.y > point.previousY && point.y > point.nextY
    const preferred: Position = valley ? 'bottom' : 'top'
    const lateral: Position[] = point.y - height / 2 >= plot.y && point.y + height / 2 <= plot.y + plot.height ? ['left', 'right'] : []
    const positions: Position[] = point.position === 'auto' ? [preferred, preferred === 'top' ? 'bottom' : 'top', ...lateral] : [point.position as Position]
    const options = positions.map((position, index) => {
      const rect = { x: position === 'right' ? point.x + distance : position === 'left' ? point.x - distance - width : point.x - width / 2, y: position === 'top' ? point.y - distance - height : position === 'bottom' ? point.y + distance : point.y - height / 2, width, height }
      const outside = Math.max(0, plot.x - rect.x) + Math.max(0, rect.x + width - plot.x - plot.width) + Math.max(0, plot.y - rect.y) + Math.max(0, rect.y + height - plot.y - plot.height)
      const collisions = occupied.filter((other) => overlap(rect, other)).length
      const nearby = new Set<typeof segments[number]>()
      for (let index = Math.max(0, bucket(rect.x)); index <= Math.min(Math.ceil(plot.width / 64), bucket(rect.x + rect.width)); index++) for (const segment of buckets.get(index) ?? []) nearby.add(segment)
      const padded = { x: rect.x - 2, y: rect.y - 2, width: width + 4, height: height + 4 }
      const lines = [...nearby].filter(([a, b]) => segmentIntersectsRect(padded, a, b)).length
      return { position, rect, collisions, outside, score: outside * 10000 + collisions * 1000 + lines * 20 + index }
    }).sort((a, b) => a.score - b.score)
    const best = options[0]
    const visible = !!point.forced || point.position !== 'auto' || !(point.hideOverlap ?? hideOverlap) || best.collisions === 0 && best.outside === 0
    if (visible) occupied.push(best.rect)
    result.set(point.id, { position: best.position, visible, distance })
  }
  return result
}
