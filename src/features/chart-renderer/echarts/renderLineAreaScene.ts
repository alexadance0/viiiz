import { lastNumericTick, numericEdgeTicks } from '../../chart-layout/axisTicks'
import { axisAffixHalo } from './axisAffixHalo'
import { renderExtendedZeroLine, zeroLineGutters } from './renderZeroLine'
import { seriesTooltip } from './chartTooltip'
import { horizontalLegendLayout, legendBoxOptions, legendLabelText, legendMarkerWidth } from '../../chart-layout/legendLayout'
import { renderTimeAxis } from './renderTimeAxis'
import { axisAffixApplies, formatXAxisNumber, formatYAxisNumber } from '../../../core/numberFormat'
import { valueLabelAlignment } from '../../../core/chartLabels'
import { missingCalendarPeriod } from '../../../core/chartDateAxis'
import { measureTextWidth, wrapMeasuredText } from '../../../core/textMetrics'
import type { ChartTextStyle } from '../../../core/types'
import type { AreaSeriesScene, CartesianAreaPlotScene, CartesianLinePlotScene, CartesianPointScene, LineSeriesScene, NativeChartScene, ResolvedSceneGeometry, SmoothingLayerScene } from '../../../entities/chart/model/ChartScene'
import type { ResolvedReservation } from '../../chart-layout/reservations'
import { rotatedSize, type Rect } from '../../chart-layout/geometry'
import type { CategoricalLegendItem } from '../../chart-layout/guides/types'
import { horizontalCategoryLabelPlacement, gridLabelTicks, labelsAboveGrid, verticalAxisLabelPlacement, reservedAxisLabelGap } from '../../chart-layout/axisLabelPlacement'
import { categoryAxisFraction } from '../../chart-layout/axisLayout'
import { layoutPointValueLabels } from '../../chart-layout/pointValueLabels'
import { layoutText } from '../../chart-layout/textLayout'
import { layoutColorScale } from '../../chart-layout/guides/colorScale'
import { renderColorScale } from './renderColorScale'
import { lineColorGradient } from './lineColorGradient'

type PointPlot = CartesianLinePlotScene | CartesianAreaPlotScene
export type ResolvedPointScene = NativeChartScene & { plot: PointPlot; geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedReservation[] }
export type ResolvedCartesianPointRenderModel = Omit<ResolvedPointScene, 'plot'> & {
  plot: {
    mode: 'line' | 'area'
    stacking: 'none' | 'stacked' | 'normalized'
    categoryPlacement: PointPlot['categoryPlacement']
    categories: PointPlot['categories']
    categoryLabelPlan: PointPlot['categoryLabelPlan']
    dateAxis?: PointPlot['dateAxis']
    categoryAxis: PointPlot['categoryAxis']
    valueAxis: PointPlot['valueAxis']
    valueDomain: PointPlot['valueDomain']
    valueAxisInverse?: boolean
    colorGradient?: CartesianLinePlotScene['colorGradient']
    series: Array<LineSeriesScene | AreaSeriesScene | SmoothingLayerScene>
  }
}
const textStyle = (style: ChartTextStyle) => ({ color: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: style.align })
const graphicTextStyle = (style: ChartTextStyle) => { const { color, ...rest } = textStyle(style); return { ...rest, fill: color } }
const stacking = (plot: ResolvedCartesianPointRenderModel['plot']) => plot.stacking
const interpolationOption = (value: PointPlot['series'][number]['interpolation'], rank = false) => ({ smooth: value === 'spline' ? .45 : false, smoothMonotone: value === 'spline' && rank ? 'x' : undefined, step: value === 'step-start' ? 'start' : value === 'step-end' ? 'end' : undefined })
export const categoryCoordinate = (scene: ResolvedCartesianPointRenderModel, index: number) => scene.plot.dateAxis ? Number(scene.plot.categories[index]?.value) : scene.plot.categoryAxis.pointInset ? index : scene.plot.categories[index]?.coordinate
const pointValue = (scene: ResolvedCartesianPointRenderModel, index: number, value: number | null) => scene.plot.dateAxis || scene.plot.categoryAxis.pointInset ? [categoryCoordinate(scene, index), value] : value

function withCalendarGaps<T extends { value: unknown }>(scene: ResolvedCartesianPointRenderModel, series: ResolvedCartesianPointRenderModel['plot']['series'][number], data: T[]) {
  const independent = scene.plot.mode !== 'area' || scene.plot.stacking === 'none' || series.reference
  const entries = data.flatMap((datum, index) => independent && series.points[index]?.absent ? [] : [{ datum, index }])
  const points = entries.flatMap(({ datum, index }, position): Array<T | { value: [number, null] }> => {
    const previous = entries[position - 1]?.index
    const gap = previous != null && series.missing === 'gap' && scene.plot.dateAxis ? missingCalendarPeriod(scene.plot.categories[previous]?.value, scene.plot.categories[index]?.value, series.frequency ?? scene.plot.dateAxis.frequency) : null
    return gap ? [{ value: [+gap, null] }, datum] : [datum]
  })
  const axis = scene.plot.dateAxis
  if (!axis || !scene.compatibilityConfig.xAxisMin && !scene.compatibilityConfig.xAxisMax) return points
  if (series.interpolation === 'spline') return points
  const coordinate = (point: typeof points[number]) => point.value as [number, number | null]
  const visible = points.filter((point) => coordinate(point)[0] >= axis.min && coordinate(point)[0] <= axis.max)
  const boundary = (edge: number) => {
    const left = points.findLastIndex((point) => coordinate(point)[0] < edge && coordinate(point)[1] != null)
    const right = points.findIndex((point) => coordinate(point)[0] > edge && coordinate(point)[1] != null)
    if (left < 0 || right < 0 || left >= right || points.some((point) => coordinate(point)[0] === edge && coordinate(point)[1] != null)) return []
    if (series.missing !== 'connect' && points.slice(left + 1, right).some((point) => coordinate(point)[1] == null)) return []
    const [x1, y1] = coordinate(points[left]), [x2, y2] = coordinate(points[right])
    const value = series.interpolation === 'step-start' ? y2! : series.interpolation === 'step-end' ? y1! : y1! + (y2! - y1!) * (edge - x1) / (x2 - x1)
    return [{ value: [edge, value] as [number, number], symbol: 'none', symbolSize: 0, tooltip: { show: false }, label: { show: false } }]
  }
  return [...boundary(axis.min), ...visible, ...(axis.max === axis.min ? [] : boundary(axis.max))]
}

