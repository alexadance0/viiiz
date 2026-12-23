import { containStyledValueLabel } from '../../chart-layout/valueLabelBounds'
import { contrastText } from '../../../core/color'
import type { ChartTextStyle } from '../../../core/types'
import { formatHorizontalValue } from '../../../core/numberFormat'
import type { ResolvedButterflyScene } from '../../chart-types/butterfly/layout'
import { renderNativeBarScene } from './renderBarScene'
import { renderAnchoredDirectLabels } from './renderAnchoredDirectLabels'
import { seriesTooltip } from './chartTooltip'

const text = (style: ChartTextStyle) => ({ fill: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100) })

export function renderButterflyScene(scene: ResolvedButterflyScene): Record<string, unknown> {
  const fake = { ...scene, plot: { kind: 'bar' as const, categoryPlacement: 'band' as const, orientation: 'horizontal' as const, stacking: 'stacked' as const, categories: scene.plot.categories, categoryAxis: scene.plot.categoryAxis, valueAxis: scene.plot.valueAxis, valueDomain: scene.plot.valueDomain, barWidth: scene.plot.barWidth, seriesGap: scene.plot.seriesGap, series: scene.plot.series } }
  const base = renderNativeBarScene(fake)
  const directLabels = renderAnchoredDirectLabels(scene, (id) => {
    const series = scene.plot.series.find((item) => item.id === id)
    if (!series) return undefined
    const top = series.marks.flatMap((mark) => {
      const rect = scene.butterflyGeometry.marks[mark.id]
      return rect && mark.value ? [rect] : []
    }).sort((a, b) => a.y - b.y)[0]
    return top && { x: top.x + top.width / 2, y: top.y, name: series.name }
  })
  const centered = scene.plot.categoryPlacement === 'center'
  const series = scene.plot.series.map((item) => {
    const data = item.marks.map((mark) => ({ value: [mark.stackEnd, scene.plot.categoryAxis.timeScale ? Number(mark.category) : mark.categoryIndex], elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: item.name, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayColor: mark.style.color, itemStyle: { opacity: mark.style.opacity } }))
    return { id: item.id, name: item.name, type: 'custom', coordinateSystem: 'cartesian2d', triggerEvent: true, silent: false, xAxisIndex: centered && item.side === 'right' ? 1 : 0, yAxisIndex: centered && item.side === 'right' ? 1 : 0, clip: true, z: 20, data, renderItem: (params: { dataIndex: number }) => {
    const mark = item.marks[params.dataIndex], shape = mark && scene.butterflyGeometry.marks[mark.id]
    if (!mark || !shape) return null
    const info = { elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: item.name, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayColor: mark.style.color }
    return { type: 'rect', silent: false, info, shape: { ...shape, r: mark.style.borderRadius }, style: { fill: mark.style.color, opacity: data[params.dataIndex].itemStyle.opacity, stroke: mark.style.borderColor, lineWidth: mark.style.borderWidth } }
    } }
  })
  const tooltip = { trigger: 'item', formatter: ({ dataIndex }: { dataIndex?: number }) => {
    if (dataIndex == null) return ''
    return seriesTooltip(series.flatMap((item) => {
      const data = item.data[dataIndex]
      return data ? [{ seriesName: item.name, dataIndex, data }] : []
    }), scene.compatibilityConfig, scene.plot.series, (index) => scene.plot.categories[index]?.label ?? '')
  } }
  const valueLabels = scene.plot.series.flatMap((item) => item.marks.flatMap((mark) => {
    const label = scene.butterflyGeometry.labels[mark.id]
    if (!label) return []
    const info = { elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: item.name, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayColor: mark.style.color, selectionTarget: 'value-label' as const }
    return [{ id: `value-label:${mark.id}`, sourceSeriesName: item.name, type: 'text', z: 50, cursor: 'pointer', info, style: { x: label.x, y: label.y, text: mark.label.text, ...text(mark.label.style), fill: label.inside && mark.label.autoContrast ? contrastText(mark.style.color, 4.5, mark.style.opacity, scene.compatibilityConfig.canvasBackground) : mark.label.style.color, align: label.align, verticalAlign: label.verticalAlign } }]
  }))
  const categoryInfo = (category: typeof scene.plot.categories[number]) => ({ elementId: `category-label:${category.id}`, elementKey: `category-label:y:${category.coordinate}`, sourceSeriesName: '', displayCategory: category.coordinate, displayValue: category.label, selectionTarget: 'category-label' as const, axis: 'y' as const })
  const timeScale = scene.plot.categoryAxis.timeScale
  const inset = scene.plot.categoryAxis.pointInset ?? 0
  const centerLabels = scene.plot.categoryPlacement === 'center' && scene.plot.categoryAxis.labels.visible
    ? timeScale ? timeScale.ticks.map((tick) => ({ id: `calendar-category:${tick.value}:label`, type: 'text', z: 50, silent: true, style: { x: scene.geometry.plot.x + scene.geometry.plot.width / 2, y: scene.geometry.plot.y + scene.geometry.plot.height * (timeScale.min === timeScale.max ? .5 : inset + (1 - 2 * inset) * (tick.value - timeScale.min) / (timeScale.max - timeScale.min)), text: tick.label, ...text(scene.plot.categoryAxis.labels.style), align: 'center', verticalAlign: 'middle' } }))
      : scene.plot.categories.map((category, index) => ({ id: `category-label:${category.id}`, type: 'text', z: 50, cursor: 'pointer', style: { x: scene.butterflyGeometry.categories[index].x + scene.butterflyGeometry.categories[index].width / 2, y: scene.butterflyGeometry.categories[index].y + scene.butterflyGeometry.categories[index].height / 2, text: category.label, ...text(scene.plot.categoryAxis.labels.style), align: 'center', verticalAlign: 'middle' }, info: categoryInfo(category) }))
    : []
  const yAxis = base.yAxis as Record<string, unknown>, axisLabel = yAxis.axisLabel as Record<string, unknown> | undefined
  if (centered && axisLabel) yAxis.axisLabel = { ...axisLabel, show: false }
  if (scene.plot.categoryPlacement !== 'center') yAxis.position = scene.plot.categoryPlacement
  const xAxis = base.xAxis as Record<string, unknown>, valueLabel = xAxis.axisLabel as Record<string, unknown> | undefined
  if (valueLabel) xAxis.axisLabel = { ...valueLabel, formatter: (value: number) => formatHorizontalValue(Math.abs(value), scene.compatibilityConfig, value === 0 ? 'first' : Math.abs(value) === extent ? 'last' : 'middle') }
  const markHits = scene.plot.series.flatMap((item) => item.marks.flatMap((mark) => {
    const rect = scene.butterflyGeometry.marks[mark.id], label = scene.butterflyGeometry.labels[mark.id]
    if (!rect) return []
    const info = { elementId: mark.id, elementKey: mark.legacyKey, sourceSeriesName: item.name, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayColor: mark.style.color }
    const left = label?.align === 'right' ? label.x - label.width : label?.align === 'center' ? label.x - label.width / 2 : label?.x
    return [{ rect, info: { ...info, selectionMode: 'series-first' as const } }, ...(label ? [{ rect: { x: left!, y: label.y - label.height / 2, width: label.width, height: label.height }, info: { ...info, selectionTarget: 'value-label' as const } }] : [])]
  }))
  const categoryHits = scene.plot.categories.flatMap((category, index) => {
    const rect = scene.plot.categoryPlacement === 'center' ? scene.butterflyGeometry.categories[index] : scene.geometry.elements[`category-label:${category.id}`]
    return rect && rect.width > 0 ? [{ rect, info: categoryInfo(category) }] : []
  })
  const nativeSelectionHits = [...markHits, ...categoryHits]
  const nativeCategoryLayouts = scene.plot.categoryPlacement === 'center' ? scene.plot.categories.map((category, index) => { const rect = scene.butterflyGeometry.categories[index]; return { axis: 'y' as const, category: category.coordinate, left: rect.x + 8, top: rect.y, width: Math.max(1, rect.width - 16), size: scene.plot.categoryAxis.labels.style.size, rotation: 0, style: { ...scene.plot.categoryAxis.labels.style, align: 'center' as const } } }) : []
  const totals = (scene.plot.totals ?? []).flatMap((total) => {
    if (total.value > scene.plot.valueDomain.max) return []
    const rects = scene.plot.series.filter((series) => series.side === total.side).flatMap((series) => { const rect = scene.butterflyGeometry.marks[series.marks[total.categoryIndex]?.id]; return rect ? [rect] : [] })
    if (!rects.length) return []
    const left = total.side === 'left'
    const anchor = { x: left ? Math.min(...rects.map((rect) => rect.x)) - 6 : Math.max(...rects.map((rect) => rect.x + rect.width)) + 6, y: rects[0].y + rects[0].height / 2, align: left ? 'right' : 'left', verticalAlign: 'middle' }
    const fitted = containStyledValueLabel(anchor, total.displayValue, scene.compatibilityConfig.valueText, scene.geometry.plot)
    return [{ id: `butterfly-total:${total.side}:${total.categoryIndex}`, type: 'text', silent: true, z: 50, style: { ...text(scene.compatibilityConfig.valueText), text: total.displayValue, ...fitted } }]
  })
  const graphics = [...((base.graphic as Array<{ id?: string }>) ?? []).filter((item) => !item.id?.startsWith('direct-guide-line:')), ...centerLabels, ...valueLabels, ...directLabels, ...totals]
  if (!centered) return { ...base, nativeSelectionHits, nativeCategoryLayouts, xAxis, yAxis, series, tooltip, graphic: graphics }
  const plot = scene.geometry.plot, half = (plot.width - scene.butterflyGeometry.centerGap) / 2, extent = scene.plot.valueDomain.max
  const centerMask = { id: 'butterfly-center-mask', type: 'rect', silent: true, z: 2, shape: { x: plot.x + half, y: plot.y, width: scene.butterflyGeometry.centerGap, height: plot.height }, style: { fill: scene.document.canvas.background } }
  const grids = [{ left: plot.x, top: plot.y, width: half, height: plot.height, containLabel: false, outerBoundsMode: 'none' }, { left: plot.x + half + scene.butterflyGeometry.centerGap, top: plot.y, width: half, height: plot.height, containLabel: false, outerBoundsMode: 'none' }]
  const leftAxis = { ...xAxis, gridIndex: 0, min: 0, max: extent, inverse: true }, rightAxis = { ...xAxis, gridIndex: 1, min: 0, max: extent, inverse: false }
  const leftCategory = { ...yAxis, gridIndex: 0, position: 'right', axisLine: { ...((yAxis.axisLine as object) ?? {}), show: false } }, rightCategory = { ...yAxis, gridIndex: 1, position: 'left', axisLine: { ...((yAxis.axisLine as object) ?? {}), show: false } }
  return { ...base, nativeSelectionHits, nativeCategoryLayouts, grid: grids, xAxis: [leftAxis, rightAxis], yAxis: [leftCategory, rightCategory], series, tooltip, graphic: [centerMask, ...graphics] }
}
