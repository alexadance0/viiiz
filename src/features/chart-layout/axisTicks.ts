import { measureTextWidth } from '../../core/textMetrics'
import type { ChartTextStyle } from '../../core/types'

export function numericTicks(minimum: number, maximum: number, step?: number, limit = 256) {
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum > maximum) return []
  if (!(step && Number.isFinite(step) && step > 0)) return minimum === maximum ? [minimum] : [minimum, maximum]
  const count = Math.floor((maximum - minimum) / step + 1e-9) + 1
  return Array.from({ length: Math.min(count, limit) }, (_, index) =>
    index === 0 ? minimum : Math.min(maximum, Number((minimum + index * step).toPrecision(15))))
}

/** With an explicit linear interval, ECharts steps from min and appends max as a boundary tick. */
export function hasPartialTickInterval(min: number, max: number, step?: number) {
  if (!step || step <= 0 || !Number.isFinite(step)) return false
  const intervals = (max - min) / step
  return Number.isFinite(intervals) && Math.abs(intervals - Math.round(intervals)) > 1e-9
}

export function lastNumericTick(min: number, max: number, step?: number) {
  return step && hasPartialTickInterval(min, max, step)
    ? Number((min + Math.floor((max - min) / step) * step).toPrecision(15))
    : max
}

export function numericEdgeTicks(min: number, last: number, scope: 'first' | 'last' | 'edges' | 'all' | undefined) {
  if (scope === 'last') return [['last', last] as const]
  return scope === 'first' || last === min ? [['first', min] as const] : [['first', min] as const, ['last', last] as const]
}

export function widestNumericTick(values: number[], formatter: (value: number) => string, style: ChartTextStyle) {
  return Math.ceil(Math.max(0, ...values.map((value) => measureTextWidth(formatter(value), style.size, style.fontFamily, style.weight))))
}