function categoricalLegendGraphics(items: CategoricalLegendItem[], rail: Rect | undefined, config: ResolvedCartesianPointRenderModel['compatibilityConfig']) {
  if (!rail) return []
  const visible = items.filter((item) => item.visible)
  const horizontal = config.legendPosition !== 'left' && config.legendPosition !== 'right'
  const marker = config.legendMarker ?? 'auto'
  const markerWidth = legendMarkerWidth(marker, true)
  const positions = horizontal ? horizontalLegendLayout(visible.map((item) => item.label), config.legendText, rail.width, markerWidth).items : []
  const lineHeight = Math.round(config.legendText.size * config.legendText.lineHeight / 100)
  let nextY = rail.y
  return visible.map((item, index) => {
    const position = positions[index]
    const label = position?.text ?? legendLabelText(item.label, config.legendText, rail, config.legendPosition)
    const height = position?.height ?? lineHeight * label.split('\n').length
    const currentX = rail.x + (position?.x ?? 0), currentY = position ? rail.y + position.y : nextY
    nextY += height + 18
    const center = height / 2
    const markerGraphic = marker === 'circle'
      ? { type: 'circle', shape: { cx: markerWidth / 2, cy: center, r: 5 }, style: { fill: item.color } }
      : marker === 'diamond'
      ? { type: 'polygon', shape: { points: [[markerWidth / 2, center - 5], [markerWidth / 2 + 5, center], [markerWidth / 2, center + 5], [markerWidth / 2 - 5, center]] }, style: { fill: item.color } }
      : marker === 'triangle'
      ? { type: 'polygon', shape: { points: [[markerWidth / 2, center - 5], [markerWidth / 2 + 5, center + 5], [markerWidth / 2 - 5, center + 5]] }, style: { fill: item.color } }
      : marker === 'square'
      ? { type: 'rect', shape: { x: markerWidth / 2 - 5, y: center - 5, width: 10, height: 10 }, style: { fill: item.color } }
      : { type: 'line', shape: { x1: 0, y1: center, x2: markerWidth, y2: center }, style: { stroke: item.color, lineWidth: 3 } }
    return { id: `categorical-legend:${item.id}`, type: 'group', x: currentX, y: currentY, silent: true, children: [markerGraphic, { type: 'text', x: position?.textX ?? markerWidth + 10, y: center, style: { text: label, ...graphicTextStyle(config.legendText), ...(config.legendLabelColorByCategory ? { fill: item.color } : {}), align: 'left', verticalAlign: 'middle' } }] }
  })
}

// Point categories at the edges may use the label rail, without moving the grid.
function usesEdgeCategoryLabels({ plot, compatibilityConfig: config }: ResolvedCartesianPointRenderModel) {
  return plot.categoryPlacement !== 'band' && plot.categoryAxis.labels.visible && config.xAxisLabelOverflow !== 'truncate'
    && !plot.dateAxis && (config.kind === 'bump' || plot.categories.every((category) => typeof category.value === 'string'))
}
function edgeCategoryLabels(scene: ResolvedCartesianPointRenderModel) {
  if (!usesEdgeCategoryLabels(scene)) return []
  const { categories, categoryAxis: axis } = scene.plot
  const { plot, content } = scene.geometry
  const top = axis.placement.kind === 'side' && axis.placement.side === 'top'
  const indices = [...new Set([0, categories.length - 1])].filter((index) => index >= 0)
  const interval = scene.plot.categoryLabelPlan.interval
  return indices.flatMap((index) => {
    if (typeof interval === 'number' && index % (interval + 1) || typeof interval === 'function' && !interval(index)) return []
    const category = categories[index]
    if (typeof category.value === 'number' && usesXAxisEdgeOverlay(scene.compatibilityConfig)
      && axisAffixApplies(scene.compatibilityConfig.xAxisAffixScope, index === 0 ? 'first' : 'last')) return []
    const width = Math.max(...category.label.split('\n').map((line) => measureTextWidth(line, axis.labels.style.size, axis.labels.style.fontFamily, axis.labels.style.weight)))
    const rotation = scene.plot.categoryLabelPlan.rotation
    const height = category.label.split('\n').length * Math.round(axis.labels.style.size * axis.labels.style.lineHeight / 100)
    const bounds = rotatedSize({ width, height }, rotation)
    const center = plot.x + plot.width * categoryAxisFraction(categories, axis, index, scene.plot.categoryPlacement)
    const x = Math.max(content.x + bounds.width / 2, Math.min(center, content.x + content.width - bounds.width / 2))
    const info = { elementKey: `category-label:x:${category.coordinate}`, sourceSeriesName: '', displayCategory: category.coordinate, displayValue: category.label, selectionTarget: 'category-label' as const, selectionMode: 'axis-label' as const, axis: 'x' as const }
    const y = top ? plot.y - axis.labels.gap - bounds.height / 2 : plot.y + plot.height + axis.labels.gap + bounds.height / 2
    const angle = rotation * Math.PI / 180
    return [{ rect: { x: x - bounds.width / 2, y: y - bounds.height / 2, width: bounds.width, height: bounds.height }, layout: { axis: 'x' as const, category: category.coordinate, left: x - height / 2 * Math.sin(angle) - width / 2, top: y - height / 2 * Math.cos(angle), width, size: axis.labels.style.size, rotation: -rotation, style: { ...axis.labels.style, align: 'center' as const } }, info, graphic: { id: `category-edge:${category.id}`, type: 'text', x, y, rotation: angle, z: 30, cursor: 'pointer', info, style: { text: category.label, ...graphicTextStyle(axis.labels.style), align: 'center', verticalAlign: 'middle' } } }]
  })
}

