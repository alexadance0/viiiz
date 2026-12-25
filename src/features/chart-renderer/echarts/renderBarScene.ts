import { lastNumericTick, numericEdgeTicks } from '../../chart-layout/axisTicks'
import { containStyledValueLabel } from '../../chart-layout/valueLabelBounds'
import { axisAffixHalo } from './axisAffixHalo'
import { seriesTooltip } from './chartTooltip'
import { layoutColorScale } from '../../chart-layout/guides/colorScale'
import { renderColorScale } from './renderColorScale'
import { missingDecal, renderColorLegend } from './renderColorLegend'
import { contrastText } from '../../../core/color'
import { centeredSideLegendTop, legendBoxOptions, legendLabelText } from '../../chart-layout/legendLayout'
import { formatHorizontalValue, legacyHorizontalAffixes, axisAffixApplies, formatXAxisNumber, formatYAxisNumber } from '../../../core/numberFormat'
import { absorbedBarLabelPlacement, barLabelPosition, barSeriesGeometry, denseValueLabelStride, showDenseValueLabel, supportsBarLabelAbsorption, valueLabelAlignment, valueLabelPosition } from '../../../core/chartLabels'
import { measureTextWidth, wrapMeasuredText } from '../../../core/textMetrics'
import { formatDateLabel, moveDateContextToVisibleLabels, stackedContextFormat } from '../../../core/chartDateAxis'
import { layoutText, plainTextDocument } from '../../chart-layout/textLayout'
import type { ChartTextStyle } from '../../../core/types'
import type { CartesianBarPlotScene, NativeChartScene, ResolvedSceneGeometry } from '../../../entities/chart/model/ChartScene'
import type { ResolvedReservation } from '../../chart-layout/reservations'
import { horizontalCategoryLabelPlacement, gridLabelTicks, labelsAboveGrid, verticalAxisLabelPlacement, reservedAxisLabelGap } from '../../chart-layout/axisLabelPlacement'
import type { ResolvedComparisonStemScene } from '../../chart-types/comparison-stem/layout'
import { renderTimeAxis } from './renderTimeAxis'
import { directLeaderShape, directLeaderStyle, stackedLabelGap } from '../../chart-layout/directLabelLayout'

export type ResolvedNativeBarScene = NativeChartScene & { plot: CartesianBarPlotScene; geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedReservation[] }
export const nativeTextStyle = (style: ChartTextStyle) => ({ color: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: style.align })
export const nativeGraphicTextStyle = (style: ChartTextStyle) => { const { color, ...rest } = nativeTextStyle(style); return { ...rest, fill: color } }
const textStyle = nativeTextStyle
const graphicTextStyle = nativeGraphicTextStyle

const categoryCoordinate = (scene: ResolvedNativeBarScene, index: number) => scene.plot.categoryAxis.timeScale ? scene.plot.categories[index]?.value instanceof Date ? Number(scene.plot.categories[index].value) : scene.plot.categoryAxis.timeScale.max : index
const categoryBand = (scene: ResolvedNativeBarScene) => {
  const length = scene.plot.orientation === 'horizontal' ? scene.geometry.plot.height : scene.geometry.plot.width
  const axis = scene.plot.categoryAxis.timeScale
  const count = axis ? scene.plot.categories.filter(({ value }) => value instanceof Date && +value >= axis.min && +value <= axis.max).length : scene.plot.categories.length
  return length / Math.max(1, count)
}

function customBarSeries(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  const stacked = scene.plot.stacking !== 'none'
  return scene.plot.series.flatMap((series, seriesIndex) => series.marks.flatMap((mark) => {
    if (mark.value == null || mark.style.width == null && mark.style.borderWidth <= 0) return []
    const previous = stacked ? scene.plot.series.slice(0, seriesIndex).reduce((sum, candidate) => {
      const value = candidate.marks[mark.categoryIndex]?.value ?? 0
      return Math.sign(value) === Math.sign(mark.value!) ? sum + value : sum
    }, 0) : 0
    return [{
      name: `__native-bar:${series.name}:${mark.categoryIndex}`, type: 'custom', coordinateSystem: 'cartesian2d', customBarOf: series.name, hoverScope: 'series', silent: false, z: 4, preserveLayerOrder: true,
      encode: { x: scene.plot.orientation === 'horizontal' ? 1 : 0, y: scene.plot.orientation === 'horizontal' ? 0 : 1 },
      data: [{ id: mark.id, value: [categoryCoordinate(scene, mark.categoryIndex), mark.value], elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: series.name, displayValue: mark.displayValue, colorLabel: mark.colorLabel, displayCategory: mark.displayCategory, displayColor: mark.style.color, itemStyle: { color: mark.style.color, opacity: mark.style.opacity, borderColor: mark.style.borderColor, borderWidth: mark.style.borderWidth } }],
      renderItem: (_params: unknown, api: { value(index: number): number; coord(value: [number, number]): [number, number]; size(value: [number, number]): [number, number] }) => {
        const categoryIndex = api.value(0), value = api.value(1)
        const start = api.coord(scene.plot.orientation === 'horizontal' ? [previous, categoryIndex] : [categoryIndex, previous])
        const end = api.coord(scene.plot.orientation === 'horizontal' ? [previous + value, categoryIndex] : [categoryIndex, previous + value])
        const band = scene.plot.categoryAxis.timeScale ? categoryBand(scene) : Math.abs(api.size(scene.plot.orientation === 'horizontal' ? [0, 1] : [1, 0])[scene.plot.orientation === 'horizontal' ? 1 : 0])
        const geometry = barSeriesGeometry(band, config, scene.plot.series.length, seriesIndex, stacked, mark.style.width)
        const shape = scene.plot.orientation === 'horizontal'
          ? { x: Math.min(start[0], end[0]), y: end[1] + geometry.offset - geometry.width / 2, width: Math.abs(end[0] - start[0]), height: geometry.width, r: mark.style.borderRadius }
          : { x: end[0] + geometry.offset - geometry.width / 2, y: Math.min(start[1], end[1]), width: geometry.width, height: Math.abs(end[1] - start[1]), r: mark.style.borderRadius }
        return { type: 'rect', info: { elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: series.name, displayValue: mark.displayValue, colorLabel: mark.colorLabel, displayCategory: mark.displayCategory, displayColor: mark.style.color }, shape, style: { fill: mark.style.color, decal: missingDecal(mark.style.pattern), opacity: mark.style.opacity, stroke: mark.style.borderColor, lineWidth: mark.style.borderWidth } }
      },
    }]
  }))
}

