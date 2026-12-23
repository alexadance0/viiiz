import { verticalAxisTopSpace } from '../../chart-layout/axisLabelPlacement'
import { formatXAxisNumber, formatYAxisNumber } from '../../../core/numberFormat'
import type { NativeXYChartScene, ResolvedSceneGeometry } from '../../../entities/chart/model/ChartScene'
import { axisReservation, type AxisSpec } from '../../chart-layout/axisLayout'
import { resolveFrame } from '../../chart-layout/frameLayout'
import type { Rect } from '../../chart-layout/geometry'
import { guideReservation, type GuideSpec } from '../../chart-layout/guides/types'
import type { LayoutReservation, ResolvedReservation } from '../../chart-layout/reservations'
import { layoutText, plainTextDocument } from '../../chart-layout/textLayout'
import { numericTicks } from '../../chart-layout/axisTicks'
import { legendMarkerWidth, legendSize } from '../../chart-layout/legendLayout'
import { colorScaleReservation } from '../../chart-layout/guides/colorScale'
import { formatNativeXYDateTick } from './compiler'
import { fitCalendarAxis } from '../../../core/chartDateAxis'
import { canvasTextKey } from '../../editor/model/canvasTextEditing'

const railRect = (plot: Rect, side: 'top' | 'right' | 'bottom' | 'left'): Rect => side === 'top'
  ? { x: plot.x, y: plot.y, width: plot.width, height: 0 }
  : side === 'bottom' ? { x: plot.x, y: plot.y + plot.height, width: plot.width, height: 0 }
    : side === 'left' ? { x: plot.x, y: plot.y, width: 0, height: plot.height }
      : { x: plot.x + plot.width, y: plot.y, width: 0, height: plot.height }

function measureAxis(scene: NativeXYChartScene, source: AxisSpec, estimatedPlot: Rect): AxisSpec & { edgeWidth: number } {
  const config = scene.compatibilityConfig
  const scale = source.channel === 'x' ? scene.plot.xScale : scene.plot.yScale
  const minimum = scale.minimum ?? scale.automaticDomain.minimum, maximum = scale.maximum ?? scale.automaticDomain.maximum
  const timeScale = source.timeScale ? fitCalendarAxis(source.timeScale, config, estimatedPlot.width, source.orientation) : undefined
  const values = timeScale?.ticks.map((tick) => tick.value) ?? scale.calendarTicks?.map((tick) => tick.value) ?? numericTicks(minimum, maximum, scale.step)
  const labels = values.map((value, index) => source.channel === 'x'
    ? timeScale ? timeScale.ticks[index].label : scale.calendarTicks ? scale.calendarTicks[index].label : scale.type === 'time' ? formatNativeXYDateTick(new Date(value), scale.timeProfile, scale.dateLabelFormat, index === 0) : formatXAxisNumber(value, config, 'middle')
    : formatYAxisNumber(value, config, source.labels.placement === 'above-grid' && value === minimum ? 'first' : source.labels.placement === 'above-grid' && value === maximum ? 'last' : 'middle'))
  const rotation = source.orientation !== 'horizontal' ? 0 : scale.calendarTicks ? typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0 : source.labels.rotation ?? 0
  const layouts = labels.map((label) => layoutText({ document: plainTextDocument(label, source.labels.style), maxWidth: estimatedPlot.width, rotation }))
  const edgeWidth = source.orientation === 'horizontal' && source.labels.visible && config.centerXAxisLabels
    ? Math.ceil(Math.max(layouts[0]?.rotatedSize.width ?? 0, layouts.at(-1)?.rotatedSize.width ?? 0) / 2) + 2 : 0
  const size = Math.ceil(Math.max(0, ...layouts.map((layout) => source.orientation === 'horizontal' ? layout.rotatedSize.height : layout.rotatedSize.width)))
  const titleLayout = source.title?.visible && source.title.text
    ? layoutText({ document: plainTextDocument(source.title.text, source.title.style), maxWidth: source.orientation === 'horizontal' ? estimatedPlot.width : estimatedPlot.height })
    : undefined
  const title = source.title && titleLayout
    ? {
      ...source.title,
      size: Math.ceil(titleLayout.size.height) + (source.orientation === 'horizontal' ? Math.max(0, source.title.style.size - titleLayout.lineHeight) + 2 : 0),
      text: source.orientation === 'horizontal' ? titleLayout.lines.join('\n') : source.title.text,
    }
    : source.title
  return { ...source, edgeWidth, timeScale, labels: { ...source.labels, size, rotation }, title }
}

