import { verticalAxisTopSpace } from '../../chart-layout/axisLabelPlacement'
import { formatHorizontalValue, formatXAxisNumber, formatYAxisNumber } from '../../../core/numberFormat'
import { measureTextWidth } from '../../../core/textMetrics'
import type { CartesianAreaPlotScene, CartesianBarPlotScene, CartesianIntervalPlotScene, CartesianLinePlotScene, CartesianSmoothingPlotScene, ComparisonStemPlotScene, NativeChartScene, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { axisReservation, categoryAxisFraction, categoryLabelRotation, type AxisSpec } from '../../chart-layout/axisLayout'
import { fitCalendarAxis } from '../../../core/chartDateAxis'
import { resolveFrame } from '../../chart-layout/frameLayout'
import type { Rect } from '../../chart-layout/geometry'
import { colorScaleReservation } from '../../chart-layout/guides/colorScale'
import { guideReservation } from '../../chart-layout/guides/types'
import type { LayoutReservation } from '../../chart-layout/reservations'
import { layoutText, plainTextDocument } from '../../chart-layout/textLayout'
import { numericTicks } from '../../chart-layout/axisTicks'
import { legendMarkerWidth, legendSize } from '../../chart-layout/legendLayout'
import { aboveDirectLabelPlan, MAX_DIRECT_LABEL_RAIL_FRACTION, stackedLabelGap } from '../../chart-layout/directLabelLayout'
import { LINE_INSET_RIGHT_WIDTH } from '../../../core/types'
import { isMarimekkoChart, supportsDateLineInset } from '../../../core/chartKinds'
import { splineValueDomain } from '../line/splineScale'
import type { NativeLineChartScene } from '../../../entities/chart/model/ChartScene'

type NativeCartesianScene = NativeChartScene & { plot: CartesianBarPlotScene | ComparisonStemPlotScene | CartesianLinePlotScene | CartesianAreaPlotScene | CartesianSmoothingPlotScene | CartesianIntervalPlotScene }
const lineHeight = (style: AxisSpec['labels']['style']) => Math.round(style.size * style.lineHeight / 100)
const orientation = (scene: NativeCartesianScene) => scene.plot.kind === 'bar' || scene.plot.kind === 'comparison-stem' ? scene.plot.orientation : 'vertical'
const railRect = (plot: Rect, side: 'top' | 'right' | 'bottom' | 'left'): Rect => side === 'top'
  ? { x: plot.x, y: plot.y, width: plot.width, height: 0 }
  : side === 'bottom' ? { x: plot.x, y: plot.y + plot.height, width: plot.width, height: 0 }
    : side === 'left' ? { x: plot.x, y: plot.y, width: 0, height: plot.height }
      : { x: plot.x + plot.width, y: plot.y, width: 0, height: plot.height }

export function measuredAxis(scene: NativeCartesianScene, source: AxisSpec, estimatedPlot: Rect): AxisSpec {
  const config = scene.compatibilityConfig
  if (source.channel === 'category') {
    const length = source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height
    const temporalBars = scene.plot.kind === 'bar' && scene.plot.categories.length > 0 && config.kind !== 'heatmap' && Boolean(source.timeScale)
    const visibleCategories = source.timeScale ? scene.plot.categories.filter(({ value }) => value instanceof Date && +value >= source.timeScale!.min && +value <= source.timeScale!.max).length : scene.plot.categories.length
    const pointSeries = scene.plot.kind === 'smoothing' ? scene.plot.layers : scene.plot.kind === 'line' || scene.plot.kind === 'area' || scene.plot.kind === 'interval' ? scene.plot.series : []
    const labelInset = (side: 'left' | 'right') => Math.max(0, ...pointSeries.flatMap((series) => series.points.filter((point) => point.label.visible && (point.label.position === side || point.label.position !== 'left' && point.label.position !== 'right' && point.categoryIndex === (side === 'left' ? 0 : scene.plot.categories.length - 1))).flatMap((point) => point.label.text.split('\n').map((line) => { const lateral = point.label.position === side; return measureTextWidth(line, point.label.style.size, point.label.style.fontFamily, point.label.style.weight) * (lateral ? 1 : .5) + (lateral ? point.marker.size / 2 + 8 : 5) }))))
    const edgeLabelInset = config.minimumPlotInsets && source.labels.visible && !source.timeScale
      ? Math.max(0, ...[scene.plot.categories[0], scene.plot.categories.at(-1)].flatMap((category) => category ? [layoutText({ document: plainTextDocument(category.label, source.labels.style), maxWidth: length, rotation: source.labels.rotation }).rotatedSize[source.orientation === 'horizontal' ? 'width' : 'height'] / 2 + 6] : []))
      : 0
    const inset = temporalBars
      ? Math.min(.25, Math.max(20, visibleCategories ? length / visibleCategories * (scene.plot.kind === 'bar' ? scene.plot.barWidth : 0) / 200 + 6 : 0) / Math.max(1, length))
      : Math.max(Math.min(.04, 20 / Math.max(1, length)), Math.min(.25, edgeLabelInset / Math.max(1, length)))
    const useInset = config.kind !== 'bump' && (scene.plot.categoryPlacement === 'point' || scene.plot.kind === 'comparison-stem' || temporalBars)
    const start = Math.max(inset, config.sharedXPointInset ?? 0, Math.min(.12, labelInset('left') / Math.max(1, length)))
    const end = Math.max(inset, config.sharedXPointInset ?? 0, Math.min(.12, labelInset('right') / Math.max(1, length)))
    source = { ...source, pointInset: useInset ? Math.max(start, end) : undefined, pointInsetStart: useInset ? start : undefined, pointInsetEnd: useInset ? end : undefined }
    const dateAxis = source.timeScale ? fitCalendarAxis(source.timeScale, config, source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height, source.orientation) : undefined
    const calendarTicks = source.calendarTicks
    if (dateAxis || calendarTicks) {
      const labels = (dateAxis?.ticks ?? calendarTicks!).map((tick) => tick.label)
      const length = source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height
      const rotation = source.orientation !== 'horizontal' ? 0
        : Object.keys(config.categoryLabelOverrides?.x ?? {}).length && config.xAxisLabelOverflow === 'wrap'
          ? categoryLabelRotation(labels, source.labels.style, labels.map(() => length / Math.max(1, labels.length) - 8), config.xAxisLabelRotate)
          : typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0
      const size = Math.ceil(Math.max(0, ...labels.map((label) => layoutText({ document: plainTextDocument(label, source.labels.style), maxWidth: estimatedPlot.width, rotation }).rotatedSize[source.orientation === 'horizontal' ? 'height' : 'width'])))
      const title = source.title && { ...source.title, size: Math.ceil(layoutText({ document: plainTextDocument(source.title.text, source.title.style), maxWidth: length, rotation: source.orientation === 'vertical' ? 90 : 0 }).rotatedSize[source.orientation === 'horizontal' ? 'height' : 'width']) }
      if (config.kind !== 'bump' && dateAxis && config.centerXAxisLabels && source.orientation === 'horizontal' && source.labels.visible) {
        const availableRight = (config.canvasWidth ?? scene.document.canvas.width) - estimatedPlot.x - estimatedPlot.width
        const edgeInset = Math.max(0, ...[dateAxis.ticks[0], dateAxis.ticks.at(-1)].map((tick, index) => {
          if (!tick) return 0
          const width = layoutText({ document: plainTextDocument(tick.label, source.labels.style), maxWidth: length, rotation }).rotatedSize.width
          return (width / 2 + 2 - (index ? availableRight : estimatedPlot.x)) / Math.max(1, length)
        }))
        source = { ...source, pointInset: Math.max(source.pointInset ?? 0, Math.min(.25, edgeInset)), pointInsetStart: Math.max(source.pointInsetStart ?? 0, Math.min(.25, edgeInset)), pointInsetEnd: Math.max(source.pointInsetEnd ?? 0, Math.min(.25, edgeInset)) }
      }
      return { ...source, timeScale: dateAxis, labels: { ...source.labels, size, rotation }, title }
    }
    // Edge units are drawn separately and must not rotate or widen every category label.
    const measuredLabel = (category: typeof scene.plot.categories[number]) => source.orientation === 'horizontal' && typeof category.value === 'number' && config.xAxisAffixScope != null && config.xAxisAffixScope !== 'all'
      ? formatXAxisNumber(category.value, config, 'middle') : category.label
    const slot = (source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height) / Math.max(1, scene.plot.categories.length)
    const naturalWidth = Math.max(0, ...scene.plot.categories.flatMap((category) => measuredLabel(category).split('\n').map((line) => measureTextWidth(line, source.labels.style.size, source.labels.style.fontFamily, source.labels.style.weight))))
    const dateCategories = scene.plot.categories.some((category) => category.value instanceof Date)
    const requestedStride = Math.max(1, Math.round(config.xAxisStep ?? 1))
    const displayed = scene.plot.categories.flatMap((category, index) => {
      if (!measuredLabel(category)) return []
      const interval = 'categoryLabelPlan' in scene.plot ? scene.plot.categoryLabelPlan.interval : undefined
      return typeof interval === 'function' && !interval(index) || typeof interval === 'number' && index % (interval + 1) !== 0 ? [] : [index]
    })
    const dateSlots = new Map(displayed.map((index, ordinal) => {
      const previous = ordinal ? index - displayed[ordinal - 1] : Infinity
      const next = ordinal + 1 < displayed.length ? displayed[ordinal + 1] - index : Infinity
      const gap = Math.min(previous, next)
      return [index, Number.isFinite(gap) ? slot * gap : estimatedPlot.width]
    }))
    const slots = scene.plot.categories.map((category, index) => ('span' in category && category.span ? (source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height) * (category.span.end - category.span.start) / 100 : dateCategories ? dateSlots.get(index) ?? estimatedPlot.width : slot * requestedStride) - 8)
    const rotation = source.orientation !== 'horizontal' ? 0
      : dateCategories && (config.xAxisLabelRotate == null || config.xAxisLabelRotate === 'auto')
        ? categoryLabelRotation(scene.plot.categories.map((category, index) => dateSlots.has(index) ? measuredLabel(category) : ''), source.labels.style, slots, 'auto') ? 45 : 0
        : categoryLabelRotation(scene.plot.categories.map((category, index) => 'span' in category && slots[index] < lineHeight(source.labels.style) ? '' : measuredLabel(category)), source.labels.style, slots, config.xAxisLabelRotate)
    const constrained = config.xAxisLabelOverflow === 'wrap' || config.xAxisLabelOverflow === 'truncate'
    const wordWidth = Math.max(0, ...scene.plot.categories.flatMap((category) => measuredLabel(category).split(/\s+/).map((word) => measureTextWidth(word, source.labels.style.size, source.labels.style.fontFamily, source.labels.style.weight))))
    const sideWidth = Math.max(20, wordWidth + 4, Math.min(naturalWidth + 4, estimatedPlot.width * .32))
    const maxWidth = !constrained || rotation ? Math.max(naturalWidth + 4, 1)
      : source.orientation === 'vertical' ? sideWidth : Math.max(20, slot - 8)
    const layouts = scene.plot.categories.map((category, index) => {
      const span = scene.plot.kind === 'bar' && source.orientation === 'horizontal' ? scene.plot.categories[index].span : undefined
      const width = span && config.xAxisLabelOverflow === 'wrap' ? Math.max(1, estimatedPlot.width * (span.end - span.start) / 100 - 8) : maxWidth
      const label = span && estimatedPlot.width * (span.end - span.start) / 100 - 8 < lineHeight(source.labels.style) ? '' : measuredLabel(category)
      const layout = layoutText({ document: plainTextDocument(label, source.labels.style), maxWidth: width, rotation, wrap: config.xAxisLabelOverflow === 'wrap' && !rotation, breakWords: false })
      return span && !rotation ? { ...layout, rotatedSize: { ...layout.rotatedSize, height: Math.min(layout.rotatedSize.height, lineHeight(source.labels.style) * 3) } } : layout
    })
    const size = source.orientation === 'vertical' && constrained ? maxWidth : Math.ceil(Math.max(0, ...layouts.map((layout) => source.orientation === 'horizontal' ? layout.rotatedSize.height : layout.rotatedSize.width)))
    const title = source.title && { ...source.title, size: Math.ceil(layoutText({ document: plainTextDocument(source.title.text, source.title.style), maxWidth: Math.max(1, source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height), rotation: source.orientation === 'vertical' ? 90 : 0 }).rotatedSize[source.orientation === 'horizontal' ? 'height' : 'width']) }
    return { ...source, labels: { ...source.labels, size, rotation }, title }
  }
  const formatter = orientation(scene) === 'horizontal' && !(isMarimekkoChart(config.kind) && scene.plot.kind === 'bar' && scene.plot.stacking === 'normalized') ? formatHorizontalValue : formatYAxisNumber
  const { min, max, step } = scene.plot.valueDomain
  const labels = numericTicks(min, max, step).map((value) => formatter(value, config, source.labels.placement === 'above-grid' && value === min ? 'first' : source.labels.placement === 'above-grid' && value === max ? 'last' : 'middle'))
  const size = source.orientation === 'horizontal'
    ? lineHeight(source.labels.style)
    : Math.ceil(Math.max(0, ...labels.map((label) => measureTextWidth(label, source.labels.style.size, source.labels.style.fontFamily, source.labels.style.weight))))
  const title = source.title && { ...source.title, size: lineHeight(source.title.style) * Math.max(1, source.title.text.split('\n').length) }
  return { ...source, labels: { ...source.labels, size }, title }
}

type SplineDomain = { min: number; max: number; step: number }
type SplineScaleState = { history: SplineDomain[]; floor?: SplineDomain }

export function resolveNativeCartesianScene(sourceScene: NativeChartScene, extraReservations: LayoutReservation[] = [], splineState: SplineScaleState = { history: [] }): ResolvedScene & NativeCartesianScene {
  if (sourceScene.plot.kind === 'slope') throw new Error('Slope requires its dedicated layout.')
  const scene = sourceScene as NativeCartesianScene
  const config = scene.compatibilityConfig
  const initial = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition })
  let categoryAxis = measuredAxis(scene, scene.plot.categoryAxis, initial.plot)
  let valueAxis = measuredAxis(scene, scene.plot.valueAxis, initial.plot)
  const directGuide = scene.guides.find((guide) => guide.kind === 'direct-series')
  if (orientation(scene) === 'horizontal' && directGuide?.visible && directGuide.placement !== 'above' && valueAxis.placement.kind === 'side' && valueAxis.placement.side === 'top') {
    const directHeight = Math.max(...directGuide.items.filter((item) => item.visible).map((item) => lineHeight(item.style)))
    valueAxis = { ...valueAxis, labels: { ...valueAxis.labels, gap: valueAxis.labels.gap + directHeight + scene.document.composition.directLabelPlot } }
  }
  const reservations: LayoutReservation[] = [...extraReservations]
  let directPairs: Array<{ index: number; width: number }> | undefined
  const header = scene.frameElements.filter((item) => item.role === 'title' || item.role === 'subtitle')
  if (header.length) {
    const height = header.reduce((sum, item, index) => sum + layoutText({ document: plainTextDocument(item.text, item.style), maxWidth: initial.content.width }).size.height + (index ? scene.document.composition.titleSubtitle : 0), 0)
    reservations.push({ id: 'frame:header', side: 'top', size: height, gap: scene.document.composition.headerPlot, mode: 'outside', priority: 10 })
  }
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source')
  if (footer.length) {
    const height = footer.reduce((sum, item, index) => sum + layoutText({ document: plainTextDocument(item.text, item.style), maxWidth: initial.content.width }).size.height + (index ? scene.document.composition.noteSource : 0), 0)
    reservations.push({ id: 'frame:footer', side: 'bottom', size: height, gap: scene.document.composition.plotFooter, mode: 'outside', priority: 10 })
  }
  const zoom = config.lineInset
  if (supportsDateLineInset(config.kind) && scene.plot.kind === 'line' && scene.plot.dateAxis && zoom?.placement === 'right' && zoom.xField === config.xField) {
    const from = Math.max(zoom.from, scene.plot.dateAxis.min), to = Math.min(zoom.to, scene.plot.dateAxis.max)
    const { width } = initial.content
    if (from < to) {
      const percent = zoom.rightWidthPercent ?? LINE_INSET_RIGHT_WIDTH.default
      // Reserve the inset after the legend so a horizontal legend spans both plots.
      reservations.push({ id: 'line-inset:right', side: 'right', size: Math.floor(width * percent / 100), gap: Math.min(48, width * .08), mode: 'outside', priority: 21 })
    }
  }
  for (const guide of scene.guides) {
    if (guide.kind === 'color-scale') {
      const reservation = colorScaleReservation(guide, config, initial.content.width)
      if (reservation) reservations.push(reservation)
    } else if (guide.kind === 'categorical-legend') {
      const items = guide.items.filter((item) => item.visible)
      if (!items.length) continue
      const nativeBarLegend = scene.plot.kind === 'bar' || scene.plot.kind === 'comparison-stem'
      const markerWidth = nativeBarLegend ? 10 : legendMarkerWidth(config.legendMarker, items.some((item) => item.target.kind === 'group' || item.marker?.kind !== 'point'))
      const size = legendSize(items.map((item) => item.label), config.legendText, initial.content, guide.position, markerWidth)
      const reservation = guideReservation(guide, size, scene.document.composition.legendPlot, 20)
      if (reservation) reservations.push(reservation)
    } else if (guide.kind === 'direct-series') {
      const items = guide.items.filter((item) => item.visible)
      if (!items.length) continue
      if (guide.placement === 'above') {
        const plan = aboveDirectLabelPlan(items, initial.content.width)
        const reservation = guideReservation(guide, Math.min(plan.height, initial.content.height * .4), config.directLabelGap ?? 14, 60)
        if (reservation) reservations.push(reservation)
      } else if (orientation(scene) === 'horizontal') {
        const availableWidth = Math.max(40, initial.content.width / items.length - 12)
        const height = Math.max(...items.map((item) => {
          return layoutText({ document: plainTextDocument(`${item.label}${item.note ? `\n${item.note}` : ''}`, item.style), maxWidth: availableWidth, wrap: true }).size.height
        }))
        reservations.push({ id: `guide:${guide.id}`, side: 'top', size: Math.ceil(height), gap: scene.document.composition.directLabelPlot, mode: 'outside', priority: 60 })
      } else {
        const plot = scene.plot
        const sidePointLabels = plot.kind === 'comparison-stem' && guide.placement === 'outside-axis'
        const anchoredSide = sidePointLabels || isMarimekkoChart(config.kind)
        const pointSeries = plot.kind === 'line' || plot.kind === 'interval' ? plot.series : plot.kind === 'smoothing' ? plot.layers : []
        const dateAxis = 'dateAxis' in plot ? plot.dateAxis : undefined
        const nameWidth = (item: typeof items[number]) => Math.max(...[item.label, item.note ?? ''].flatMap((text) => text.split('\n').map((line) => measureTextWidth(line, item.style.size, item.style.fontFamily, item.style.weight))))
        const labelGap = plot.kind === 'bar' ? stackedLabelGap(scene.document.composition.directLabelPlot, plot.stacking !== 'none', items.length) : scene.document.composition.directLabelPlot
        if (pointSeries.length && guide.placement !== 'outside-axis') {
          directPairs = items.flatMap((item) => {
            const series = pointSeries.find((candidate) => candidate.id === item.seriesId)
            if (!series) return []
            const visible = series.points.filter((point) => point.value != null && (!dateAxis || !(point.category instanceof Date) || +point.category >= dateAxis.min && +point.category <= dateAxis.max))
            const point = guide.side === 'left' ? visible[0] : visible.at(-1)
            if (!point) return []
            const lateral = point.label.visible && point.label.position === guide.side && point.label.text.trim()
            const valueWidth = lateral ? Math.max(...point.label.text.split('\n').map((line) => measureTextWidth(line, point.label.style.size, point.label.style.fontFamily, point.label.style.weight))) : 0
            const markers = point.marker.visible || (config.seriesStyles[series.name]?.showValueLabelMarkers ?? config.showValueLabelMarkers) !== false
            const distance = lateral ? Math.max(labelGap, valueWidth + Math.max(5, (markers ? point.marker.size / 2 : 0) + 4) + 6) : labelGap
            return [{ index: point.categoryIndex, width: nameWidth(item) + distance + 2 }]
          })
        }
        const width = directPairs?.length
          ? Math.min(initial.content.width * .45, Math.max(...directPairs.map((pair) => pair.width)))
          : Math.min(initial.content.width * MAX_DIRECT_LABEL_RAIL_FRACTION, Math.max(config.kind === 'bump' ? 0 : 80, ...items.map(nameWidth)) + (anchoredSide ? 0 : labelGap))
        const markerRadius = sidePointLabels ? plot.series.reduce((radius, series) =>
          series.points.reduce((maximum, { marker }) => Math.max(maximum, (marker.size + marker.strokeWidth) / 2), radius), 0) : 0
        const gap = anchoredSide ? scene.document.composition.directLabelPlot + markerRadius : 0
        const reservation = guideReservation(guide, width, gap, config.kind === 'bump' ? 60 : 30)
        if (reservation) reservations.push(reservation)
      }
    }
  }
  const categoryReservation = axisReservation(categoryAxis, 50)
  const valueReservation = axisReservation(valueAxis, 50)
  if (categoryReservation) reservations.push(categoryReservation)
  if (valueReservation) reservations.push(valueReservation)
  if (orientation(scene) === 'vertical' && valueAxis.labels.visible) {
    reservations.push({ id: 'axis:value-edge-top', side: 'top', size: verticalAxisTopSpace(valueAxis), gap: 0, mode: 'outside', priority: 55 })
  }
  if (orientation(scene) === 'horizontal' && valueAxis.labels.visible) {
    const formatter = isMarimekkoChart(config.kind) && scene.plot.kind === 'bar' && scene.plot.stacking === 'normalized' || scene.plot.kind === 'area' && scene.plot.stacking === 'normalized' ? formatYAxisNumber : formatHorizontalValue
    const edge = Math.ceil(Math.max(...[scene.plot.valueDomain.min, scene.plot.valueDomain.max].map((value) => measureTextWidth(formatter(value, config, 'middle'), valueAxis.labels.style.size, valueAxis.labels.style.fontFamily, valueAxis.labels.style.weight))) / 2) + 10
    const categorySide = categoryAxis.placement.kind === 'side' ? categoryAxis.placement.side : undefined
    if (categorySide !== 'left' && (categoryAxis.labels.visible || categoryAxis.title?.visible || categoryAxis.ticks.visible)) reservations.push({ id: 'axis:value-edge-left', side: 'left', size: edge, gap: 0, mode: 'outside', priority: 55 })
    if (categorySide !== 'right') reservations.push({ id: 'axis:value-edge-right', side: 'right', size: edge, gap: 0, mode: 'outside', priority: 55 })
  }
  let frame = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition, reservations })
  const horizontalScale = scene.guides.find((guide) => guide.kind === 'color-scale' && (guide.position === 'top' || guide.position === 'bottom'))
  if (horizontalScale?.kind === 'color-scale') {
    const measured = colorScaleReservation(horizontalScale, config, frame.plot.width)
    const index = reservations.findIndex((reservation) => reservation.id === `guide:${horizontalScale.id}`)
    if (measured && index >= 0) {
      reservations[index] = measured
      frame = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition, reservations })
    }
  }
  // Rotation and wrapping depend on the space left after guides and axes.
  for (let pass = 0; (categoryAxis.orientation === 'horizontal' || categoryAxis.timeScale) && pass < (directPairs?.length ? 6 : 2); pass += 1) {
    categoryAxis = measuredAxis(scene, scene.plot.categoryAxis, frame.plot)
    const revised = axisReservation(categoryAxis, 50)
    const index = reservations.findIndex((item) => item.id === 'axis:category')
    if (index >= 0 && revised) reservations[index] = revised
    const directIndex = reservations.findIndex((item) => item.id === 'guide:direct-series')
    if (directPairs?.length && directIndex >= 0 && directGuide?.kind === 'direct-series') {
      const needed = Math.max(...directPairs.map((pair) => {
        const fraction = categoryAxisFraction(scene.plot.categories, categoryAxis, pair.index, scene.plot.categoryPlacement)
        const inset = frame.plot.width * Math.max(0, directGuide.side === 'left' ? fraction : 1 - fraction)
        return pair.width - inset
      }))
      reservations[directIndex] = { ...reservations[directIndex], size: Math.max(1, Math.min(initial.content.width * .45, Math.ceil(needed))) }
    }
    frame = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition, reservations })
  }
  const reservationGeometry = Object.fromEntries(frame.resolvedReservations.map(({ reservation, bounds }) => [reservation.id, bounds]))
  const axes = {
    category: reservationGeometry['axis:category'] ?? railRect(frame.plot, categoryAxis.placement.kind === 'side' ? categoryAxis.placement.side : 'bottom'),
    value: reservationGeometry['axis:value'] ?? railRect(frame.plot, valueAxis.placement.kind === 'side' ? valueAxis.placement.side : 'left'),
  }
  const elements: Record<string, Rect> = {}
  const categoryRail = axes.category
  scene.plot.categories.forEach((category, index) => {
    if (categoryAxis.timeScale) {
      const fraction = categoryAxisFraction(scene.plot.categories, categoryAxis, index)
      const size = layoutText({ document: plainTextDocument(category.label, categoryAxis.labels.style), maxWidth: frame.content.width, rotation: categoryAxis.labels.rotation }).rotatedSize
      const center = orientation(scene) === 'vertical' ? frame.plot.x + fraction * frame.plot.width : frame.plot.y + ((config.categoryAxisInverse ?? true) ? fraction : 1 - fraction) * frame.plot.height
      elements[`category-label:${category.id}`] = orientation(scene) === 'vertical'
        ? { x: center - size.width / 2, y: categoryRail.y, width: size.width, height: categoryRail.height }
        : { x: categoryRail.x, y: center - size.height / 2, width: categoryRail.width, height: size.height }
      return
    }
    if (orientation(scene) === 'vertical') {
      if (scene.plot.categoryPlacement === 'point') {
        const center = frame.plot.x + frame.plot.width * categoryAxisFraction(scene.plot.categories, categoryAxis, index, 'point')
        const width = Math.min(frame.content.width, Math.ceil(layoutText({ document: plainTextDocument(category.label, categoryAxis.labels.style), maxWidth: frame.content.width, rotation: categoryAxis.labels.rotation }).rotatedSize.width))
        const x = Math.max(frame.content.x, Math.min(center - width / 2, frame.content.x + frame.content.width - width))
        elements[`category-label:${category.id}`] = { x, y: categoryRail.y, width, height: categoryRail.height }
        return
      }
      const inset = categoryAxis.pointInset ?? 0
      const width = frame.plot.width * (1 - 2 * inset) / Math.max(1, scene.plot.categories.length)
      const span = scene.plot.kind === 'bar' ? scene.plot.categories[index].span : undefined
      elements[`category-label:${category.id}`] = { x: frame.plot.x + (span ? span.start / 100 * frame.plot.width : inset * frame.plot.width + index * width), y: categoryRail.y, width: span ? (span.end - span.start) / 100 * frame.plot.width : width, height: categoryRail.height }
    } else {
      const inset = categoryAxis.pointInset ?? 0
      const height = frame.plot.height * (1 - 2 * inset) / Math.max(1, scene.plot.categories.length)
      const span = scene.plot.kind === 'bar' ? scene.plot.categories[index].span : undefined
      const start = span ? (config.categoryAxisInverse ?? true) ? span.start : 100 - span.end : 0
      elements[`category-label:${category.id}`] = { x: categoryRail.x, y: frame.plot.y + (span ? start / 100 * frame.plot.height : inset * frame.plot.height + index * height), width: categoryRail.width, height: span ? (span.end - span.start) / 100 * frame.plot.height : height }
    }
  })
  const resolved = { ...scene, plot: { ...scene.plot, ...('dateAxis' in scene.plot ? { dateAxis: categoryAxis.timeScale } : {}), categoryAxis, valueAxis, ...('categoryLabelPlan' in scene.plot ? { categoryLabelPlan: { ...scene.plot.categoryLabelPlan, rotation: categoryAxis.labels.rotation ?? 0 } } : {}) }, resolvedReservations: frame.resolvedReservations, geometry: { canvas: frame.canvas, content: frame.content, plot: frame.plot, reservations: reservationGeometry, axes, elements, guides: {} } } as ResolvedScene & NativeCartesianScene
  // shortcut: stop after 24 passes; replace with a bounded conservative solver if rounding does not converge.
  if (resolved.plot.kind === 'line' && splineState.history.length < 24) {
    let next = splineValueDomain(resolved as NativeLineChartScene & { geometry: ResolvedScene['geometry'] })
    const current = resolved.plot.valueDomain
    const same = (a: SplineDomain, b: SplineDomain) => a.min === b.min && a.max === b.max && a.step === b.step
    let floor = splineState.floor
    if (next && !floor) {
      const cycle = splineState.history.findIndex((domain) => same(domain, next!))
      if (cycle >= 0 && !same(current, next)) {
        const domains = [...splineState.history.slice(cycle), current, next]
        floor = { min: Math.min(...domains.map((domain) => domain.min)), max: Math.max(...domains.map((domain) => domain.max)), step: Math.max(...domains.map((domain) => domain.step)) }
      }
    }
    if (next && floor) next = { min: config.yAxisMin != null ? next.min : Math.min(next.min, floor.min), max: config.yAxisMax != null ? next.max : Math.max(next.max, floor.max), step: config.yAxisStep ?? Math.max(next.step, floor.step) }
    if (next && !same(current, next)) return resolveNativeCartesianScene({ ...scene, plot: { ...scene.plot, valueDomain: next } } as NativeChartScene, extraReservations, { history: [...splineState.history, current], floor })
  }
  return resolved
}

export const resolveNativeBarScene = resolveNativeCartesianScene
