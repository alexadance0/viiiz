import type { Rect } from './geometry'
import { measureTextWidth } from '../../core/textMetrics'
import type { ChartTextStyle } from '../../core/types'

export function labelBoundsShift(rect: Rect, plot: Rect) {
  return { dx: Math.max(plot.x, Math.min(rect.x, plot.x + plot.width - rect.width)) - rect.x, dy: Math.max(plot.y, Math.min(rect.y, plot.y + plot.height - rect.height)) - rect.y }
}

export function containValueLabel<T extends { x: number; y: number; align?: string; verticalAlign?: string }>(label: T, width: number, height: number, plot: Rect): T {
  const rect = { x: label.x - (label.align === 'right' ? width : label.align === 'center' ? width / 2 : 0), y: label.y - (label.verticalAlign === 'bottom' ? height : label.verticalAlign === 'middle' ? height / 2 : 0), width, height }
  const shift = labelBoundsShift(rect, plot)
  return { ...label, x: label.x + shift.dx, y: label.y + shift.dy }
}

export function containStyledValueLabel<T extends { x: number; y: number; align?: string; verticalAlign?: string }>(label: T, text: string, style: ChartTextStyle, plot: Rect): T {
  const lines = text.split('\n')
  return containValueLabel(label, Math.max(...lines.map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight))) + 4, style.size * style.lineHeight / 100 * lines.length + 4, plot)
}

/** Native and exported labels use the same pixel bounds without changing the grid. */
export function containNativeValueLabels(option: Record<string, unknown>, plot: Rect, hideOverlap = true) {
  type Params = { labelRect: Rect; dataIndex?: number }
  type Layout = { dx?: number; dy?: number; [key: string]: unknown }
  for (const series of (option.series ?? []) as Array<{ name?: string; type?: string; label?: { show?: boolean }; data?: Array<{ label?: { show?: boolean }; directLegendLabel?: boolean } | null>; labelLayout?: Layout | ((params: Params) => Layout) }>) {
    if (!['bar', 'line', 'scatter'].includes(series.type ?? '')) continue
    if (series.name?.startsWith('__') || series.data?.some((point) => point?.directLegendLabel)) continue
    if (!series.label?.show && !series.data?.some((point) => point?.label?.show)) continue
    const previous = series.labelLayout
    series.labelLayout = (params) => {
      const baseLayout = typeof previous === 'function' ? previous(params) : previous
      // ECharts passes the series end label through the same callback without a datum index.
      if (params?.dataIndex == null) return baseLayout ?? {}
      const layout = { hideOverlap, ...baseLayout }
      if (!params?.labelRect || ![params.labelRect.x, params.labelRect.y, params.labelRect.width, params.labelRect.height].every(Number.isFinite)) return layout
      const rect = { ...params.labelRect, x: params.labelRect.x + (layout.dx ?? 0), y: params.labelRect.y + (layout.dy ?? 0) }
      const shift = labelBoundsShift(rect, plot)
      return shift.dx || shift.dy ? { ...layout, dx: (layout.dx ?? 0) + shift.dx, dy: (layout.dy ?? 0) + shift.dy } : layout
    }
  }
}