function categoryAxis(scene: ResolvedCartesianPointRenderModel) {
  const config = scene.compatibilityConfig, axis = scene.plot.categoryAxis
  const side = axis.placement.kind === 'side' ? axis.placement.side : undefined
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const interval = scene.plot.categoryLabelPlan.interval
  const nameGap = (axis.ticks.visible ? axis.ticks.length : 0) + (axis.labels.visible ? axis.labels.gap + axis.labels.size : 0) + (axis.title?.gap ?? 0)
  const slot = scene.geometry.plot.width / Math.max(1, scene.plot.categories.length - 1)
  if (axis.timeScale) return renderTimeAxis({ ...axis, labels: { ...axis.labels, rotation: scene.plot.categoryLabelPlan.rotation } }, config, scene.geometry.plot, scene.geometry.axes.category)
  const edgeLabels = usesEdgeCategoryLabels(scene)
  // A value axis allows a small pixel inset; category boundaryGap adds half a whole category.
  const inset = axis.pointInset ?? 0
  const left = axis.pointInsetStart ?? inset, right = axis.pointInsetEnd ?? inset
  const span = Math.max(1, scene.plot.categories.length - 1) / (1 - left - right)
  const extent = scene.plot.categories.length === 1 ? { min: -.5, max: .5 } : { min: -span * left, max: scene.plot.categories.length - 1 + span * right }
  const ticks = inset ? scene.plot.categories.flatMap((_category, index) => typeof interval === 'number' && index % (interval + 1) || typeof interval === 'function' && !interval(index) ? [] : [index]) : undefined
  const edgeAffixes = usesXAxisEdgeOverlay(config)
  const firstNumeric = edgeAffixes ? scene.plot.categories.findIndex((category) => typeof category.value === 'number') : -1
  const lastNumeric = edgeAffixes ? scene.plot.categories.findLastIndex((category) => typeof category.value === 'number') : -1
  return {
    ...(inset ? { type: 'value', ...extent } : { type: 'category' }),
    boundaryGap: inset ? [0, 0] : scene.plot.categoryPlacement === 'band', position: side, data: scene.plot.categories.map((category) => category.coordinate), triggerEvent: true,
    ...(inset ? { axisPointer: { snap: true } } : {}),
    name: axis.title?.visible ? axis.title.text : '', nameLocation: 'middle', nameGap, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle }, axisTick: { show: axis.ticks.visible, customValues: ticks, inside: false, alignWithLabel: true, interval, length: axis.ticks.length, lineStyle },
    axisLabel: { show: axis.labels.visible, customValues: ticks, inside: false, margin: axis.labels.gap, rotate: scene.plot.categoryLabelPlan.rotation, interval, hideOverlap: scene.plot.categoryLabelPlan.hideOverlap, showMinLabel: true, showMaxLabel: scene.plot.categoryLabelPlan.showMaxLabel, width: !scene.plot.categoryLabelPlan.rotation && config.xAxisLabelOverflow === 'truncate' ? Math.max(20, slot - 8) : undefined, overflow: config.xAxisLabelOverflow === 'truncate' ? 'truncate' : undefined, formatter: (_value: string | number, ordinal: number) => { const index = inset ? Number(_value) : ordinal; const position = index === firstNumeric ? 'first' : index === lastNumeric ? 'last' : 'middle'; if (edgeLabels && (index === 0 || index === scene.plot.categories.length - 1)) return ''; const label = scene.plot.categories[index]?.label ?? ''; const categoryText = config.xAxisLabelOverflow === 'wrap' && !scene.plot.categoryLabelPlan.rotation ? wrapMeasuredText(label, axis.labels.style.size, Math.max(20, slot - 8), axis.labels.style.fontFamily, axis.labels.style.weight, false).text : label; return edgeAffixes && typeof scene.plot.categories[index]?.value === 'number' && axisAffixApplies(config.xAxisAffixScope, position) ? '' : categoryText }, ...textStyle(axis.labels.style), ...horizontalCategoryLabelPlacement(side as 'top' | 'bottom' | undefined, scene.plot.categoryLabelPlan.rotation), fontSize: scene.plot.categoryLabelPlan.fontSize },
    splitLine: { show: config.showVerticalGrid, customValues: ticks, interval, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } },
  }
}

function valueAxis(scene: ResolvedCartesianPointRenderModel) {
  const config = scene.compatibilityConfig, axis = scene.plot.valueAxis
  const side = axis.placement.kind === 'side' ? axis.placement.side : undefined
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const nameGap = (axis.ticks.visible ? axis.ticks.length : 0) + (axis.labels.visible ? axis.labels.gap + axis.labels.size : 0) + (axis.title?.gap ?? 0)
  const normalized = stacking(scene.plot) === 'normalized'
  const { min, max, step } = scene.plot.valueDomain
  const lastTick = lastNumericTick(min, max, config.yAxisScaleType === 'log' ? undefined : step)
  return {
    inverse: scene.plot.valueAxisInverse,
    type: config.yAxisScaleType === 'log' ? 'log' : 'value', logBase: config.yAxisScaleType === 'log' ? 10 : undefined, position: side, min: scene.plot.valueDomain.min, max: scene.plot.valueDomain.max, interval: config.yAxisScaleType === 'log' ? undefined : scene.plot.valueDomain.step,
    name: '', nameLocation: 'middle', nameGap, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined, triggerEvent: true,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle }, axisTick: gridLabelTicks(axis, config, lineStyle),
    axisLabel: { show: axis.labels.visible, inside: false, formatter: (value: number) => { const position = Math.abs(value - min) < 1e-9 ? lastTick === min && config.yAxisAffixScope === 'last' ? 'last' : 'first' : Math.abs(value - lastTick) < 1e-9 ? 'last' : 'middle'; return (usesYAxisEdgeOverlay(config) && axisAffixApplies(config.yAxisAffixScope, position)) ? '' : formatYAxisNumber(value, config, position) }, ...textStyle(axis.labels.style), ...verticalAxisLabelPlacement(side as 'left' | 'right' | undefined, axis.labels.size, reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes.value), axis.ticks.visible ? axis.ticks.length : 0, 'outer'), ...labelsAboveGrid(axis) },
    splitLine: { show: config.showHorizontalGrid, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } }, normalized,
  }
}

