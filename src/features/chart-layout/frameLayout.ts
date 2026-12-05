import type { Rect, Size } from './geometry'
import { insetRect } from './geometry'
import { resolveReservations, type LayoutReservation, type ResolvedReservation } from './reservations'
import type { CompositionSpacing } from './spacing'

export interface FrameLayoutInput {
  canvas: Size
  spacing: CompositionSpacing
  reservations?: LayoutReservation[]
}

export interface ResolvedFrame {
  canvas: Rect
  content: Rect
  plot: Rect
  reservations: LayoutReservation[]
  resolvedReservations: ResolvedReservation[]
}

export function resolveFrame({ canvas, spacing, reservations = [] }: FrameLayoutInput): ResolvedFrame {
  const canvasRect = { x: 0, y: 0, width: canvas.width, height: canvas.height }
  const content = insetRect(canvasRect, spacing.canvasInsets)
  const legend = reservations.find(({ id, mode, size }) => (id === 'guide:legend' || id === 'guide:color-scale') && mode === 'outside' && size > 0)
  const frameReservations = legend?.side === 'top' || legend?.side === 'bottom'
    ? reservations.map((reservation) => reservation.id === (legend.side === 'top' ? 'frame:header' : 'frame:footer')
      ? { ...reservation, gap: spacing.headerLegend }
      : reservation)
    : reservations
  const resolved = resolveReservations(content, frameReservations)
  if (spacing.minimumPlotInsets) {
    const minimum = insetRect(canvasRect, spacing.minimumPlotInsets)
    const x = Math.max(resolved.plot.x, minimum.x), y = Math.max(resolved.plot.y, minimum.y)
    resolved.plot = { x, y, width: Math.max(0, Math.min(resolved.plot.x + resolved.plot.width, minimum.x + minimum.width) - x), height: Math.max(0, Math.min(resolved.plot.y + resolved.plot.height, minimum.y + minimum.height) - y) }
  }
  return { canvas: canvasRect, content, plot: resolved.plot, reservations: frameReservations, resolvedReservations: resolved.reservations }
}