function absorbedLabelSeries(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  if (!supportsBarLabelAbsorption(config.kind)) return []
  const horizontal = scene.plot.orientation === 'horizontal', stacked = scene.plot.stacking !== 'none'
  return scene.plot.series.flatMap((series, seriesIndex) => {
    const seriesStyle = config.seriesStyles[series.name]
    if (!(seriesStyle?.barValueLabelAbsorption ?? config.barValueLabelAbsorption)) return []
    const marks = series.marks.filter((mark) => mark.value != null && mark.label.visible && !config.elementStyles[mark.legacyKey]?.barLabelPosition)
    if (!marks.length) return []
    const maximumLabelWidth = Math.max(...marks.map((mark) => measureTextWidth(mark.label.text, mark.label.style.size, mark.label.style.fontFamily, mark.label.style.weight)))
    const maximumLabelHeight = Math.max(...marks.map((mark) => Math.round(mark.label.style.size * mark.label.style.lineHeight / 100)))
    return [{
      name: `__bar-value-labels:${series.name}`, customBarOf: series.name, hoverScope: 'series', type: 'custom', coordinateSystem: 'cartesian2d', triggerEvent: true, tooltip: { show: false }, clip: false, z: 20,
      encode: { x: horizontal ? 1 : 0, y: horizontal ? 0 : 1 },
      data: marks.map((mark) => ({ value: [categoryCoordinate(scene, mark.categoryIndex), mark.value, mark.categoryIndex], elementId: mark.id, elementKey: mark.legacyKey, sourceSeriesName: series.name, displayValue: mark.displayValue, colorLabel: mark.colorLabel, displayCategory: mark.displayCategory })),
      renderItem: (_params: unknown, api: { value(index: number): number; coord(value: [number, number]): [number, number]; size(value: [number, number]): [number, number] }) => {
        const categoryIndex = scene.plot.categoryAxis.timeScale ? api.value(2) : api.value(0), value = api.value(1), mark = series.marks[categoryIndex]
        if (!mark) return null
        const previous = stacked ? scene.plot.series.slice(0, seriesIndex).reduce((sum, candidate) => {
          const part = candidate.marks[categoryIndex]?.value ?? 0
          return Math.sign(part) === Math.sign(value) ? sum + part : sum
        }, 0) : 0
        const coordinate = categoryCoordinate(scene, categoryIndex)
        const start = api.coord(horizontal ? [previous, coordinate] : [coordinate, previous])
        const end = api.coord(horizontal ? [previous + value, coordinate] : [coordinate, previous + value])
        const band = scene.plot.categoryAxis.timeScale ? categoryBand(scene) : Math.abs(api.size(horizontal ? [0, 1] : [1, 0])[horizontal ? 1 : 0])
        const geometry = barSeriesGeometry(band, config, scene.plot.series.length, seriesIndex, stacked, mark.style.width)
        const category = end[horizontal ? 1 : 0] + geometry.offset
        const width = Math.max(...mark.label.text.split('\n').map((line) => measureTextWidth(line, mark.label.style.size, mark.label.style.fontFamily, mark.label.style.weight)))
        const height = Math.round(mark.label.style.size * mark.label.style.lineHeight / 100) * mark.label.text.split('\n').length
        const stride = denseValueLabelStride(horizontal, band, maximumLabelWidth, maximumLabelHeight, config.seriesStyles[series.name]?.valueLabelHideOverlap ?? config.valueLabelHideOverlap ?? false)
        if (!showDenseValueLabel(categoryIndex, scene.plot.categories.length, stride)) return null
        const placement = absorbedBarLabelPlacement(horizontal, start[horizontal ? 0 : 1], end[horizontal ? 0 : 1], category, width, height, seriesStyle?.barValueLabelAbsorptionPadding ?? config.barValueLabelAbsorptionPadding ?? 10, seriesStyle?.barValueLabelInsidePosition ?? config.barValueLabelInsidePosition ?? 'end', seriesStyle?.barValueLabelOutsidePosition ?? config.barValueLabelOutsidePosition ?? 'end', geometry.width)
        return { type: 'text', info: { elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: series.name, displayValue: mark.displayValue, colorLabel: mark.colorLabel, displayCategory: mark.displayCategory, displayColor: mark.style.color }, style: { x: placement.x, y: placement.y, text: mark.label.text, ...graphicTextStyle(mark.label.style), fill: placement.inside && mark.label.autoContrast ? contrastText(mark.style.color, 4.5, mark.style.opacity, config.canvasBackground) : mark.label.style.color, align: placement.align, verticalAlign: placement.verticalAlign } }
      },
    }]
  })
}

function directLabelSeries(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  const guide = scene.guides.find((item) => item.kind === 'direct-series')
  if (!config.showDirectLabels || guide?.kind !== 'direct-series') return []
  const horizontal = scene.plot.orientation === 'horizontal'
  return scene.plot.series.flatMap((series, seriesIndex) => {
    const item = guide.items.find((candidate) => candidate.seriesId === series.id)
    const index = horizontal || guide.side === 'left' ? series.marks.findIndex((mark) => mark.value != null) : series.marks.findLastIndex((mark) => mark.value != null)
    const mark = series.marks[index]
    if (!item?.visible || !mark || mark.value == null) return []
    const previous = scene.plot.stacking === 'none' ? config.yAxisScaleType === 'log' ? scene.plot.valueDomain.min : 0 : scene.plot.series.slice(0, seriesIndex).reduce((sum, candidate) => {
      const value = candidate.marks[index]?.value ?? 0
      return Math.sign(value) === Math.sign(mark.value!) ? sum + value : sum
    }, 0)
    const data = { value: [categoryCoordinate(scene, index), (previous + (scene.plot.stacking === 'none' ? mark.value : previous + mark.value)) / 2], elementId: mark.id, elementKey: mark.legacyKey, sourceSeriesName: series.name, directLegendLabel: true, selectionTarget: 'guide' }
    return [{
      name: `__bar-direct-label:${series.name}`, customBarOf: series.name, hoverScope: 'series', type: 'custom', coordinateSystem: 'cartesian2d', clip: false, z: 30, tooltip: { show: false }, data: [data],
      encode: { x: horizontal ? 1 : 0, y: horizontal ? 0 : 1 },
      renderItem: (_params: unknown, api: { coord(value: [number, number]): [number, number]; size(value: [number, number]): [number, number] }) => {
        const coordinate = categoryCoordinate(scene, index)
        const anchor = api.coord(horizontal ? [data.value[1], coordinate] : [coordinate, data.value[1]])
        const band = scene.plot.categoryAxis.timeScale ? categoryBand(scene) : Math.abs(api.size(horizontal ? [0, 1] : [1, 0])[horizontal ? 1 : 0])
        const geometry = barSeriesGeometry(band, config, scene.plot.series.length, seriesIndex, scene.plot.stacking !== 'none', mark.style.width)
        const gap = horizontal ? config.directLabelGap ?? 14 : stackedLabelGap(config.directLabelGap ?? 14, scene.plot.stacking !== 'none', guide.items.filter((item) => item.visible).length)
        const left = guide.side === 'left'
        const labelWidth = Math.max(40, Math.floor(scene.geometry.plot.width / Math.max(1, scene.plot.series.length)) - 12)
        const rawLabel = `${item.label}${item.note ? `\n${item.note}` : ''}`
        const rail = scene.geometry.reservations['guide:direct-series']
        const outside = guide.placement === 'outside-axis' && rail
        const labelText = outside ? wrapMeasuredText(rawLabel, item.style.size, Math.max(20, rail.width - gap), item.style.fontFamily, item.style.weight, false).text : rawLabel
        return { type: 'text', info: data, style: {
          ...graphicTextStyle(item.style), text: horizontal ? wrapMeasuredText(labelText, item.style.size, labelWidth, item.style.fontFamily, item.style.weight, false).text : labelText,
          x: outside ? left ? rail.x + rail.width - gap : rail.x + gap : horizontal ? anchor[0] : anchor[0] + geometry.offset + (left ? -1 : 1) * (geometry.width / 2 + gap),
          y: horizontal ? anchor[1] + geometry.offset - geometry.width / 2 - gap : anchor[1],
          align: horizontal ? 'center' : left ? 'right' : 'left', verticalAlign: horizontal ? 'bottom' : 'middle',
        } }
      },
    }]
  })
}