const usesYAxisEdgeOverlay = (config: ResolvedCartesianPointRenderModel['compatibilityConfig']) => config.valueAxisLabelPlacement !== 'above-grid' && (config.showYAxisLabels ?? true) && config.yAxisAffixScope != null && config.yAxisAffixScope !== 'all' && Boolean(config.numberPrefix || config.numberSuffix)
const usesXAxisEdgeOverlay = (config: ResolvedCartesianPointRenderModel['compatibilityConfig']) => (config.showXAxisLabels ?? true) && config.xAxisAffixScope != null && config.xAxisAffixScope !== 'all' && Boolean(config.xAxisNumberPrefix || config.xAxisNumberSuffix)

function axisAffixSeries(scene: ResolvedCartesianPointRenderModel) {
  const config = scene.compatibilityConfig
  const yStyle = config.yAxisLabelText ?? config.axisLabelText
  const { min, max, step } = scene.plot.valueDomain
  const lastTick = lastNumericTick(min, max, config.yAxisScaleType === 'log' ? undefined : step)
  const yPositions = numericEdgeTicks(min, lastTick, config.yAxisAffixScope)
  const ySeries = usesYAxisEdgeOverlay(config) ? [{
    name: '__y-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100,
    data: yPositions.map(([position, value]) => [0, value, position === 'first' ? 0 : 1]),
    renderItem: (params: { coordSys: { x: number; width: number } }, api: { value(index: number): number; coord(value: [number, number]): [number, number] }) => {
      const value = Number(api.value(1)), position = api.value(2) === 0 ? 'first' : 'last'
      const bare = formatYAxisNumber(value, { ...config, numberPrefix: '', numberSuffix: '', yAxisAffixScope: 'all' })
      const label = formatYAxisNumber(value, config, position)
      const prefix = config.numberPrefix && label.startsWith(config.numberPrefix) ? config.numberPrefix : ''
      const bareWidth = measureTextWidth(bare, yStyle.size, yStyle.fontFamily, yStyle.weight) + measureTextWidth(prefix, yStyle.size, yStyle.fontFamily, yStyle.weight)
      const left = config.yAxisPosition === 'left'
      const edge = left ? params.coordSys.x - (config.yAxisLabelGap ?? 8) : params.coordSys.x + params.coordSys.width + (config.yAxisLabelGap ?? 8)
      return axisAffixHalo({ x: left ? edge - bareWidth : edge + bareWidth, y: api.coord([0, value])[1], text: label, ...graphicTextStyle(yStyle), align: left ? 'left' : 'right', verticalAlign: 'middle' }, config.canvasBackground)
    },
  }] : []
  const numeric = scene.plot.categories.flatMap((category) => typeof category.value === 'number' ? [category] : [])
  const edges = numeric.length ? [{ category: numeric[0], position: 'first' as const }, { category: numeric.at(-1)!, position: 'last' as const }] : []
  const xStyle = config.xAxisLabelText ?? config.axisLabelText
  const xSeries = usesXAxisEdgeOverlay(config) && edges.length ? [{
    name: '__x-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100,
    data: edges.filter((edge) => axisAffixApplies(config.xAxisAffixScope, edge.position)).map((edge) => [categoryCoordinate(scene, scene.plot.categories.indexOf(edge.category)), scene.plot.valueDomain.min, edge.category.value, edge.position === 'first' ? 0 : 1]),
    renderItem: (params: { coordSys: { y: number; height: number } }, api: { value(index: number): unknown; coord(value: unknown[]): [number, number] }) => {
      const value = Number(api.value(2)), first = api.value(3) === 0, top = config.xAxisPosition === 'top'
      return axisAffixHalo({ x: api.coord([api.value(0), api.value(1)])[0], y: top ? params.coordSys.y - (config.xAxisLabelGap ?? 8) : params.coordSys.y + params.coordSys.height + (config.xAxisLabelGap ?? 8), text: formatXAxisNumber(value, config, first ? 'first' : 'last'), ...graphicTextStyle(xStyle), align: first ? 'left' : 'right', verticalAlign: top ? 'bottom' : 'top' }, config.canvasBackground)
    },
  }] : []
  return [...ySeries, ...xSeries]
}

