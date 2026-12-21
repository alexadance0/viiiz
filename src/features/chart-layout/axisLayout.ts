import { measureTextWidth } from '../../core/textMetrics'
import type { ChartConfig, ChartTextStyle, DataValue } from '../../core/types'
import type { CalendarAxis } from '../../core/chartDateAxis'
import type { Rect } from './geometry'
import type { LayoutReservation } from './reservations'

export type AxisPlacement = { kind: 'side'; side: 'top' | 'right' | 'bottom' | 'left' } | { kind: 'internal'; anchor: 'center' | 'zero' }
export interface AxisSpec {
  /** Fallback inset for both ends, as a fraction of the axis length. */
  pointInset?: number
  pointInsetStart?: number
  pointInsetEnd?: number
  timeScale?: CalendarAxis
  calendarTicks?: Array<{ value: number; label: string; position: number }>
  id: string
  channel: 'category' | 'value' | 'lane' | 'x' | 'y'
  orientation: 'horizontal' | 'vertical'
  placement: AxisPlacement
  line: { visible: boolean }
  ticks: { visible: boolean; length: number }
  labels: { visible: boolean; size: number; gap: number; rotation?: number; placement?: ChartConfig['valueAxisLabelPlacement']; style: ChartTextStyle }
  title?: { visible: boolean; text: string; size: number; gap: number; style: ChartTextStyle }
}

export function categoryAxisFraction(categories: Array<{ value: DataValue }>, axis: AxisSpec, index: number, placement: 'band' | 'point' = 'band') {
  const start = axis.pointInsetStart ?? axis.pointInset ?? 0
  const end = axis.pointInsetEnd ?? axis.pointInset ?? 0
  if (axis.timeScale) {
    if (axis.timeScale.min === axis.timeScale.max) return .5
    const value = categories[index]?.value
    return value instanceof Date ? start + (1 - start - end) * (+value - axis.timeScale.min) / Math.max(1, axis.timeScale.max - axis.timeScale.min) : 1 - .5 / Math.max(1, categories.length)
  }
  return placement === 'point' ? categories.length < 2 ? .5 : start + (1 - start - end) * index / (categories.length - 1) : start + (1 - start - end) * (index + .5) / Math.max(1, categories.length)
}
export interface AxisLayout { spec: AxisSpec; bounds: Rect; reservation?: LayoutReservation }

export function resolveLogicalAxes(orientation: 'vertical' | 'horizontal', categorySide: 'top' | 'right' | 'bottom' | 'left', valueSide: 'top' | 'right' | 'bottom' | 'left') {
  return {
    category: { orientation: orientation === 'vertical' ? 'horizontal' : 'vertical', placement: { kind: 'side', side: categorySide } },
    value: { orientation: orientation === 'vertical' ? 'vertical' : 'horizontal', placement: { kind: 'side', side: valueSide } },
  } as const
}

export function axisLabelRailSize(axis: AxisSpec) {
  if (axis.labels.placement === 'above-grid' && axis.labels.visible) {
    return Math.max(axis.labels.size + axis.labels.gap, axis.ticks.visible ? axis.ticks.length : 0)
  }
  const label = axis.labels.visible ? axis.labels.size + axis.labels.gap : 0
  const ticks = axis.ticks.visible ? Math.max(0, axis.ticks.length - (axis.labels.visible ? axis.labels.gap : 0)) : 0
  return label + ticks
}

export function axisReservation(axis: AxisSpec, priority = 50): LayoutReservation | undefined {
  if (axis.placement.kind === 'internal') return undefined
  const title = axis.title?.visible && axis.title.text ? axis.title.size + axis.title.gap : 0
  const size = axisLabelRailSize(axis) + title
  return size ? { id: `axis:${axis.id}`, side: axis.placement.side, size, gap: 0, mode: 'outside', priority } : undefined
}

// Keep manual positive angles; zero also falls back to rotation when text cannot fit.
export function categoryLabelRotation(labels: string[], style: ChartTextStyle, slots: number[], requested: ChartConfig['xAxisLabelRotate']) {
  if (typeof requested === 'number' && requested > 0) return requested
  return labels.some((label, index) => Math.max(0, ...label.split('\n').map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight))) > Math.max(1, slots[index] ?? 0) * .92) ? 90 : 0
}