function valueEdgeAffixSeries(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  if (scene.plot.orientation !== 'vertical' || scene.plot.valueAxis.labels.placement === 'above-grid' || !(config.showYAxisLabels ?? true) || !config.yAxisAffixScope || config.yAxisAffixScope === 'all' || !(config.numberPrefix || config.numberSuffix)) return []
  const { min, max, step } = scene.plot.valueDomain
  const lastTick = lastNumericTick(min, max, config.yAxisScaleType === 'log' ? undefined : step)
  const positions = numericEdgeTicks(min, lastTick, config.yAxisAffixScope)
  const style = config.yAxisLabelText ?? config.axisLabelText
  return [{
    name: '__y-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100,
    data: positions.map(([position, value]) => [categoryCoordinate(scene, 0), value, position === 'first' ? 0 : 1]),
    renderItem: (params: { coordSys: { x: number; width: number } }, api: { value(index: number): number; coord(value: [number, number]): [number, number] }) => {
      const value = Number(api.value(1)), position = api.value(2) === 0 ? 'first' : 'last'
      const bare = formatYAxisNumber(value, { ...config, numberPrefix: '', numberSuffix: '', yAxisAffixScope: 'all' })
      const label = formatYAxisNumber(value, config, position)
      const prefix = config.numberPrefix && label.startsWith(config.numberPrefix) ? config.numberPrefix : ''
      const bareWidth = measureTextWidth(bare, style.size, style.fontFamily, style.weight) + measureTextWidth(prefix, style.size, style.fontFamily, style.weight)
      const left = config.yAxisPosition === 'left'
      const edge = left ? params.coordSys.x - (config.yAxisLabelGap ?? 8) : params.coordSys.x + params.coordSys.width + (config.yAxisLabelGap ?? 8)
      return axisAffixHalo({ x: left ? edge - bareWidth : edge + bareWidth, y: api.coord([categoryCoordinate(scene, 0), value])[1], text: label, ...graphicTextStyle(style), align: left ? 'left' : 'right', verticalAlign: 'middle' }, config.canvasBackground)
    },
  }]
}

function usesXEdgeAffixes(scene: ResolvedCartesianAxisScene) {
  const config = scene.compatibilityConfig
  if (scene.plot.kind !== 'bar' || scene.plot.orientation === 'horizontal' && !legacyHorizontalAffixes(config)) return false
  return (scene.plot.orientation === 'horizontal' ? scene.plot.valueAxis.labels.visible : scene.plot.categoryAxis.labels.visible) && config.xAxisAffixScope != null && config.xAxisAffixScope !== 'all' && Boolean(config.xAxisNumberPrefix || config.xAxisNumberSuffix)
    && (scene.plot.orientation === 'horizontal' ? scene.plot.stacking !== 'normalized' : scene.plot.categories.some((category) => typeof category.value === 'number'))
}

function xEdgeAffixSeries(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  if (!usesXEdgeAffixes(scene)) return []
  const horizontal = scene.plot.orientation === 'horizontal'
  // Normalized bars use their percentage value formatter instead of X units.
  if (horizontal && scene.plot.stacking === 'normalized') return []
  const numeric = scene.plot.categories.filter((category) => typeof category.value === 'number')
  if (!horizontal && !numeric.length) return []
  const { min, max, step } = scene.plot.valueDomain
  const lastTick = lastNumericTick(min, max, config.yAxisScaleType === 'log' ? undefined : step)
  const edges = horizontal
    ? numericEdgeTicks(min, lastTick, config.xAxisAffixScope).map(([position, value]) => ({ coordinate: value, value, position }))
    : [{ ...numeric[0], position: 'first' as const }, { ...numeric.at(-1)!, position: 'last' as const }]
  const style = config.xAxisLabelText ?? config.axisLabelText
  return [{
    name: '__x-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100,
    data: edges.flatMap((edge) => axisAffixApplies(config.xAxisAffixScope, edge.position) ? [[edge.coordinate, edge.value, edge.position === 'first' ? 0 : 1]] : []),
    renderItem: (params: { coordSys: { y: number; height: number } }, api: { value(index: number): number; coord(value: unknown[]): [number, number] }) => {
      const first = api.value(2) === 0, top = config.xAxisPosition === 'top'
      const coordinate = horizontal ? [api.value(0), categoryCoordinate(scene, 0)] : [api.value(0), scene.plot.valueDomain.min]
      return axisAffixHalo({ x: api.coord(coordinate)[0], y: top ? params.coordSys.y - (config.xAxisLabelGap ?? 8) : params.coordSys.y + params.coordSys.height + (config.xAxisLabelGap ?? 8), text: formatXAxisNumber(api.value(1), config, first ? 'first' : 'last'), ...graphicTextStyle(style), align: first ? 'left' : 'right', verticalAlign: top ? 'bottom' : 'top' }, config.canvasBackground)
    },
  }]
}

type ResolvedCartesianAxisScene = ResolvedNativeBarScene | ResolvedComparisonStemScene
function categoryLabelInterval(scene: ResolvedCartesianAxisScene) {
  const requested = scene.compatibilityConfig.xAxisStep
  const categories = scene.plot.categories
  if (categories.some((category) => category.value instanceof Date)) return (index: number) => Boolean(categories[index]?.label)
  if (requested != null) return Math.max(0, Math.round(requested) - 1)
  const slot = (scene.plot.categoryAxis.orientation === 'horizontal' ? scene.geometry.plot.width : scene.geometry.plot.height) / Math.max(1, categories.length)
  const longest = Math.max(0, ...categories.map((category) => measureTextWidth(category.label, scene.plot.categoryAxis.labels.style.size, scene.plot.categoryAxis.labels.style.fontFamily, scene.plot.categoryAxis.labels.style.weight)))
  if (categories.every((category) => typeof category.value === 'string' || typeof category.value === 'boolean' || category.value == null)) return 0
  return Math.max(0, Math.ceil((longest + 12) / Math.max(1, slot)) - 1)
}

