import { axisLabelRailSize, type AxisSpec } from './axisLayout'
import type { Rect } from './geometry'
import type { ChartConfig } from '../../core/types'

export function verticalAxisLabelPlacement(side: 'left' | 'right' | undefined, size: number, gap: number, tickLength: number, categoryAlignment?: ChartConfig['categoryAxisLabelAlignment']) {
  const towardPlot = categoryAlignment !== 'outer'
  return { margin: towardPlot ? gap : size + Math.max(gap, tickLength), align: towardPlot ? side === 'right' ? 'left' as const : 'right' as const : side === 'right' ? 'right' as const : 'left' as const }
}

export function horizontalCategoryLabelPlacement(side: 'top' | 'bottom' | undefined, rotation: number) {
  return rotation > 0 ? { align: side === 'top' ? 'left' as const : 'right' as const, verticalAlign: 'middle' as const } : { align: 'center' as const, verticalAlign: side === 'top' ? 'bottom' as const : 'top' as const }
}

export function labelsAboveGrid(axis: AxisSpec) {
  if (axis.labels.placement !== 'above-grid') {
    return axis.orientation === 'vertical' ? { verticalAlign: null, padding: 0, showMinLabel: null, showMaxLabel: null, hideOverlap: false } : {}
  }
  return {
    inside: false,
    margin: axisLabelRailSize(axis),
    align: axis.placement.kind === 'side' && axis.placement.side === 'right' ? 'right' as const : 'left' as const,
    verticalAlign: 'bottom' as const,
    padding: [0, 0, 3, 0],
    hideOverlap: true,
    showMinLabel: true,
    showMaxLabel: true,
  }
}

export function gridLabelTicks(axis: AxisSpec, config: ChartConfig, lineStyle: { color: string; width: number; type: string }) {
  const gridLabelGutter = axis.labels.visible && axis.labels.placement === 'above-grid' ? axisLabelRailSize(axis) : 0
  if (gridLabelGutter && config.showHorizontalGrid) {
    return { gridLabelGutter, show: true, inside: false, length: gridLabelGutter, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } }
  }
  return { gridLabelGutter, show: axis.ticks.visible, inside: false, length: axis.ticks.length, lineStyle }
}

export function verticalAxisTopSpace(axis: AxisSpec) {
  const { size, lineHeight } = axis.labels.style
  const height = Math.round(size * lineHeight / 100)
  return axis.labels.placement === 'above-grid' ? Math.max(height, size) + 3 : Math.ceil(height / 2)
}

// Other reservations can sit between the axis label rail and the plot.
export function reservedAxisLabelGap(axis: AxisSpec, plot: Rect, rail: Rect | undefined) {
  if (!rail || axis.placement.kind !== 'side') return axis.labels.gap
  const extra = axis.placement.side === 'left' ? plot.x - rail.x - rail.width
    : axis.placement.side === 'right' ? rail.x - plot.x - plot.width
    : axis.placement.side === 'top' ? plot.y - rail.y - rail.height : rail.y - plot.y - plot.height
  return axis.labels.gap + Math.max(0, extra)
}
