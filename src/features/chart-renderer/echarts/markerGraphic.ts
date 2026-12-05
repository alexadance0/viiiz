import type { MarkerShape } from '../../../core/types'

export function markerGraphic(shape: MarkerShape, x: number, y: number, size: number, cornerRadius = size / 4) {
  const half = size / 2
  if (shape === 'circle') return { type: 'circle', shape: { cx: x, cy: y, r: half } }
  if (shape === 'diamond') return { type: 'polygon', shape: { points: [[x, y - half], [x + half, y], [x, y + half], [x - half, y]] } }
  if (shape === 'triangle') return { type: 'polygon', shape: { points: [[x, y - half], [x + half, y + half], [x - half, y + half]] } }
  return { type: 'rect', shape: { x: x - half, y: y - half, width: size, height: size, r: shape === 'roundRect' ? cornerRadius : 0 } }
}