function categoryGridGraphics(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  const horizontal = scene.plot.orientation === 'horizontal'
  if (!(horizontal ? config.showHorizontalGrid : config.showVerticalGrid)) return []
  const interval = categoryLabelInterval(scene)
  const visible = (index: number) => typeof interval === 'function' ? interval(index) : index % (interval + 1) === 0
  const plot = scene.geometry.plot, count = Math.max(1, scene.plot.categories.length)
  const lineDash = config.gridType === 'dashed' ? [6, 4] : config.gridType === 'dotted' ? [2, 3] : undefined
  return scene.plot.categories.flatMap((category, index) => {
    if (scene.plot.categoryAxis.calendarTicks && category.value instanceof Date) return []
    if (!category.label || !visible(index)) return []
    const coordinate = horizontal ? plot.y + (index + .5) * plot.height / count : plot.x + (index + .5) * plot.width / count
    return [{ id: `bar-category-grid:${category.id}`, type: 'line', silent: true, z: 1, shape: horizontal ? { x1: plot.x, y1: coordinate, x2: plot.x + plot.width, y2: coordinate } : { x1: coordinate, y1: plot.y, x2: coordinate, y2: plot.y + plot.height }, style: { stroke: config.gridColor, lineWidth: config.gridWidth, lineDash } }]
  })
}

export function calendarCategoryGraphics(scene: ResolvedCartesianAxisScene) {
  const axis = scene.plot.categoryAxis, config = scene.compatibilityConfig, plot = scene.geometry.plot
  if (!axis.calendarTicks || axis.timeScale) return []
  const horizontal = axis.orientation === 'horizontal', side = axis.placement.kind === 'side' ? axis.placement.side : horizontal ? 'bottom' : 'left'
  const rotation = axis.labels.rotation ?? 0, count = Math.max(1, scene.plot.categories.length)
  const grid = horizontal ? config.showVerticalGrid : config.showHorizontalGrid
  const dash = (type: string) => type === 'dashed' ? [6, 4] : type === 'dotted' ? [2, 3] : undefined
  const vertical = verticalAxisLabelPlacement(side as 'left' | 'right', axis.labels.size, reservedAxisLabelGap(axis, plot, scene.geometry.axes.category), axis.ticks.visible ? axis.ticks.length : 0, config.categoryAxisLabelAlignment)
  // Calendar intervals can occupy just a few pixels on an observation-based axis.
  // Keep the first and last marks when they fit, then fill the space between them.
  const bounds = axis.calendarTicks.map((tick) => {
    const center = (horizontal ? plot.width : plot.height) * (tick.position + .5) / count
    const override = config.categoryLabelOverrides?.x?.[new Date(tick.value).toISOString()]
    const label = override ?? (stackedContextFormat(config.dateLabelFormat) ? formatDateLabel(new Date(tick.value), undefined, config.dateLabelFormat, true) : tick.label)
    const size = layoutText({ document: plainTextDocument(label, axis.labels.style), maxWidth: plot.width, rotation, wrap: false, breakWords: false }).rotatedSize
    const half = horizontal ? size.width / (rotation ? 1 : 2) : size.height / 2
    return { start: center - half, end: center + half }
  })
  const visible = new Set<number>()
  const last = bounds.length - 1
  if (bounds.length) visible.add(0)
  if (last > 0 && bounds[last].start >= bounds[0].end + 8) visible.add(last)
  let end = bounds[0]?.end ?? -Infinity
  bounds.forEach((bound, index) => {
    if (index === 0 || index === last || bound.start < end + 8 || visible.has(last) && bound.end + 8 > bounds[last].start) return
    visible.add(index)
    end = bound.end
  })
  const dates = axis.calendarTicks.map((tick) => new Date(tick.value))
  const labels = moveDateContextToVisibleLabels(axis.calendarTicks.map((tick) => tick.label), dates, config.dateLabelFormat, (index) => visible.has(index))
    .map((label, index) => config.categoryLabelOverrides?.x?.[dates[index].toISOString()] ?? label)
  return axis.calendarTicks.flatMap((tick, index) => {
    const fraction = (tick.position + .5) / count
    const coordinate = horizontal ? plot.x + plot.width * fraction : plot.y + plot.height * ((config.categoryAxisInverse ?? true) ? fraction : 1 - fraction)
    const edge = horizontal ? side === 'top' ? plot.y : plot.y + plot.height : side === 'left' ? plot.x : plot.x + plot.width
    const outward = side === 'top' || side === 'left' ? -1 : 1
    const id = `calendar-category:${tick.value}`
    return [
      ...(grid ? [{ id: `${id}:grid`, type: 'line', silent: true, z: 1, shape: horizontal ? { x1: coordinate, y1: plot.y, x2: coordinate, y2: plot.y + plot.height } : { x1: plot.x, y1: coordinate, x2: plot.x + plot.width, y2: coordinate }, style: { stroke: config.gridColor, lineWidth: config.gridWidth, lineDash: dash(config.gridType) } }] : []),
      ...(axis.ticks.visible ? [{ id: `${id}:tick`, type: 'line', silent: true, shape: horizontal ? { x1: coordinate, y1: edge, x2: coordinate, y2: edge + outward * axis.ticks.length } : { x1: edge, y1: coordinate, x2: edge + outward * axis.ticks.length, y2: coordinate }, style: { stroke: config.axisLineColor, lineWidth: config.axisLineWidth, lineDash: dash(config.axisLineType) } }] : []),
      ...(axis.labels.visible && visible.has(index) ? [{ id: `${id}:label`, type: 'text', silent: true, z: 30, x: horizontal ? coordinate : edge + outward * vertical.margin, y: horizontal ? edge + outward * axis.labels.gap : coordinate, rotation: horizontal ? rotation * Math.PI / 180 : 0, style: { text: labels[index], ...graphicTextStyle(axis.labels.style), ...(horizontal ? horizontalCategoryLabelPlacement(side as 'top' | 'bottom', rotation) : { align: vertical.align, verticalAlign: 'middle' }) } }] : []),
    ]
  })
}