function layoutSizeGuide(guide: Extract<GuideSpec, { kind: 'size-scale' }>, plot: Rect, canvasWidth: number, config: NativeXYChartScene['compatibilityConfig']) {
  const padding = 10, inset = 8
  const diameter = Math.max(0, ...guide.items.map((item) => item.diameter))
  const markerX = padding + diameter / 2
  const labelX = padding + diameter + 24
  const availableWidth = Math.min(canvasWidth - inset * 2, Math.max(plot.width - inset * 2, labelX + padding + 90))
  const titleWidth = Math.max(1, availableWidth - padding * 2 - 4)
  const labelWidth = Math.max(1, availableWidth - labelX - padding - 4)
  const measure = (id: string, text: string, weight: number, maxWidth: number) => {
    const key = canvasTextKey({ section: 'legend', x: 0, y: 0, graphic: { id, text } })!
    const style = { ...guide.style, weight, ...config.canvasTextOverrides?.[key]?.style }
    const layout = layoutText({ document: plainTextDocument(text, style), maxWidth })
    const glyphAllowance = Math.max(0, Math.ceil(style.size * 1.15) - layout.lineHeight)
    return { ...layout.size, height: layout.size.height + glyphAllowance, text: layout.lines.join('\n') }
  }
  const title = measure('size-scale-title', guide.title, Math.max(600, guide.style.weight), titleWidth)
  const items = guide.items.toSorted((a, b) => b.diameter - a.diameter).map((item) => {
    const id = `size-scale-value:${item.value}`
    return { ...item, id, textLayout: measure(id, item.label, guide.style.weight, labelWidth) }
  })
  const top = padding + title.height + 10 + (items[0]?.textLayout.height ?? 0) / 2
  const baseline = top + diameter
  let labelBottom = 0
  let width = padding * 2 + title.width + 4
  const rows = items.map(({ textLayout, ...item }, index) => {
    const markerTop = baseline - item.diameter
    const labelY = index === 0 ? markerTop : Math.max(markerTop, labelBottom + 5 + textLayout.height / 2)
    labelBottom = labelY + textLayout.height / 2
    width = Math.max(width, labelX + textLayout.width + padding + 4)
    return { ...item, text: textLayout.text, markerTop, labelY }
  })
  width = Math.ceil(width)
  const height = Math.ceil(Math.max(baseline, labelBottom) + padding)
  const bounds = {
    x: Math.max(inset, Math.min(canvasWidth - width - inset, guide.position.endsWith('right') ? plot.x + plot.width - width - inset : plot.x + inset)),
    y: plot.y + (guide.position.startsWith('bottom') ? Math.max(inset, plot.height - height - inset) : inset),
    width, height,
  }
  return { bounds, padding, markerX, labelX, baseline, title: title.text, rows }
}

export type ResolvedXYScene = NativeXYChartScene & { geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedReservation[]; sizeGuideLayout?: ReturnType<typeof layoutSizeGuide> }

