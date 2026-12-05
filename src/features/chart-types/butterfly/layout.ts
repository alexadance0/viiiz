import { containValueLabel } from '../../chart-layout/valueLabelBounds'
import { measureTextWidth } from '../../../core/textMetrics'
import type { ElementId } from '../../../entities/chart/model/ChartElement'
import type { NativeButterflyChartScene, ResolvedNativeChartScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativeCartesianScene } from '../bar/layout'
import { categoryAxisFraction } from '../../chart-layout/axisLayout'
import { absorbedBarLabelPlacement } from '../../../core/chartLabels'

export type ResolvedButterflyScene = ResolvedNativeChartScene & { plot: NativeButterflyChartScene['plot']; butterflyGeometry: { marks: Record<ElementId, { x: number; y: number; width: number; height: number }>; labels: Record<ElementId, { x: number; y: number; width: number; height: number; align: 'left' | 'center' | 'right'; verticalAlign: 'middle'; inside: boolean }>; categories: Array<{ x: number; y: number; width: number; height: number }> ; centerGap: number } }

export function resolveNativeButterflyScene(source: NativeButterflyChartScene): ResolvedButterflyScene {
  const fake = { ...source, plot: { kind: 'bar' as const, categoryPlacement: 'band' as const, orientation: 'horizontal' as const, stacking: 'stacked' as const, categories: source.plot.categories, categoryAxis: source.plot.categoryAxis, valueAxis: source.plot.valueAxis, valueDomain: source.plot.valueDomain, barWidth: source.plot.barWidth, seriesGap: source.plot.seriesGap, series: source.plot.series } }
  const base = resolveNativeCartesianScene(fake)
  const plot = base.geometry.plot
  const count = Math.max(1, source.plot.categories.length), band = plot.height * (1 - 2 * (base.plot.categoryAxis.pointInset ?? 0)) / count
  const longest = Math.max(0, ...source.plot.categories.map((category) => measureTextWidth(category.label, source.plot.categoryAxis.labels.style.size, source.plot.categoryAxis.labels.style.fontFamily, source.plot.categoryAxis.labels.style.weight)))
  const inwardLabelWidth = (side: 'left' | 'right') => Math.max(0, ...source.plot.series.filter((series) => series.side === side).flatMap((series) => series.marks.flatMap((mark) => mark.label.text.split('\n').map((line) => measureTextWidth(line, mark.label.style.size, mark.label.style.fontFamily, mark.label.style.weight)))))
  const centerGap = source.plot.categoryPlacement === 'center' ? Math.min(plot.width * .42, longest + inwardLabelWidth('left') + inwardLabelWidth('right') + 40) : 0
  const center = plot.x + plot.width / 2, half = Math.max(1, (plot.width - centerGap) / 2), extent = Math.max(Math.abs(source.plot.valueDomain.min), Math.abs(source.plot.valueDomain.max), 1)
  const marks: ResolvedButterflyScene['butterflyGeometry']['marks'] = {}
  const labels: ResolvedButterflyScene['butterflyGeometry']['labels'] = {}
  const singleSeriesSides = new Set(['left', 'right'].filter((side) => source.plot.series.filter((series) => series.side === side).length === 1))
  source.plot.series.forEach((series) => {
    const config = source.compatibilityConfig
    const sideWidth = series.side === 'left' ? config.butterflyLeftBarWidth : config.butterflyRightBarWidth
    const barHeight = band * Math.max(.1, Math.min(1, (sideWidth ?? source.plot.barWidth) / 100))
    series.marks.forEach((mark, categoryIndex) => {
      if (mark.value == null) return
      const inner = center + (series.side === 'left' ? -centerGap / 2 : centerGap / 2)
      const start = inner + (series.side === 'left' ? -1 : 1) * half * mark.stackStart / extent
      const end = inner + (series.side === 'left' ? -1 : 1) * half * mark.stackEnd / extent
      const centerY = plot.y + plot.height * categoryAxisFraction(source.plot.categories, base.plot.categoryAxis, categoryIndex)
      const rect = { x: Math.min(start, end), y: centerY - barHeight / 2, width: Math.max(1, Math.abs(end - start)), height: barHeight }
      marks[mark.id] = rect
      if (mark.label.visible) {
        const requested = mark.label.position ?? 'auto'
        const inside = requested.startsWith('inside-')
        const endpoint = mark.side === 'left' ? rect.x : rect.x + rect.width
        const startpoint = mark.side === 'left' ? rect.x + rect.width : rect.x
        const x = inside
          ? requested === 'inside-center' ? rect.x + rect.width / 2 : requested === 'inside-bottom' ? startpoint + (mark.side === 'left' ? -5 : 5) : endpoint + (mark.side === 'left' ? 5 : -5)
          : endpoint + (mark.side === 'left' ? -5 : 5)
        const align: 'left' | 'center' | 'right' = inside && requested === 'inside-center' ? 'center'
          : inside ? requested === 'inside-bottom' ? mark.side === 'left' ? 'right' : 'left' : mark.side === 'left' ? 'left' : 'right'
            : mark.side === 'left' ? 'right' : 'left'
        const width = Math.max(0, ...mark.label.text.split('\n').map((line) => measureTextWidth(line, mark.label.style.size, mark.label.style.fontFamily, mark.label.style.weight)))
        const height = Math.round(mark.label.style.size * mark.label.style.lineHeight / 100) * Math.max(1, mark.label.text.split('\n').length)
        const automaticInside = config.barValueLabelAbsorption && singleSeriesSides.has(series.side) && !config.elementStyles[mark.legacyKey]?.barLabelPosition
        const placement = automaticInside
          ? absorbedBarLabelPlacement(true, startpoint, endpoint, centerY, width, height, config.barValueLabelAbsorptionPadding ?? 10, config.barValueLabelInsidePosition ?? 'end', 'end', rect.height)
          : { x, y: centerY, align, inside }
        if (!config.valueLabelHideOverlap || !placement.inside || width + 8 <= rect.width && height + 4 <= rect.height) {
          labels[mark.id] = { ...placement, width, height, verticalAlign: 'middle' }
        }
      }
      base.geometry.elements[mark.id] = rect
    })
  })
  for (const id of Object.keys(labels)) { const label = labels[id]; const fitted = containValueLabel(label, label.width, label.height, plot); const rect = marks[id]; labels[id] = { ...fitted, inside: label.inside || !!rect && (fitted.x !== label.x || fitted.y !== label.y) && (fitted.align === 'right' ? fitted.x - fitted.width >= rect.x : fitted.x >= rect.x) && (fitted.align === 'left' ? fitted.x + fitted.width <= rect.x + rect.width : fitted.x <= rect.x + rect.width) } }
  const categories = source.plot.categories.map((_category, index) => ({ x: center - centerGap / 2, y: plot.y + plot.height * categoryAxisFraction(source.plot.categories, base.plot.categoryAxis, index) - band / 2, width: centerGap, height: band }))
  return { ...source, plot: { ...source.plot, categoryAxis: base.plot.categoryAxis, valueAxis: base.plot.valueAxis }, geometry: base.geometry, resolvedReservations: base.resolvedReservations, butterflyGeometry: { marks, labels, categories, centerGap } }
}