export function renderNativeCartesianAxis(scene: ResolvedCartesianAxisScene, channel: 'category' | 'value') {
  const config = scene.compatibilityConfig
  const axis = channel === 'category' ? scene.plot.categoryAxis : scene.plot.valueAxis
  const side = axis.placement.kind === 'side' ? axis.placement.side : undefined
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const nameGap = (axis.ticks.visible ? axis.ticks.length : 0) + (axis.labels.visible ? reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes[channel]) + axis.labels.size : 0) + (axis.title?.gap ?? 0)
  if (channel === 'category') {
    if (axis.timeScale) return renderTimeAxis(axis, config, scene.geometry.plot, scene.geometry.axes.category)
    const labels = new Map(scene.plot.categories.map((category) => [category.coordinate, category.label]))
    const slot = (axis.orientation === 'horizontal' ? scene.geometry.plot.width : scene.geometry.plot.height) / Math.max(1, scene.plot.categories.length)
    const interval = categoryLabelInterval(scene)
    const inset = axis.pointInset ?? 0
    const count = scene.plot.categories.length
    const padding = count * inset / (1 - 2 * inset)
    const ticks = inset ? scene.plot.categories.flatMap((_category, index) => typeof interval === 'function' ? interval(index) ? [index] : [] : index % (interval + 1) === 0 ? [index] : []) : undefined
    const rotated = Boolean(axis.labels.rotation)
    const wrap = config.xAxisLabelOverflow === 'wrap' && !rotated
    const formatCategory = (value: string | number, ordinal: number) => {
      const index = inset ? Number(value) : ordinal
      if (axis.orientation === 'horizontal' && scene.plot.kind === 'bar' && usesXEdgeAffixes(scene)) {
        const numericIndices = scene.plot.categories.flatMap((category, i) => typeof category.value === 'number' ? [i] : [])
        const position = index === numericIndices[0] ? 'first' : index === numericIndices.at(-1) ? 'last' : 'middle'
        if (axisAffixApplies(config.xAxisAffixScope, position)) return ''
      }
      if (axis.calendarTicks && scene.plot.categories[index]?.value instanceof Date) return ''
      const text = scene.plot.categories[index]?.label ?? labels.get(String(value)) ?? String(value)
      if (!wrap) return text
      const style = axis.labels.style
      return wrapMeasuredText(text, style.size, axis.orientation === 'vertical' ? axis.labels.size : Math.max(20, slot - 8), style.fontFamily, style.weight, false).text
    }
    return {
      ...(inset ? { type: 'value', min: -.5 - padding, max: count - .5 + padding, axisPointer: { snap: true } } : { type: 'category' }),
      boundaryGap: inset ? [0, 0] : true, position: side, data: scene.plot.categories.map((category) => category.coordinate),
      name: axis.orientation === 'vertical' ? '' : axis.title?.visible ? axis.title.text : '', nameLocation: 'middle', nameGap, nameRotate: axis.orientation === 'vertical' ? 90 : 0, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined,
      axisLine: { show: axis.line.visible, onZero: false, lineStyle }, axisTick: { show: axis.ticks.visible, inside: false, alignWithLabel: true, customValues: ticks, interval: axis.calendarTicks ? (index: number) => !(scene.plot.categories[index]?.value instanceof Date) : interval, length: axis.ticks.length, lineStyle },
      axisLabel: { show: axis.labels.visible, customValues: ticks, inside: false, rotate: axis.labels.rotation ?? 0, interval, hideOverlap: false, width: !rotated && config.xAxisLabelOverflow === 'truncate' ? axis.orientation === 'vertical' ? Math.max(20, axis.labels.size) : Math.max(20, slot - 8) : undefined, overflow: config.xAxisLabelOverflow === 'truncate' ? 'truncate' : undefined, formatter: formatCategory, ...textStyle(axis.labels.style), ...(axis.orientation === 'vertical' ? verticalAxisLabelPlacement(side as 'left' | 'right' | undefined, axis.labels.size, reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes[channel]), axis.ticks.visible ? axis.ticks.length : 0, config.categoryAxisLabelAlignment) : { margin: reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes[channel]), ...horizontalCategoryLabelPlacement(side as 'top' | 'bottom' | undefined, axis.labels.rotation ?? 0) }) },
      splitLine: { show: false },
      inverse: scene.plot.orientation === 'horizontal' ? config.categoryAxisInverse ?? true : false,
      triggerEvent: true,
    }
  }
  const { min, max, step } = scene.plot.valueDomain
  const lastTick = lastNumericTick(min, max, config.yAxisScaleType === 'log' ? undefined : step)
  const formatter = scene.plot.kind === 'bar' && scene.plot.stacking === 'normalized' ? formatYAxisNumber : scene.plot.orientation === 'horizontal' ? formatHorizontalValue : formatYAxisNumber
  const affixScope = axis.orientation === 'horizontal' && legacyHorizontalAffixes(config) ? config.xAxisAffixScope : config.yAxisAffixScope
  const firstPosition = lastTick === min && affixScope === 'last' ? 'last' : 'first'
  const tickPosition = (value: number) => Math.abs(value - min) < 1e-9 ? firstPosition : Math.abs(value - lastTick) < 1e-9 ? 'last' : 'middle'
  const edgeOverlay = axis.labels.placement !== 'above-grid' && scene.plot.orientation === 'vertical' && config.yAxisAffixScope != null && config.yAxisAffixScope !== 'all' && Boolean(config.numberPrefix || config.numberSuffix)
  const minimumLabelWidth = axis.orientation === 'horizontal' && axis.labels.visible
    ? measureTextWidth(formatter(scene.plot.valueDomain.min, config, 'first'), axis.labels.style.size, axis.labels.style.fontFamily, axis.labels.style.weight)
    : 0
  return {
    type: config.yAxisScaleType === 'log' ? 'log' : 'value', position: side, triggerEvent: true, min: scene.plot.valueDomain.min, max: scene.plot.valueDomain.max, interval: config.yAxisScaleType === 'log' ? undefined : scene.plot.valueDomain.step,
    name: axis.orientation === 'vertical' ? '' : axis.title?.visible ? axis.title.text : '', nameLocation: 'middle', nameGap, nameRotate: axis.orientation === 'vertical' ? 90 : 0, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined,
    axisLine: { show: axis.line.visible, lineStyle }, axisTick: gridLabelTicks(axis, config, lineStyle),
    axisLabel: { show: axis.labels.visible, hideOverlap: axis.orientation === 'horizontal', formatter: (value: number) => { const position = tickPosition(value); return (scene.plot.kind === 'bar' && scene.plot.orientation === 'horizontal' && usesXEdgeAffixes(scene) && axisAffixApplies(config.xAxisAffixScope, position)) || edgeOverlay && (config.yAxisAffixScope === position || config.yAxisAffixScope === 'edges' && position !== 'middle') ? '' : formatter(value, config, position) }, ...textStyle(axis.labels.style), ...(axis.orientation === 'vertical' ? verticalAxisLabelPlacement(side as 'left' | 'right' | undefined, axis.labels.size, reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes[channel]), axis.ticks.visible ? axis.ticks.length : 0, 'outer') : { margin: reservedAxisLabelGap(axis, scene.geometry.plot, scene.geometry.axes[channel]), align: 'center' as const, ...(scene.geometry.plot.x < minimumLabelWidth / 2 ? { alignMinLabel: 'left' as const } : {}) }), ...labelsAboveGrid(axis) },
    splitLine: { show: scene.plot.orientation === 'horizontal' ? config.showVerticalGrid : config.showHorizontalGrid, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } },
  }
}