function segmentSeries(scene: ResolvedCartesianPointRenderModel, gradients: Map<string, ReturnType<typeof lineColorGradient>>) {
  if (scene.plot.mode !== 'line') return []
  return scene.plot.series.flatMap((series) => !('segments' in series) ? [] : series.segments.filter((segment) => series.missing !== 'gap' || !missingCalendarPeriod(scene.plot.categories[segment.fromIndex]?.value, scene.plot.categories[segment.toIndex]?.value, series.frequency ?? scene.plot.dateAxis?.frequency)).flatMap((segment) => {
    const from = series.points[segment.fromIndex], to = series.points[segment.toIndex]
    const axis = scene.plot.dateAxis
    let x1 = Number(categoryCoordinate(scene, from.categoryIndex)), x2 = Number(categoryCoordinate(scene, to.categoryIndex))
    let y1 = from.value!, y2 = to.value!
    if (axis && (scene.compatibilityConfig.xAxisMin || scene.compatibilityConfig.xAxisMax)) {
      if (x2 < axis.min || x1 > axis.max || x2 <= x1) return []
      const valueAt = (x: number) => series.interpolation === 'step-start' ? y2 : series.interpolation === 'step-end' ? y1 : y1 + (y2 - y1) * (x - x1) / (x2 - x1)
      const start = Math.max(x1, axis.min), end = Math.min(x2, axis.max), startValue = start === x1 ? y1 : valueAt(start), endValue = end === x2 ? y2 : valueAt(end)
      x1 = start; x2 = end; y1 = startValue; y2 = endValue
    }
    const data = axis ? [[x1, y1], [x2, y2]] : [from, to].map((point) => [categoryCoordinate(scene, point.categoryIndex), point.value])
    return [{
    id: segment.id, name: series.name, segmentOf: series.name, segmentKey: series.points[segment.toIndex].legacyKey, type: 'line', symbol: 'none', silent: true, animation: false, tooltip: { show: false }, z: 40,
    ...interpolationOption(series.interpolation, scene.plot.valueAxisInverse), lineStyle: { ...segment.stroke, color: gradients.get(series.id) ?? segment.stroke.color },
    data: data.concat([null]),
  }]}))
}