export function resolveNativeXYScene(scene: NativeXYChartScene): ResolvedXYScene {
  const { canvas, composition } = scene.document
  let markerInset = 0
  for (const series of scene.plot.series) for (const { marker } of series.points) {
    markerInset = Math.max(markerInset, Math.ceil((marker.size + marker.strokeWidth) * 1.12 / 2))
  }
  const minimum = composition.minimumPlotInsets
  // Symbols centred on the domain boundary extend past the plot, but must stay on the canvas.
  const spacing = { ...composition, minimumPlotInsets: {
    top: Math.max(markerInset, minimum?.top ?? 0),
    right: Math.max(markerInset, minimum?.right ?? 0),
    bottom: Math.max(markerInset, minimum?.bottom ?? 0),
    left: Math.max(markerInset, minimum?.left ?? 0),
  } }
  const initial = resolveFrame({ canvas, spacing })
  let xAxis = measureAxis(scene, scene.plot.xAxis, initial.plot)
  if (xAxis.edgeWidth) {
    spacing.minimumPlotInsets.left = Math.max(spacing.minimumPlotInsets.left, xAxis.edgeWidth)
    spacing.minimumPlotInsets.right = Math.max(spacing.minimumPlotInsets.right, xAxis.edgeWidth)
  }
  const yAxis = measureAxis(scene, scene.plot.yAxis, initial.plot)
  const reservations: LayoutReservation[] = []
  const header = scene.frameElements.filter((item) => item.role === 'title' || item.role === 'subtitle')
  if (header.length) reservations.push({ id: 'frame:header', side: 'top', size: header.reduce((sum, item, index) => sum + layoutText({ document: plainTextDocument(item.text, item.style), maxWidth: initial.content.width }).size.height + (index ? scene.document.composition.titleSubtitle : 0), 0), gap: scene.document.composition.headerPlot, mode: 'outside', priority: 10 })
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source')
  if (footer.length) reservations.push({ id: 'frame:footer', side: 'bottom', size: footer.reduce((sum, item, index) => sum + layoutText({ document: plainTextDocument(item.text, item.style), maxWidth: initial.content.width }).size.height + (index ? scene.document.composition.noteSource : 0), 0), gap: scene.document.composition.plotFooter, mode: 'outside', priority: 10 })
  const legend = scene.guides.find((guide) => guide.kind === 'categorical-legend')
  if (legend?.visible) {
    const labels = legend.items.filter((item) => item.visible).map((item) => item.label)
    if (labels.length) {
      const config = scene.compatibilityConfig
      const markerWidth = legendMarkerWidth(config.legendMarker, false)
      const size = legendSize(labels, config.legendText, initial.content, legend.position, markerWidth)
      const reservation = guideReservation(legend, size, scene.document.composition.legendPlot, 20)
      if (reservation) reservations.push(reservation)
    }
  }
  const xReservation = axisReservation(xAxis, 50), yReservation = axisReservation(yAxis, 50)
  if (xReservation) reservations.push(xReservation)
  if (yReservation) reservations.push(yReservation)
  if (yAxis.labels.visible) reservations.push({ id: 'axis:y-edge-top', side: 'top', size: verticalAxisTopSpace(yAxis), gap: 0, mode: 'outside', priority: 55 })
  let frame = resolveFrame({ canvas, spacing, reservations })
  const scale = scene.guides.find((guide) => guide.kind === 'color-scale')
  const scaleReservation = scale && colorScaleReservation(scale, scene.compatibilityConfig, frame.plot.width)
  if (scaleReservation) {
    reservations.push(scaleReservation)
    frame = resolveFrame({ canvas, spacing, reservations })
  }
  if (xAxis.timeScale || xAxis.title?.visible && xAxis.title.text) {
    xAxis = measureAxis(scene, scene.plot.xAxis, frame.plot)
    const revised = axisReservation(xAxis, 50), index = reservations.findIndex((item) => item.id === 'axis:x')
    if (revised && index >= 0) reservations[index] = revised
    frame = resolveFrame({ canvas, spacing, reservations })
  }
  const reservationGeometry = Object.fromEntries(frame.resolvedReservations.map(({ reservation, bounds }) => [reservation.id, bounds]))
  const axes = {
    x: reservationGeometry['axis:x'] ?? railRect(frame.plot, xAxis.placement.kind === 'side' ? xAxis.placement.side : 'bottom'),
    y: reservationGeometry['axis:y'] ?? railRect(frame.plot, yAxis.placement.kind === 'side' ? yAxis.placement.side : 'left'),
  }
  const guideGeometry: Record<string, Rect> = {}
  const sizeGuide = scene.guides.find((guide) => guide.kind === 'size-scale' && guide.visible)
  const sizeGuideLayout = sizeGuide?.kind === 'size-scale' ? layoutSizeGuide(sizeGuide, frame.plot, frame.canvas.width, scene.compatibilityConfig) : undefined
  if (sizeGuide && sizeGuideLayout) guideGeometry[sizeGuide.id] = sizeGuideLayout.bounds
  return { ...scene, sizeGuideLayout, plot: { ...scene.plot, xAxis, yAxis, xScale: { ...scene.plot.xScale, calendarTicks: xAxis.timeScale?.ticks ?? scene.plot.xScale.calendarTicks } }, resolvedReservations: frame.resolvedReservations, geometry: { canvas: frame.canvas, content: frame.content, plot: frame.plot, reservations: reservationGeometry, axes, elements: {}, guides: guideGeometry } }
}