function directLeaderGraphics(scene: ResolvedNativeBarScene) {
  const config = scene.compatibilityConfig
  if (!config.showDirectLabels) return []
  const plot = scene.geometry.plot
  const horizontal = scene.plot.orientation === 'horizontal'
  const guide = scene.guides.find((item) => item.kind === 'direct-series')
  const rail = scene.geometry.reservations['guide:direct-series']
  const project = (value: number) => config.yAxisScaleType === 'log'
    ? (Math.log(value) - Math.log(scene.plot.valueDomain.min)) / Math.max(1e-9, Math.log(scene.plot.valueDomain.max) - Math.log(scene.plot.valueDomain.min))
    : (value - scene.plot.valueDomain.min) / Math.max(1e-9, scene.plot.valueDomain.max - scene.plot.valueDomain.min)
  const valuePixel = (value: number) => horizontal ? plot.x + plot.width * project(value) : plot.y + plot.height * (1 - project(value))
  return scene.plot.series.flatMap((series, seriesIndex) => {
    const style = config.seriesStyles[series.name]
    const guideItem = guide?.kind === 'direct-series' ? guide.items.find((item) => item.seriesId === series.id) : undefined
    if (!guideItem?.visible || !(style?.showLegendLine ?? config.showDirectLabelLines)) return []
    const index = horizontal || guide?.kind === 'direct-series' && guide.side === 'left' ? series.marks.findIndex((mark) => mark.value != null) : series.marks.findLastIndex((mark) => mark.value != null)
    const value = series.marks[index]?.value
    if (index < 0 || value == null) return []
    const previous = scene.plot.stacking === 'none' ? config.yAxisScaleType === 'log' ? scene.plot.valueDomain.min : 0 : scene.plot.series.slice(0, seriesIndex).reduce((sum, candidate) => {
      const part = candidate.marks[index]?.value ?? 0
      return Math.sign(part) === Math.sign(value) ? sum + part : sum
    }, 0)
    const endpoint = scene.plot.stacking === 'none' ? value : previous + value
    const middle = (valuePixel(previous) + valuePixel(endpoint)) / 2
    if (!Number.isFinite(middle)) return []
    const categoryBand = plot.height / Math.max(1, scene.plot.categories.length)
    const barGeometry = barSeriesGeometry(categoryBand, config, scene.plot.series.length, seriesIndex, scene.plot.stacking !== 'none')
    const dateAxis = scene.plot.categoryAxis.timeScale
    const fraction = dateAxis ? (categoryCoordinate(scene, index) - dateAxis.min) / Math.max(1, dateAxis.max - dateAxis.min) : (index + .5) / Math.max(1, scene.plot.categories.length)
    const categoryY = plot.y + plot.height * ((config.categoryAxisInverse ?? true) ? fraction : 1 - fraction)
    const [start, end] = horizontal
      ? [[middle, categoryY + barGeometry.offset], [middle, plot.y - Math.max(3, config.directLabelGap ?? 14)]]
      : guide?.kind === 'direct-series' && guide.side === 'left'
        ? [[plot.x, middle], [(rail?.x ?? plot.x) + (rail?.width ?? 0), middle]]
        : [[plot.x + plot.width, middle], [rail?.x ?? plot.x + plot.width, middle]]
    return [{ id: `direct-guide-line:${series.id}`, name: `direct-guide-line:${series.id}`, type: 'polyline', silent: true, z: 75, shape: directLeaderShape(start, end, horizontal ? 1 : 0), style: directLeaderStyle(config, guideItem.color) }]
  })
}