export function renderCartesianPointBase(scene: ResolvedCartesianPointRenderModel): Record<string, unknown> {
  const zeroLine = renderExtendedZeroLine(scene.compatibilityConfig, scene.plot.valueDomain, zeroLineGutters(scene.plot.valueAxis))
  const config = scene.compatibilityConfig
  const gradients = new Map(scene.plot.colorGradient ? scene.plot.series.flatMap((item) =>
    'segments' in item ? [[item.id, lineColorGradient(scene, item)] as const] : []) : [])
  const legendGuide = scene.guides.find((guide) => guide.kind === 'categorical-legend')
  // Grouped entries have no corresponding ECharts series. Lay out the entire legend together.
  const hasGroupedLegend = legendGuide?.items.some((item) => item.target.kind === 'group')
  const directGuide = scene.guides.find((guide) => guide.kind === 'direct-series')
  const directItems = new Map(directGuide?.items.map((item) => [item.seriesId, item]) ?? [])
  const seriesNames = new Map(scene.plot.series.map((item) => [item.id, item.name]))
  const legendItems = legendGuide?.items.flatMap((item) => {
    if (hasGroupedLegend || !item.visible || item.target.kind === 'group') return []
    const targetId = item.target.kind === 'series' ? item.target.seriesId : item.target.layerId
    return [{ ...item, rendererName: seriesNames.get(targetId) ?? targetId }]
  }) ?? []
  const legendLabels = new Map(legendItems.map((item) => [item.rendererName, item.label]))
  const legendMarker = config.legendMarker ?? 'auto'
  const markerWidth = legendMarkerWidth(legendMarker, legendItems.some((item) => item.marker?.kind !== 'point'))
  const legendRail = scene.geometry.reservations['guide:legend']
  const directLeft = directGuide?.side === 'left'
  const pointGuides: Record<string, unknown>[] = []
  const labelMarkerEnabled = (point: CartesianPointScene, name: string) => (config.seriesStyles[name]?.showValueLabelMarkers ?? config.showValueLabelMarkers) !== false && config.elementStyles[point.legacyKey]?.showMarker !== false
  const placements = (() => {
    if (!scene.plot.series.some((series) => series.points.some((point) => point.label.visible && point.value != null))) return new Map<string, { position: string; visible: boolean; distance: number }>()
  const bounds = scene.geometry.plot, domain = scene.plot.valueDomain
  const pixelSeries = scene.plot.series.map((item, seriesIndex) => item.points.map((point, index) => {
    let value = point.value
    if (value != null && scene.plot.mode === 'area' && scene.plot.stacking !== 'none' && !item.reference) value += scene.plot.series.slice(0, seriesIndex).reduce((sum, previous) => {
      const other = previous.reference ? 0 : previous.points[index]?.value ?? 0
      return Math.sign(other) === Math.sign(point.value!) ? sum + other : sum
    }, 0)
    const fraction = value == null ? NaN : config.yAxisScaleType === 'log' ? (Math.log(value) - Math.log(domain.min)) / (Math.log(domain.max) - Math.log(domain.min)) : (value - domain.min) / Math.max(1e-9, domain.max - domain.min)
    return { x: bounds.x + bounds.width * categoryAxisFraction(scene.plot.categories, scene.plot.categoryAxis, index, scene.plot.categoryPlacement), y: bounds.y + bounds.height * (scene.plot.valueAxisInverse ? fraction : 1 - fraction) }
  }))
  const segments = pixelSeries.flatMap((points, seriesIndex) => {
    const valid = points.flatMap((point, index) => Number.isFinite(point.y) ? [index] : [])
    return valid.slice(1).flatMap((index, ordinal): Array<[typeof points[number], typeof points[number]]> => {
      const previous = valid[ordinal]
      const series = scene.plot.series[seriesIndex]
      if (previous + 1 !== index && series.missing !== 'connect') return []
      const a = points[previous], b = points[index]
      if (series.interpolation === 'step-start' || series.interpolation === 'step-end') {
        const corner = series.interpolation === 'step-start' ? { x: a.x, y: b.y } : { x: b.x, y: a.y }
        return [[a, corner], [corner, b]]
      }
      return [[a, b]]
    })
  })
  const annotationBounds = config.annotations.filter((annotation) => !annotation.hidden).map((annotation) => {
    const style = { ...config.valueText, fontFamily: annotation.fontFamily, size: annotation.fontSize, lineHeight: 135 }
    const layout = layoutText({ document: { baseStyle: style, blocks: [{ runs: annotation.fragments.map((fragment) => ({ text: fragment.text, style: { weight: fragment.bold ? 700 : 400, italic: fragment.italic } })) }] }, maxWidth: Math.max(1, annotation.width - 6) })
    return { x: annotation.x - 3, y: annotation.y - 3, width: annotation.width + 6, height: Math.max(annotation.height ?? 0, layout.size.height + 6) + 6 }
  })
  return layoutPointValueLabels(scene.plot.series.flatMap((item, seriesIndex) => item.points.map((point, index) => ({
    id: point.id, ...pixelSeries[seriesIndex][index], text: point.label.text, style: point.label.style, visible: point.value != null && point.label.visible,
    position: point.label.position ?? 'auto', radius: point.marker.visible || labelMarkerEnabled(point, item.name) ? point.marker.size / 2 : 0,
    forced: config.elementStyles[point.legacyKey]?.showLabel === true, hideOverlap: config.seriesStyles[item.name]?.valueLabelHideOverlap,
    previousY: pixelSeries[seriesIndex][index - 1]?.y, nextY: pixelSeries[seriesIndex][index + 1]?.y,
  }))), segments, bounds, config.valueLabelHideOverlap ?? true, annotationBounds)
  })()
  const series = scene.plot.series.map((item, seriesIndex) => {
    const visiblePoint = (point: CartesianPointScene) => point.value != null && (!scene.plot.dateAxis || !(point.category instanceof Date) || +point.category >= scene.plot.dateAxis.min && +point.category <= scene.plot.dateAxis.max)
    const firstIndex = item.points.findIndex(visiblePoint)
    const lastIndex = item.points.findLastIndex(visiblePoint)
    const direct = directItems.get(item.id)
    const showDirect = firstIndex >= 0 && directGuide?.visible && directGuide.placement !== 'inside' && direct?.visible
    const directStyle = direct?.style ?? config.directLabelText ?? config.legendText
    const directIndex = directLeft ? firstIndex : lastIndex
    const directFraction = categoryAxisFraction(scene.plot.categories, scene.plot.categoryAxis, directIndex, scene.plot.categoryPlacement)
    const directInset = scene.geometry.plot.width * Math.max(0, directLeft ? directFraction : 1 - directFraction)
    const directWidth = Math.max(1, (scene.geometry.reservations['guide:direct-series']?.width ?? 120) + directInset - (config.directLabelGap ?? 14))
    const name = config.kind === 'bump' ? direct?.label ?? item.name : wrapMeasuredText(direct?.label ?? item.name, directStyle.size, directWidth, directStyle.fontFamily, directStyle.weight, false).text
    const note = config.kind === 'bump' ? direct?.note ?? '' : direct?.note ? wrapMeasuredText(direct.note, Math.max(8, directStyle.size - 2), directWidth, directStyle.fontFamily, directStyle.weight, false).text : ''
    const directText = `{name|${name}}${note ? `\n{note|${note}}` : ''}`
    const directRail = scene.geometry.reservations['guide:direct-series']
    const endpointIndex = directLeft ? firstIndex : lastIndex
    const fraction = categoryAxisFraction(scene.plot.categories, scene.plot.categoryAxis, endpointIndex, scene.plot.categoryPlacement)
    const endpointX = scene.geometry.plot.x + scene.geometry.plot.width * fraction
    const distance = directGuide?.placement === 'outside-axis' && directRail
      ? Math.max(0, directLeft ? endpointX - directRail.x - directRail.width : directRail.x - endpointX) + (config.directLabelGap ?? 14)
      : config.directLabelGap ?? 14
    const directLabelAt = (side: 'left' | 'right') => {
      const point = item.points[side === 'left' ? firstIndex : lastIndex]
      const placement = point && placements.get(point.id)
      const lateral = point && point.value != null && point.label.visible && point.label.text.trim() && placement?.visible !== false && (placement?.position ?? point.label.position) === side
      const width = lateral ? Math.max(...point.label.text.split('\n').map((line) => measureTextWidth(line, point.label.style.size, point.label.style.fontFamily, point.label.style.weight))) : 0
      const labelDistance = lateral ? Math.max(distance, width + (placement?.distance ?? 5) + 6) : distance
      return { show: true, distance: labelDistance, formatter: config.kind === 'bump' ? `${name}${note ? `\n${note}` : ''}` : directText, verticalAlign: 'middle', ...textStyle(directStyle), rich: config.kind === 'bump' ? undefined : { name: textStyle(directStyle), note: { ...textStyle(directStyle), fontSize: Math.max(8, directStyle.size - 2), opacity: .75 } } }
    }
    const directLabel = directLabelAt(directLeft ? 'left' : 'right')
    const area = scene.plot.mode === 'area' && !item.reference
    const endLabel = showDirect && !area && !directLeft && firstIndex === 0 && lastIndex === item.points.findLastIndex((point) => point.value != null) && config.kind !== 'bump' ? directLabel : undefined
    const endLabelState = { endLabel: endLabel ?? { show: false } }
    const defaultZ = 30 + (scene.plot.series.length - seriesIndex) * 10
    // Each area keeps its fill and outline together below the next area.
    const z = item.reference ? 900 : area ? 30 + seriesIndex / scene.plot.series.length : item.presentation?.emphasis === 'accent' ? 1000 + (item.presentation.layerPriority ?? seriesIndex) : defaultZ + (item.presentation?.layerPriority ?? 0)
    return {
      id: item.id, name: item.name, type: 'line', stack: scene.plot.mode === 'area' && scene.plot.stacking !== 'none' && !item.reference ? 'total' : undefined, triggerEvent: true, silent: false, clip: true, z, preserveLayerOrder: area,
      ...interpolationOption(item.interpolation, scene.plot.valueAxisInverse), showSymbol: true, symbol: item.marker.shape, symbolSize: item.marker.size, connectNulls: item.missing === 'connect',
      lineStyle: { ...item.stroke, color: gradients.get(item.id) ?? item.stroke.color, opacity: item.presentation?.opacity ?? item.stroke.opacity }, itemStyle: { color: item.marker.fill, borderColor: item.marker.stroke, borderWidth: item.marker.strokeWidth },
      areaStyle: scene.plot.mode === 'area' && 'fill' in scene.plot.series[seriesIndex] ? scene.plot.series[seriesIndex].fill : undefined, emphasis: { scale: false, ...endLabelState },
      select: endLabelState,
      label: { show: config.showValues, position: config.valueLabelPosition === 'auto' || config.valueLabelPosition == null ? 'top' : config.valueLabelPosition, formatter: (params: { dataIndex?: number }) => params.dataIndex == null ? '' : item.points[params.dataIndex]?.label.text ?? '', ...textStyle(config.valueText), ...valueLabelAlignment(config.valueLabelPosition === 'auto' || config.valueLabelPosition == null ? 'top' : config.valueLabelPosition) },
      markLine: !zeroLine && seriesIndex === 0 && config.showZeroLine && config.yAxisScaleType !== 'log' ? { silent: true, symbol: 'none', data: [{ yAxis: 0 }], lineStyle: { color: config.zeroLineColor, width: config.zeroLineWidth, type: config.zeroLineType }, label: { show: false } } : null,
      // ECharts clips the entering end label against point 0. A leading gap has
      // no y coordinate, so anchor this label to the last valid datum instead.
      ...endLabelState,
      directLabelAnchor: endLabel ? [categoryCoordinate(scene, lastIndex), item.points[lastIndex].value] : undefined,
      labelLine: showDirect ? { show: false } : undefined,
      labelLayout: { hideOverlap: false },
      data: withCalendarGaps(scene, item, item.points.map((point, index) => {
        const placement = placements.get(point.id)
        const resolvedLabelPosition = placement?.position ?? (point.label.position === 'auto' ? 'top' : point.label.position)
        const inRange = !scene.plot.dateAxis || !(point.category instanceof Date) || +point.category >= scene.plot.dateAxis.min && +point.category <= scene.plot.dateAxis.max
        const showLabel = inRange && point.value != null && Number.isFinite(point.value) && point.label.visible && placement?.visible !== false
        const showMarker = inRange && (point.marker.visible || showLabel && Boolean(point.label.text.trim()) && labelMarkerEnabled(point, item.name))
        const pointLabel = { show: showLabel, formatter: point.label.text, position: resolvedLabelPosition, distance: Math.max(3, (placement?.distance ?? 5) - (showMarker ? point.marker.size / 2 : 0)), ...textStyle(point.label.style), ...valueLabelAlignment(resolvedLabelPosition) }
        const directSides: Array<'left' | 'right'> = []
        if (showDirect && index === firstIndex && (directLeft || config.kind === 'bump' && config.bumpShowStartLabels)) directSides.push('left')
        if (showDirect && index === lastIndex && !directLeft && !endLabel) directSides.push('right')
        for (const side of directSides) {
          let anchor = point.value
          if (area && point.value != null) {
            const { min, max } = scene.plot.valueDomain
            const clamp = (value: number) => Math.max(min, Math.min(max, value))
            const base = scene.plot.stacking === 'none' ? 0 : scene.plot.series.slice(0, seriesIndex).reduce((sum, series) => {
              const value = series.points[index]?.value ?? 0
              return Math.sign(value) === Math.sign(point.value!) ? sum + value : sum
            }, 0)
            const lower = clamp(base), upper = clamp(base + point.value)
            anchor = config.yAxisScaleType === 'log' ? Math.sqrt(lower * upper) : (lower + upper) / 2
          }
          pointGuides.push({
            name: `__point-direct-label:${item.name}:${index}:${side}`, segmentOf: item.name, type: 'line', showSymbol: true, symbolSize: 0, lineStyle: { opacity: 0 }, z: 50, clip: false, tooltip: { show: false },
            directLabelAnchor: [categoryCoordinate(scene, index), anchor],
            directLabelSide: config.kind === 'bump' ? side : undefined,
            labelLayout: config.kind === 'bump' ? undefined : { hideOverlap: false, moveOverlap: 'shiftY' },
            data: [{ value: [categoryCoordinate(scene, index), anchor], elementId: point.id, elementKey: point.legacyKey, sourceSeriesName: item.name, directLegendLabel: true, selectionTarget: 'guide',
              label: { ...directLabelAt(side), position: side, align: side === 'right' ? 'left' : 'right' }, emphasis: { label: directLabelAt(side) } }],
        })
        }
        return {
          id: point.id, value: pointValue(scene, index, point.value), name: scene.plot.categories[index]?.coordinate, elementId: point.id, datumId: point.datumId, seriesId: point.seriesId, elementKey: point.legacyKey, sourceSeriesName: item.name, displayValue: point.displayValue, displayCategory: point.displayCategory, displayColor: point.displayColor ?? item.color,
          symbol: point.marker.shape, symbolSize: showMarker ? point.marker.size : 0, itemStyle: { color: point.marker.fill, borderColor: point.marker.stroke, borderWidth: point.marker.strokeWidth, opacity: point.marker.opacity ?? 1 }, label: pointLabel, emphasis: { label: pointLabel },
        }
      })),
    }
  })
  const hits = scene.plot.series.map((item) => ({ name: `__hit__:${item.name}`, interactionLayer: 'hit', type: 'line', triggerEvent: true, ...interpolationOption(item.interpolation, scene.plot.valueAxisInverse), symbol: 'circle', symbolSize: Math.max(32, item.marker.size), connectNulls: item.missing === 'connect', lineStyle: { color: 'rgba(0,0,0,0)', width: 24, opacity: 0 }, itemStyle: { opacity: 0 }, tooltip: { show: false }, silent: false, z: 100, data: withCalendarGaps(scene, item, item.points.map((point) => ({ id: point.id, value: pointValue(scene, point.categoryIndex, point.value), symbolSize: scene.plot.dateAxis && point.category instanceof Date && (+point.category < scene.plot.dateAxis.min || +point.category > scene.plot.dateAxis.max) ? 0 : undefined, name: scene.plot.categories[point.categoryIndex]?.coordinate, elementId: point.id, datumId: point.datumId, seriesId: point.seriesId, elementKey: point.legacyKey, sourceSeriesName: item.name, displayValue: point.displayValue, displayCategory: point.displayCategory, displayColor: item.color }))) }))
  const plot = scene.geometry.plot, canvas = scene.geometry.canvas
  const colorScale = scene.guides.find((guide) => guide.kind === 'color-scale')
  const scaleRail = colorScale && scene.geometry.reservations[`guide:${colorScale.id}`]
  const colorScaleGraphics = renderColorScale(colorScale, colorScale && scaleRail ? layoutColorScale(colorScale, plot, scaleRail, config) : undefined, config)
  const title = scene.frameElements.find((item) => item.role === 'title'), subtitle = scene.frameElements.find((item) => item.role === 'subtitle')
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source').map((item, index, items) => ({ id: `chart-${item.role}`, type: 'text', left: scene.geometry.content.x, bottom: canvas.height - scene.geometry.content.y - scene.geometry.content.height + (items.length - index - 1) * (Math.round(item.style.size * item.style.lineHeight / 100) + scene.document.composition.noteSource), style: { text: item.text, width: scene.geometry.content.width, overflow: 'gap', ...graphicTextStyle(item.style) } }))
  const verticalTitle = scene.plot.valueAxis.title?.visible && scene.plot.valueAxis.title.text ? [{ id: 'chart-y-axis-title', type: 'text', left: config.yAxisPosition === 'left' ? scene.geometry.content.x : undefined, right: config.yAxisPosition === 'right' ? canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined, top: 'middle', rotation: config.yAxisPosition === 'right' ? -Math.PI / 2 : Math.PI / 2, style: { text: scene.plot.valueAxis.title.text, ...graphicTextStyle(scene.plot.valueAxis.title.style), align: 'center', verticalAlign: 'middle' } }] : []
  const legendGraphics = legendGuide?.visible && hasGroupedLegend ? categoricalLegendGraphics(legendGuide.items, legendRail, config) : []
  const edgeLabels = edgeCategoryLabels(scene)
  return {
    animation: true, backgroundColor: scene.document.canvas.background, color: scene.plot.series.map((item) => item.color), textStyle: { fontFamily: scene.document.theme.fontFamily },
    title: { text: title?.text ?? '', subtext: subtitle?.text ?? '', left: scene.geometry.content.x, top: Math.max(0, scene.geometry.content.y - 8), textStyle: title ? textStyle(title.style) : undefined, subtextStyle: subtitle ? textStyle(subtitle.style) : undefined, itemGap: scene.document.composition.titleSubtitle, triggerEvent: true },
    tooltip: { trigger: 'axis', formatter: (input: unknown) => seriesTooltip(input, config, scene.plot.series, (index) => scene.plot.series[0]?.points[index]?.displayCategory ?? '') },
    legend: { show: Boolean(legendGuide?.visible && legendItems.length), data: legendItems.map((item) => ({ name: item.rendererName, icon: legendMarker === 'auto' ? item.marker?.kind === 'point' ? 'circle' : 'path://M0 4H24V7H0Z' : legendMarker === 'line' ? 'path://M0 4H24V7H0Z' : legendMarker === 'square' ? 'rect' : legendMarker, itemStyle: { color: item.color, opacity: item.marker?.opacity ?? 1, borderWidth: 0 } })), formatter: (name: string) => legendLabelText(legendLabels.get(name) ?? name, config.legendText, legendRail, legendGuide?.position, markerWidth), ...legendBoxOptions(legendRail?.width ?? scene.geometry.content.width, legendGuide?.position, markerWidth), left: legendRail?.x ?? scene.geometry.content.x, top: legendRail?.y, right: legendGuide?.kind === 'categorical-legend' && legendGuide.position === 'right' ? canvas.width - (legendRail?.x ?? 0) - (legendRail?.width ?? 0) : undefined, textStyle: textStyle(config.legendText) },
    grid: { left: plot.x, top: plot.y, right: canvas.width - plot.x - plot.width, bottom: canvas.height - plot.y - plot.height, containLabel: false, outerBoundsMode: scene.plot.colorGradient || config.kind === 'bump' || (scene.plot.categoryAxis.timeScale && !scene.plot.categoryLabelPlan.rotation) || scene.plot.categories.every((category) => typeof category.value === 'string') ? 'none' : 'auto' },
    nativeSelectionHits: edgeLabels.map(({ rect, info }) => ({ rect, info })),
    nativeCategoryLayouts: edgeLabels.map((item) => item.layout),
    xAxis: categoryAxis(scene), yAxis: valueAxis(scene), series: [...series, ...pointGuides, ...segmentSeries(scene, gradients), ...hits, ...axisAffixSeries(scene), ...(zeroLine ? [zeroLine] : [])], graphic: [...verticalTitle, ...legendGraphics, ...colorScaleGraphics, ...footer, ...edgeLabels.map((item) => item.graphic)],
  }
}

export function renderNativePointScene(scene: ResolvedPointScene): Record<string, unknown> {
  return renderCartesianPointBase({
    ...scene,
    plot: {
      ...scene.plot,
      mode: scene.plot.kind,
      stacking: scene.plot.kind === 'area' ? scene.plot.stacking : 'none',
    },
  })
}
