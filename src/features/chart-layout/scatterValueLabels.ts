import { measureTextWidth } from '../../core/textMetrics'
import type { ChartTextStyle } from '../../core/types'
import type { Rect } from './geometry'
import { labelBoundsShift } from './valueLabelBounds'

type Side = 'top' | 'right' | 'bottom' | 'left'
export interface ScatterLabelPoint { id: string; x: number; y: number; radius: number; text: string; style: ChartTextStyle; visible: boolean; position: Side | 'auto'; forced: boolean }
export interface ScatterLabelResult { position: Side; visible: boolean; text: string; dx?: number; dy?: number }

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

export function layoutScatterValueLabels(points: ScatterLabelPoint[], plot: Rect) {
  const result = new Map<string, ScatterLabelResult>()
  const occupied: Rect[] = []
  const markers = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= plot.x && point.x <= plot.x + plot.width && point.y >= plot.y && point.y <= plot.y + plot.height)
  const cells = new Map<string, ScatterLabelPoint[]>()
  const cellSize = 64
  const key = (x: number, y: number) => `${x}:${y}`
  const largest = markers.reduce((max, point) => Math.max(max, point.radius), 0)
  for (const point of markers) {
    const x = Math.floor((point.x - plot.x) / cellSize), y = Math.floor((point.y - plot.y) / cellSize)
    const cell = key(x, y)
    if (!cells.has(cell)) cells.set(cell, [])
    cells.get(cell)!.push(point)
  }
  const markerHits = (rect: Rect, ownId: string) => {
    let count = 0
    for (let x = Math.floor((rect.x - plot.x - largest) / cellSize); x <= Math.floor((rect.x + rect.width - plot.x + largest) / cellSize); x++) {
      for (let y = Math.floor((rect.y - plot.y - largest) / cellSize); y <= Math.floor((rect.y + rect.height - plot.y + largest) / cellSize); y++) {
        for (const point of cells.get(key(x, y)) ?? []) if (point.id !== ownId && overlap(rect, { x: point.x - point.radius, y: point.y - point.radius, width: 2 * point.radius, height: 2 * point.radius })) count++
      }
    }
    return count
  }
  const ordered = [...markers].filter((point) => point.visible && point.text.trim()).sort((a, b) => Number(b.forced) - Number(a.forced) || Number(b.position !== 'auto') - Number(a.position !== 'auto'))
  for (const point of ordered) {
    const measure = (text: string) => Math.max(0, ...text.split('\n').map((line) => measureTextWidth(line, point.style.size, point.style.fontFamily, point.style.weight)))
    let text = point.text
    if (measure(text) + 4 > plot.width) {
      const characters = Array.from(text.replace(/\n/g, ' '))
      let low = 0, high = characters.length
      while (low < high) { const middle = Math.ceil((low + high) / 2); if (measure(`${characters.slice(0, middle).join('')}…`) + 4 <= plot.width) low = middle; else high = middle - 1 }
      text = `${characters.slice(0, low).join('')}…`
    }
    const width = measure(text) + 4, height = point.style.size * point.style.lineHeight / 100 * text.split('\n').length + 4
    if (width > plot.width || height > plot.height) { result.set(point.id, { position: 'right', visible: false, text }); continue }
    const distance = point.radius + 5
    const sides: Side[] = point.position === 'auto' ? ['right', 'left', 'top', 'bottom'] : [point.position]
    const candidates = sides.map((position, index) => {
      const raw = { x: position === 'right' ? point.x + distance : position === 'left' ? point.x - distance - width : point.x - width / 2, y: position === 'top' ? point.y - distance - height : position === 'bottom' ? point.y + distance : point.y - height / 2, width, height }
      const shift = labelBoundsShift(raw, plot), rect = { ...raw, x: raw.x + shift.dx, y: raw.y + shift.dy }
      const collisions = occupied.filter((other) => overlap(rect, other)).length
      return { position, rect, shift, collisions, score: collisions * 1000000 + (Math.abs(shift.dx) + Math.abs(shift.dy)) * 1000 + markerHits(rect, point.id) * 10 + index }
    }).sort((a, b) => a.score - b.score)
    const best = candidates[0]
    const visible = best.collisions === 0
    if (visible) occupied.push(best.rect)
    result.set(point.id, { position: best.position, visible, text, dx: best.shift.dx, dy: best.shift.dy })
  }
  return result
}