export function renderNativeBarScene(scene: ResolvedNativeBarScene): Record<string, unknown> {
  const config = scene.compatibilityConfig
  const plot = scene.geometry.plot, canvas = scene.geometry.canvas
  const horizontal = scene.plot.orientation === 'horizontal'
  const insideOnly = scene.plot.stacking !== 'none'
  const legendGuide = scene.guides.find((guide) => guide.kind === 'categorical-legend')
  const seriesNames = new Map(scene.plot.series.map((item) => [item.id, item.name]))
  const legendItems = legendGuide?.items.flatMap((item) => item.visible && item.target.kind === 'series' ? [{ ...item, rendererName: seriesNames.get(item.target.seriesId) ?? item.target.seriesId }] : []) ?? []
  const legendLabels = new Map(legendItems.map((item) => [item.rendererName, item.label]))
  const legendRail = scene.geometry.reservations['guide:legend']
  const sideLegend = legendGuide?.position === 'left' || legendGuide?.position === 'right'
  const formatLegendLabel = (name: string) => legendLabelText(legendLabels.get(name) ?? name, config.legendText, legendRail, legendGuide?.position)
  const legendBox = legendBoxOptions(legendRail?.width ?? scene.geometry.content.width, legendGuide?.position, 10)
  const legendLineHeight = Math.round(config.legendText.size * config.legendText.lineHeight / 100)
  const legendHeight = legendItems.reduce((height, item) => height + Math.max(10, formatLegendLabel(item.rendererName).split('\n').length * legendLineHeight), 0) + Math.max(0, legendItems.length - 1) * legendBox.itemGap
  const legendTop = sideLegend && legendRail ? centeredSideLegendTop(legendRail, plot, legendHeight) : legendRail?.y
  const colorScaleGuide = scene.guides.find((guide) => guide.kind === 'color-scale')
  const colorScaleRail = colorScaleGuide && scene.geometry.reservations[`guide:${colorScaleGuide.id}`]
  const colorScaleGraphics = renderColorScale(colorScaleGuide, colorScaleGuide && colorScaleRail ? layoutColorScale(colorScaleGuide, scene.geometry.plot, colorScaleRail, config) : undefined, config)
  const series = scene.plot.series.map((item, seriesIndex) => {
    const seriesStyle = config.seriesStyles[item.name]
    const automaticInside = supportsBarLabelAbsorption(config.kind) && (seriesStyle?.barValueLabelAbsorption ?? config.barValueLabelAbsorption)
    const resolvedLabelPosition = valueLabelPosition(barLabelPosition(config.valueLabelPosition, insideOnly), horizontal)
    return {
      id: item.id, name: item.name, type: 'bar', preserveLayerOrder: true, stack: scene.plot.stacking === 'none' ? undefined : 'total', triggerEvent: true, clip: true,
      barCategoryGap: `${100 - Math.max(10, Math.min(100, scene.plot.barWidth))}%`, barGap: `${scene.plot.seriesGap}%`,
      ...(scene.plot.categoryAxis.timeScale ? { barWidth: barSeriesGeometry(categoryBand(scene), config, scene.plot.series.length, 0, scene.plot.stacking !== 'none').width, encode: { x: horizontal ? 1 : 0, y: horizontal ? 0 : 1 } } : {}),
      itemStyle: { color: item.color, opacity: seriesStyle?.fillOpacity ?? config.barFillOpacity ?? 1, borderWidth: 0, borderRadius: config.barBorderRadius ?? 0 },
      label: { show: config.showValues && !automaticInside, position: resolvedLabelPosition, formatter: (params: { dataIndex?: number; value?: unknown }) => params.dataIndex == null ? formatYAxisNumber(params.value, config) : item.marks[params.dataIndex]?.label.text ?? '', ...textStyle(config.valueText), ...valueLabelAlignment(resolvedLabelPosition), color: config.valueLabelAutoContrast !== false && resolvedLabelPosition.startsWith('inside') ? contrastText(item.color, 4.5, seriesStyle?.fillOpacity ?? config.barFillOpacity ?? 1, config.canvasBackground) : config.valueText.color, hideOverlap: config.valueLabelHideOverlap ?? false },
      labelLayout: () => ({ hideOverlap: seriesStyle?.valueLabelHideOverlap ?? config.valueLabelHideOverlap ?? false, ...(insideOnly ? {} : { moveOverlap: horizontal && config.showDirectLabels ? 'shiftX' : horizontal ? 'shiftY' : 'shiftX' }) }),
      markLine: config.showZeroLine && config.yAxisScaleType !== 'log' ? { silent: true, symbol: 'none', data: [{ [horizontal ? 'xAxis' : 'yAxis']: 0 }], lineStyle: { color: config.zeroLineColor, width: config.zeroLineWidth, type: config.zeroLineType }, label: { show: false } } : null,
      data: item.marks.map((mark, index) => {
        let position = valueLabelPosition(mark.label.position, horizontal, mark.value ?? 0)
        const absorbed = automaticInside && !config.elementStyles[mark.legacyKey]?.barLabelPosition
        const labelWidth = Math.max(...mark.label.text.split('\n').map((line) => measureTextWidth(line, mark.label.style.size, mark.label.style.fontFamily, mark.label.style.weight)))
        const labelHeight = mark.label.style.size * mark.label.style.lineHeight / 100 * mark.label.text.split('\n').length
        const previous = scene.plot.stacking === 'none' ? 0 : scene.plot.series.slice(0, seriesIndex).reduce((sum, series) => { const value = series.marks[index]?.value ?? 0; return Math.sign(value) === Math.sign(mark.value ?? 0) ? sum + value : sum }, 0)
        const endpoint = previous + (mark.value ?? 0), domain = scene.plot.valueDomain
        const fraction = config.yAxisScaleType === 'log' ? (Math.log(endpoint) - Math.log(domain.min)) / (Math.log(domain.max) - Math.log(domain.min)) : (endpoint - domain.min) / Math.max(1e-9, domain.max - domain.min)
        const x = plot.x + fraction * plot.width, y = plot.y + (1 - fraction) * plot.height
        if (position === 'right' && x + labelWidth + 8 > plot.x + plot.width) position = 'insideRight'
        if (position === 'left' && x - labelWidth - 8 < plot.x) position = 'insideLeft'
        if (position === 'top' && y - labelHeight - 8 < plot.y) position = 'insideTop'
        if (position === 'bottom' && y + labelHeight + 8 > plot.y + plot.height) position = 'insideBottom'
        const inside = position.startsWith('inside')
        const thickness = barSeriesGeometry(categoryBand(scene), config, scene.plot.series.length, 0, scene.plot.stacking !== 'none').width
        const length = Math.abs(mark.value ?? 0) / Math.max(1e-9, scene.plot.valueDomain.max - scene.plot.valueDomain.min) * (horizontal ? plot.width : plot.height)
        const fits = !inside || (horizontal ? length >= labelWidth + 8 && thickness >= labelHeight + 4 : length >= labelHeight + 6 && thickness >= labelWidth + 4)
        const pointLabel = { show: mark.label.visible && (fits || config.elementStyles[mark.legacyKey]?.showLabel === true || (seriesStyle?.valueLabelHideOverlap ?? config.valueLabelHideOverlap) === false), formatter: mark.label.text, position, ...textStyle(mark.label.style), ...valueLabelAlignment(position), color: mark.label.autoContrast && position.startsWith('inside') ? contrastText(mark.style.color, 4.5, mark.style.opacity, config.canvasBackground) : mark.label.style.color }

        const custom = mark.style.width != null || mark.style.borderWidth > 0
        return {
          id: mark.id, value: scene.plot.categoryAxis.timeScale ? [categoryCoordinate(scene, index), mark.value] : mark.value, name: scene.plot.categories[index]?.coordinate, elementId: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, elementKey: mark.legacyKey, sourceSeriesName: item.name, displayValue: mark.displayValue, colorLabel: mark.colorLabel, displayCategory: mark.displayCategory, displayColor: mark.style.color,
          ...(mark.style.pattern && !custom ? { itemStyle: { color: mark.style.color, opacity: mark.style.opacity, decal: missingDecal(mark.style.pattern) } } : custom ? { itemStyle: { color: 'rgba(0,0,0,0)', opacity: 1 } } : mark.style.color !== item.color || mark.style.opacity !== (seriesStyle?.fillOpacity ?? config.barFillOpacity ?? 1) ? { itemStyle: { color: mark.style.color, opacity: mark.style.opacity } } : {}),
          label: absorbed ? { show: false } : pointLabel,
          emphasis: { label: absorbed ? { show: false } : pointLabel },
          valueLabel: pointLabel, barWidthIntent: mark.style.width,
        }
      }),
    }
  })
  const titleElement = scene.frameElements.find((item) => item.role === 'title')
  const subtitleElement = scene.frameElements.find((item) => item.role === 'subtitle')
  const footerGraphics = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source').map((item, index, items) => ({ id: `chart-${item.role}`, type: 'text', left: scene.geometry.content.x, bottom: canvas.height - scene.geometry.content.y - scene.geometry.content.height + (items.length - index - 1) * (Math.round(item.style.size * item.style.lineHeight / 100) + scene.document.composition.noteSource), style: { text: item.text, width: scene.geometry.content.width, overflow: 'break', ...graphicTextStyle(item.style) } }))
  const verticalAxis = horizontal ? scene.plot.categoryAxis : scene.plot.valueAxis
  const verticalAxisTitle = verticalAxis.title
  const verticalTitle = verticalAxisTitle?.visible && verticalAxisTitle.text ? [{ id: 'chart-y-axis-title', type: 'text', left: verticalAxis.placement.kind === 'internal' || verticalAxis.placement.side === 'left' ? scene.geometry.content.x : undefined, right: verticalAxis.placement.kind === 'side' && verticalAxis.placement.side === 'right' ? canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined, top: 'middle', rotation: verticalAxis.placement.kind === 'side' && verticalAxis.placement.side === 'right' ? -Math.PI / 2 : Math.PI / 2, style: { text: verticalAxisTitle.text, ...graphicTextStyle(verticalAxisTitle.style), align: 'center', verticalAlign: 'middle' } }] : []
  return {
    animation: true, backgroundColor: scene.document.canvas.background, color: scene.plot.series.map((item) => item.color), textStyle: { fontFamily: scene.document.theme.fontFamily },
    title: { text: titleElement?.text ?? '', subtext: subtitleElement?.text ?? '', left: scene.geometry.content.x, top: Math.max(0, scene.geometry.content.y - 8), textStyle: titleElement ? textStyle(titleElement.style) : undefined, subtextStyle: subtitleElement ? textStyle(subtitleElement.style) : undefined, itemGap: scene.document.composition.titleSubtitle, triggerEvent: true },
    tooltip: { trigger: 'axis', formatter: (input: unknown) => seriesTooltip(input, config, scene.plot.series, (index) => scene.plot.series[0]?.marks[index]?.displayCategory ?? '') },
    legend: { show: Boolean(legendGuide?.visible && legendItems.length), data: legendItems.map((item) => ({ name: item.rendererName, icon: config.legendMarker === 'circle' ? 'circle' : config.legendMarker === 'diamond' ? 'diamond' : config.legendMarker === 'triangle' ? 'triangle' : 'rect', itemStyle: { color: item.color, borderWidth: 0 } })), formatter: formatLegendLabel, ...legendBox, left: legendRail?.x ?? scene.geometry.content.x, top: legendTop, right: legendGuide?.kind === 'categorical-legend' && legendGuide.position === 'right' ? canvas.width - (legendRail?.x ?? 0) - (legendRail?.width ?? 0) : undefined, textStyle: textStyle(config.legendText) },
    grid: { left: plot.x, top: plot.y, right: canvas.width - plot.x - plot.width, bottom: canvas.height - plot.y - plot.height, containLabel: false, outerBoundsMode: 'none' },
    xAxis: horizontal ? renderNativeCartesianAxis(scene, 'value') : renderNativeCartesianAxis(scene, 'category'),
    yAxis: horizontal ? renderNativeCartesianAxis(scene, 'category') : renderNativeCartesianAxis(scene, 'value'),
    series: [...series, ...barReferenceSeries(scene), ...customBarSeries(scene), ...absorbedLabelSeries(scene), ...stackTotalSeries(scene), ...directLabelSeries(scene), ...valueEdgeAffixSeries(scene), ...xEdgeAffixSeries(scene)],
    graphic: [...colorScaleGraphics, ...renderColorLegend(scene.guides, scene.geometry.reservations, config, scene.plot.series.length ? plot : undefined), ...categoryGridGraphics(scene), ...calendarCategoryGraphics(scene), ...verticalTitle, ...footerGraphics, ...directLeaderGraphics(scene)],
  }
}

