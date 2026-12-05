import { contrastText, visibleFillColor } from '../../../core/color'
import type { ChartTextStyle } from '../../../core/types'
import type { ResolvedWaterfallScene } from '../../chart-types/waterfall/layout'
import { renderNativeBarScene } from './renderBarScene'
import { tooltipTable } from './chartTooltip'

const textStyle = (style: ChartTextStyle) => ({ fill: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: style.align })

export function renderWaterfallScene(scene: ResolvedWaterfallScene): Record<string, unknown> {
  const sourceSeries = { id: scene.plot.marks[0]?.seriesId ?? 'waterfall', name: scene.compatibilityConfig.yFields[0] ?? scene.compatibilityConfig.yField, color: '', visible: true, marks: scene.plot.marks }
  const base = renderNativeBarScene({ ...scene, plot: { kind: 'bar', categoryPlacement: 'band', orientation: 'vertical', stacking: 'none', categories: scene.plot.categories, categoryAxis: scene.plot.categoryAxis, valueAxis: scene.plot.valueAxis, valueDomain: scene.plot.valueDomain, barWidth: scene.plot.barWidth, seriesGap: 0, series: [sourceSeries] } })
  const info = (mark: typeof scene.plot.marks[number]) => ({ elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: sourceSeries.name, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayColor: mark.style.color })
  const barData = scene.plot.marks.map((mark) => ({ value: [scene.plot.categoryAxis.timeScale ? mark.category instanceof Date ? +mark.category : scene.plot.categoryAxis.timeScale.max : mark.categoryIndex, mark.end], ...info(mark), displayChange: mark.displayChange, displayCumulative: mark.displayCumulative, waterfallTotal: mark.total, itemStyle: { opacity: mark.style.opacity } }))
  const bars = { id: 'native-waterfall', name: sourceSeries.name, type: 'custom', coordinateSystem: 'cartesian2d', triggerEvent: true, silent: false, clip: false, z: 40, preserveLayerOrder: true, data: barData, renderItem: (params: { dataIndex: number }) => {
    const mark = scene.plot.marks[params.dataIndex], geometry = mark && scene.waterfallGeometry.marks[mark.id]
    if (!mark || !geometry) return null
    const meta = info(mark)
    const summary = scene.compatibilityConfig.waterfallFocusChanges && (mark.total || params.dataIndex === 0)
    const totalStyle = scene.compatibilityConfig.waterfallTotalStyle ?? 'faded'
    const border = mark.style.borderWidth / 2
    const shape = { type: 'rect', silent: false, info: meta, shape: { ...geometry.rect, x: geometry.rect.x + border, y: geometry.rect.y + border, width: Math.max(0, geometry.rect.width - border * 2), height: Math.max(0, geometry.rect.height - border * 2), r: mark.style.borderRadius }, style: { fill: summary && totalStyle === 'faded' ? { type: 'linear', x: 0, y: mark.end >= 0 ? 0 : 1, x2: 0, y2: mark.end >= 0 ? 1 : 0, colorStops: [{ offset: 0, color: mark.style.color }, { offset: 1, color: visibleFillColor(mark.style.color, 0, scene.compatibilityConfig.canvasBackground) }] } : mark.style.color, opacity: mark.style.opacity, stroke: mark.style.borderColor, lineWidth: mark.style.borderWidth } }
    return { type: 'group', silent: false, info: meta, children: [shape, ...(geometry.label ? [{ type: 'text', silent: false, info: { ...meta, selectionTarget: 'value-label' }, style: { x: geometry.label.x, y: geometry.label.y, text: mark.label.text, ...textStyle(mark.label.style), fill: geometry.label.inside && mark.label.autoContrast ? contrastText(mark.style.color, 4.5, mark.style.opacity, scene.compatibilityConfig.canvasBackground) : mark.label.style.color, align: geometry.label.align, verticalAlign: geometry.label.verticalAlign } }] : [])] }
  } }
  const connectors = scene.plot.connectors.map((connector) => ({ id: connector.id, type: 'line', silent: true, z: 42, shape: scene.waterfallGeometry.connectors[connector.id], style: { stroke: connector.color, lineWidth: scene.compatibilityConfig.waterfallConnectorWidth ?? 1, opacity: scene.compatibilityConfig.waterfallConnectorOpacity ?? 1, lineDash: scene.compatibilityConfig.waterfallConnectorType === 'solid' ? undefined : scene.compatibilityConfig.waterfallConnectorType === 'dotted' ? [1, 3] : [4, 3] } }))
  const xAxis = base.xAxis as { axisLabel?: Record<string, unknown>; axisTick?: Record<string, unknown> }
  const originalInterval = xAxis.axisLabel?.interval
  const visibleCategory = (index: number) => {
    if (scene.plot.categoryAxis.calendarTicks && scene.plot.categories[index]?.value instanceof Date) return false
    if (index === scene.plot.categories.length - 1) return true
    return typeof originalInterval === 'function' ? Boolean((originalInterval as (index: number) => boolean)(index)) : index % (Number(originalInterval ?? 0) + 1) === 0
  }
  xAxis.axisLabel = { ...xAxis.axisLabel, interval: visibleCategory, showMaxLabel: true }
  xAxis.axisTick = { ...xAxis.axisTick, interval: visibleCategory }
  const nativeSelectionHits = scene.plot.marks.flatMap((mark) => {
    const geometry = scene.waterfallGeometry.marks[mark.id]
    if (!geometry) return []
    const meta = info(mark), hits: Array<{ rect: { x: number; y: number; width: number; height: number }; info: typeof meta & { selectionTarget?: 'value-label' } }> = [{ rect: geometry.rect, info: meta }]
    if (geometry.label) {
      const top = geometry.label.verticalAlign === 'top' ? geometry.label.y : geometry.label.verticalAlign === 'bottom' ? geometry.label.y - geometry.label.height : geometry.label.y - geometry.label.height / 2
      hits.push({ rect: { x: geometry.label.x - geometry.label.width / 2, y: top, width: geometry.label.width, height: geometry.label.height }, info: { ...meta, selectionTarget: 'value-label' } })
    }
    return hits
  })
  const total = scene.plot.marks.find((mark) => mark.summary === 'total'), totalRect = total && scene.waterfallGeometry.marks[total.id]?.rect
  const summaryLabels = scene.plot.marks.filter((mark) => mark.total && scene.plot.categoryAxis.labels.visible).flatMap((mark) => {
    const rect = scene.geometry.elements[`category-label:${mark.datumId}`]
    const category = scene.plot.categories[mark.categoryIndex]
    if (!rect) return []
    return [{ rect, info: { elementKey: `category-label:x:${category.coordinate}`, sourceSeriesName: '', displayCategory: category.coordinate, displayValue: category.label, selectionTarget: 'category-label' as const, axis: 'x' as const } }]
  })
  const totalLabel = total && totalRect && scene.plot.categoryAxis.timeScale && scene.plot.categoryAxis.labels.visible ? [{ id: 'waterfall-total-category', type: 'text', silent: true, x: totalRect.x + totalRect.width / 2, y: scene.compatibilityConfig.xAxisPosition === 'top' ? scene.geometry.plot.y - scene.plot.categoryAxis.labels.gap : scene.geometry.plot.y + scene.geometry.plot.height + scene.plot.categoryAxis.labels.gap, style: { text: total.displayCategory, ...textStyle(scene.plot.categoryAxis.labels.style), align: 'center', verticalAlign: scene.compatibilityConfig.xAxisPosition === 'top' ? 'bottom' : 'top' } }] : []
  const tooltip = { trigger: 'item', formatter: ({ dataIndex }: { dataIndex?: number }) => {
    const mark = scene.plot.marks[dataIndex ?? -1]
    if (!mark) return ''
    const primary = { name: sourceSeries.name, color: mark.style.color }
    return tooltipTable(mark.displayCategory, mark.total
      ? [{ ...primary, label: sourceSeries.name, value: mark.displayCumulative }]
      : [{ ...primary, label: 'Изменение', value: mark.displayChange }, { label: 'После шага', value: mark.displayCumulative }])
  } }
  return { ...base, nativeSelectionHits: [...nativeSelectionHits, ...summaryLabels], xAxis, legend: { show: false }, tooltip, series: [bars], graphic: [...((base.graphic as unknown[]) ?? []), ...connectors, ...totalLabel] }
}