export function stackTotalSeries(scene: ResolvedNativeBarScene, coordinate = categoryCoordinate) {
  const plot = scene.geometry.plot, config = scene.compatibilityConfig
  const horizontal = scene.plot.orientation === 'horizontal'
  const totals = (scene.plot.totals ?? []).filter((total) => total.value >= scene.plot.valueDomain.min && total.value <= scene.plot.valueDomain.max)
  if (!totals.length) return []
  return [{
    id: `stack-totals:${scene.plot.series[0].id}`, name: '__stack-totals', type: 'custom', coordinateSystem: 'cartesian2d', silent: true, z: 50, tooltip: { show: false },
    data: totals.map(({ categoryIndex, value }) => {
      const category = coordinate(scene, categoryIndex)
      return horizontal ? [value, category] : [category, value]
    }),
    renderItem: ({ dataIndex }: { dataIndex: number }, api: { coord(value: number[]): [number, number]; value(index: number): number }) => {
      const total = totals[dataIndex]
      // The native bar layout can pad a time axis beyond its configured domain.
      const [x, y] = api.coord([api.value(0), api.value(1)])
      const categoryPixel = horizontal ? y : x
      const categoryStart = horizontal ? plot.y : plot.x
      const categoryEnd = categoryStart + (horizontal ? plot.height : plot.width)
      if (!Number.isFinite(x) || !Number.isFinite(y) || categoryPixel < categoryStart || categoryPixel > categoryEnd) return null
      const positive = total.value >= 0
      const anchor = { x: x + (horizontal ? positive ? 6 : -6 : 0), y: y + (horizontal ? 0 : positive ? -6 : 6), align: horizontal ? positive ? 'left' : 'right' : 'center', verticalAlign: horizontal ? 'middle' : positive ? 'bottom' : 'top' }
      const fitted = containStyledValueLabel(anchor, total.displayValue, config.valueText, plot)
      const last = scene.plot.series.findLast((series) => { const value = series.marks[total.categoryIndex]?.value; return value != null && (positive ? value >= 0 : value < 0) })?.marks[total.categoryIndex]
      const moved = fitted.x !== anchor.x || fitted.y !== anchor.y
      return { type: 'text', silent: true, style: { ...graphicTextStyle(config.valueText), ...fitted, text: total.displayValue, ...(moved && last && config.valueLabelAutoContrast !== false ? { fill: contrastText(last.style.color, 4.5, last.style.opacity, config.canvasBackground) } : {}) } }
    },
  }]
}

function barReferenceSeries(scene: ResolvedNativeBarScene) {
  const horizontal = scene.plot.orientation === 'horizontal'
  return (scene.plot.referenceLines ?? []).flatMap((line) => {
    const style = line.style
    const data = line.values.flatMap((value, index) => line.absent?.[index] ? [] : [{ value: horizontal ? [value, categoryCoordinate(scene, index)] : [categoryCoordinate(scene, index), value], sourceSeriesName: line.name, displayCategory: scene.plot.categories[index]?.label, displayColor: line.color }])
    const base = { name: line.name, type: 'line', silent: false, triggerEvent: true, clip: true, connectNulls: line.missing === 'connect', smooth: line.interpolation === 'spline' ? .45 : false, step: line.interpolation === 'step-start' ? 'start' : line.interpolation === 'step-end' ? 'end' : undefined, data }
    return [{ ...base, id: `reference:${line.id}`, showSymbol: style?.showMarker ?? false, symbol: style?.markerShape ?? 'circle', symbolSize: style?.markerSize ?? 8, itemStyle: { color: style?.markerFill ?? '#ffffff', borderColor: style?.markerBorder ?? line.color, borderWidth: style?.markerBorderWidth ?? 2, opacity: style?.fillOpacity ?? 1 }, z: 60, lineStyle: { color: line.color, width: line.width, type: line.type } },
      { ...base, id: `reference-hit:${line.id}`, name: `__hit__:${line.name}`, interactionLayer: 'hit', showSymbol: false, tooltip: { show: false }, z: 100, lineStyle: { color: 'rgba(0,0,0,0)', width: 24 } }]
  })
}
