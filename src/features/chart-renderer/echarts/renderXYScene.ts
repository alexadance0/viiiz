import { lastNumericTick, numericEdgeTicks } from '../../chart-layout/axisTicks'
import { seriesMissingMode } from '../../../core/smartLabels'
import { segmentColorStops } from '../../../core/colorEncoding'
import { axisAffixHalo } from './axisAffixHalo'
import { legendBoxOptions, legendLabelText, legendMarkerWidth } from '../../chart-layout/legendLayout'
import { layoutColorScale } from '../../chart-layout/guides/colorScale'
import { renderColorScale } from './renderColorScale'
import { continuousDateLabel } from '../../../core/chartDateAxis'
import { valueLabelAlignment } from '../../../core/chartLabels'
import { axisAffixApplies, formatXAxisNumber, formatYAxisNumber } from '../../../core/numberFormat'
import type { ChartTextStyle } from '../../../core/types'
import type { XYQuadrantLayerScene, XYReferenceLineScene, XYSeriesScene, XYTrendLayerScene } from '../../../entities/chart/model/ChartScene'
import type { ResolvedXYScene } from '../../chart-types/xy/layout'
import { gridLabelTicks, labelsAboveGrid, verticalAxisLabelPlacement } from '../../chart-layout/axisLabelPlacement'
import { renderExtendedZeroLine, zeroLineGutters } from './renderZeroLine'
import { axisLabelRailSize } from '../../chart-layout/axisLayout'
import { renderTimeAxis } from './renderTimeAxis'
import { tooltipTable } from './chartTooltip'
import { layoutScatterValueLabels } from '../../chart-layout/scatterValueLabels'
import { markerGraphic } from './markerGraphic'

const textStyle = (style: ChartTextStyle) => ({ color: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: style.align })
const graphicTextStyle = (style: ChartTextStyle) => { const { color, ...rest } = textStyle(style); return { ...rest, fill: color } }
const pointLabelPlacement = (position: 'top' | 'right' | 'bottom' | 'left') => ({ align: position === 'left' ? 'right' : position === 'right' ? 'left' : 'center', verticalAlign: position === 'top' ? 'bottom' : position === 'bottom' ? 'top' : 'middle', opacity: 1 })
const axisSide = (axis: ResolvedXYScene['plot']['xAxis']) => axis.placement.kind === 'side' ? axis.placement.side : undefined
const axisLineStyle = (scene: ResolvedXYScene) => ({ color: scene.compatibilityConfig.axisLineColor, width: scene.compatibilityConfig.axisLineWidth, type: scene.compatibilityConfig.axisLineType })
const usesXAxisEdgeOverlay = (scene: ResolvedXYScene) => scene.plot.xScale.type !== 'time' && (scene.compatibilityConfig.showXAxisLabels ?? true) && scene.compatibilityConfig.xAxisAffixScope != null && scene.compatibilityConfig.xAxisAffixScope !== 'all' && Boolean(scene.compatibilityConfig.xAxisNumberPrefix || scene.compatibilityConfig.xAxisNumberSuffix)
const usesYAxisEdgeOverlay = (scene: ResolvedXYScene) => scene.plot.yAxis.labels.placement !== 'above-grid' && (scene.compatibilityConfig.showYAxisLabels ?? true) && scene.compatibilityConfig.yAxisAffixScope != null && scene.compatibilityConfig.yAxisAffixScope !== 'all' && Boolean(scene.compatibilityConfig.numberPrefix || scene.compatibilityConfig.numberSuffix)

function xAxis(scene: ResolvedXYScene) {
  const config = scene.compatibilityConfig, axis = scene.plot.xAxis, scale = scene.plot.xScale
  const nameGap = axisLabelRailSize(axis) + (axis.title?.gap ?? 0)
  if (axis.timeScale) return { ...renderTimeAxis(axis, config, scene.geometry.plot, scene.geometry.axes.x), nameGap }
  const minimum = scale.minimum ?? scale.automaticDomain.minimum, maximum = scale.maximum ?? scale.automaticDomain.maximum
  const lastTick = lastNumericTick(minimum, maximum, scale.type === 'linear' ? scale.step : undefined)
  const calendarValues = scale.calendarTicks?.map((tick) => tick.value)
  const calendarLabels = new Map(scale.calendarTicks?.map((tick) => [tick.value, tick.label]))
  return {
    type: scale.type === 'time' ? 'time' : 'value', position: axisSide(axis), min: scale.minimum, max: scale.maximum, interval: scale.type === 'time' ? undefined : scale.step,
    name: axis.title?.visible ? axis.title.text : '', nameLocation: 'middle', nameGap, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined, triggerEvent: true,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle: axisLineStyle(scene) }, axisTick: { show: axis.ticks.visible, customValues: calendarValues, inside: false, alignWithLabel: true, length: axis.ticks.length, lineStyle: axisLineStyle(scene) },
    axisLabel: { show: axis.labels.visible, customValues: calendarValues, margin: axis.labels.gap, inside: false, hideOverlap: true, rotate: axis.labels.rotation ?? 0, ...textStyle(axis.labels.style), align: 'center', formatter: scale.type === 'time'
      ? (value: number, index: number) => scale.calendarTicks ? calendarLabels.get(value) ?? '' : continuousDateLabel(new Date(value), scale.timeProfile, scale.dateLabelFormat, index === 0)
      : (value: number) => { const tolerance = Math.max(1, Math.abs(maximum - minimum)) * 1e-9; const position = Math.abs(value - minimum) <= tolerance ? lastTick === minimum && config.xAxisAffixScope === 'last' ? 'last' : 'first' : Math.abs(value - lastTick) <= tolerance ? 'last' : 'middle'; return usesXAxisEdgeOverlay(scene) && axisAffixApplies(config.xAxisAffixScope, position) ? '' : formatXAxisNumber(value, config, position) } },
    splitLine: { show: config.showVerticalGrid, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } },
  }
}

function yAxis(scene: ResolvedXYScene) {
  const config = scene.compatibilityConfig, axis = scene.plot.yAxis, scale = scene.plot.yScale
  const minimum = scale.minimum ?? scale.automaticDomain.minimum, maximum = scale.maximum ?? scale.automaticDomain.maximum
  const lastTick = lastNumericTick(minimum, maximum, scale.type === 'linear' ? scale.step : undefined)
  const logInterval = Math.max(1, Math.ceil((Math.log10(maximum) - Math.log10(minimum)) / Math.max(2, Math.floor(scene.geometry.plot.height / (axis.labels.style.size * 3)))))
  return {
    type: scale.type === 'log' ? 'log' : 'value', logBase: scale.type === 'log' ? 10 : undefined, position: axisSide(axis), min: scale.minimum, max: scale.maximum, interval: scale.type === 'log' ? logInterval : scale.step,
    name: '', triggerEvent: true,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle: axisLineStyle(scene) }, axisTick: gridLabelTicks(axis, config, axisLineStyle(scene)),
    axisLabel: { show: axis.labels.visible, inside: false, ...textStyle(axis.labels.style), ...verticalAxisLabelPlacement(axisSide(axis) as 'left' | 'right' | undefined, axis.labels.size, axis.labels.gap, axis.ticks.visible ? axis.ticks.length : 0), formatter: (value: number) => { const tolerance = Math.max(1, Math.abs(maximum - minimum)) * 1e-9; const position = Math.abs(value - minimum) <= tolerance ? lastTick === minimum && config.yAxisAffixScope === 'last' ? 'last' : 'first' : Math.abs(value - lastTick) <= tolerance ? 'last' : 'middle'; return usesYAxisEdgeOverlay(scene) && axisAffixApplies(config.yAxisAffixScope, position) ? '' : formatYAxisNumber(value, config, position) }, ...labelsAboveGrid(axis) },
    splitLine: { show: config.showHorizontalGrid, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } },
  }
}

function referenceSeries(scene: ResolvedXYScene, layer: XYReferenceLineScene) {
  const xMin = scene.plot.xScale.minimum ?? scene.plot.xScale.automaticDomain.minimum, xMax = scene.plot.xScale.maximum ?? scene.plot.xScale.automaticDomain.maximum
  const yMin = scene.plot.yScale.minimum ?? scene.plot.yScale.automaticDomain.minimum, yMax = scene.plot.yScale.maximum ?? scene.plot.yScale.automaticDomain.maximum
  if (layer.axis === 'y' && layer.value === 0) {
    const zeroLine = renderExtendedZeroLine(scene.compatibilityConfig, { min: yMin, max: yMax }, zeroLineGutters(scene.plot.yAxis), layer.stroke, 25)
    if (zeroLine) return { ...zeroLine, id: layer.id, name: layer.id }
  }
  const data = layer.axis === 'x' ? [[layer.value, yMin], [layer.value, yMax]] : layer.axis === 'y' ? [[xMin, layer.value], [xMax, layer.value]] : layer.segment?.map((point) => [point.x, point.y]) ?? []
  return { id: layer.id, name: layer.id, type: 'line', data, symbol: 'none', silent: true, animation: false, tooltip: { show: false }, lineStyle: layer.stroke, z: 25 }
}

function trendSeries(layer: XYTrendLayerScene) {
  const band = layer.confidenceBand ? [{
    id: layer.confidenceBand.id, name: layer.confidenceBand.id, type: 'custom', coordinateSystem: 'cartesian2d', clip: true, silent: true, animation: false, tooltip: { show: false }, z: 5, data: [[layer.samples[0]?.x, layer.samples[0]?.y]],
    renderItem: (_params: unknown, api: { coord(value: [number, number]): [number, number] }) => ({ type: 'polygon', shape: { points: [...layer.confidenceBand!.samples.map((sample) => api.coord([sample.x, sample.upper])), ...layer.confidenceBand!.samples.toReversed().map((sample) => api.coord([sample.x, sample.lower]))] }, style: { fill: layer.confidenceBand!.fillColor, opacity: layer.confidenceBand!.fillOpacity }, silent: true }),
  }] : []
  return [...band, { id: layer.id, name: layer.id, type: 'line', clip: true, data: layer.samples.map((sample) => [sample.x, sample.y]), symbol: 'none', silent: true, animation: false, tooltip: { show: false }, lineStyle: layer.stroke, z: 20 }]
}

function quadrantSeries(layer: XYQuadrantLayerScene) {
  return layer.regions.map((region, index) => ({
    id: `${layer.id}:${region.position}`, name: `${layer.id}:${region.position}`, type: 'custom', coordinateSystem: 'cartesian2d', silent: true, animation: false, tooltip: { show: false }, z: 3, data: [[region.xMinimum, region.yMinimum, region.xMaximum, region.yMaximum]],
    renderItem: (_params: unknown, api: { value(index: number): number; coord(value: [number, number]): [number, number] }) => {
      const first = api.coord([api.value(0), api.value(1)]), second = api.coord([api.value(2), api.value(3)])
      const x = Math.min(first[0], second[0]), y = Math.min(first[1], second[1]), width = Math.abs(second[0] - first[0]), height = Math.abs(second[1] - first[1])
      const left = region.position.endsWith('left'), top = region.position.startsWith('top')
      return { type: 'group', silent: true, children: [{ type: 'rect', shape: { x, y, width, height }, style: { fill: region.fillColor, opacity: region.fillOpacity } }, ...(region.label ? [{ type: 'text', style: { x: left ? x + 8 : x + width - 8, y: top ? y + 8 : y + height - 8, text: region.label, ...graphicTextStyle(region.labelStyle), align: left ? 'left' : 'right', verticalAlign: top ? 'top' : 'bottom' } }] : [])] }
    },
    quadrantIndex: index,
  }))
}

function sizeGuideGraphics(scene: ResolvedXYScene) {
  const guide = scene.guides.find((item) => item.kind === 'size-scale' && item.visible)
  if (guide?.kind !== 'size-scale' || !scene.sizeGuideLayout) return []
  const { bounds, padding, markerX, labelX, baseline, title, rows } = scene.sizeGuideLayout
  const text = graphicTextStyle(guide.style)
  const { shape, stroke, strokeWidth } = guide.marker
  const children = [
    { id: 'size-scale-title', type: 'text', x: padding, y: padding, style: { text: title, ...text, fontWeight: Math.max(600, text.fontWeight), align: 'left', verticalAlign: 'top' } },
    ...rows.flatMap((row, index) => {
      const radius = row.diameter / 2
      const leaderX = shape === 'rect' ? markerX + radius : shape === 'roundRect' ? markerX + radius / 2 : markerX
      const start = [leaderX, row.markerTop]
      const end = [labelX - 4, row.labelY]
      const points = index === 0 || row.markerTop === row.labelY
        ? [start, end]
        : [start, [labelX - 18, row.markerTop], [labelX - 8, row.labelY], end]
      return [
        { id: `size-scale-marker:${row.value}`, $action: 'replace', ...markerGraphic(shape, markerX, baseline - radius, row.diameter), style: { fill: 'transparent', stroke, lineWidth: strokeWidth } },
        { type: 'polyline', shape: { points }, style: { stroke, strokeOpacity: .5, lineWidth: 1, fill: 'none' } },
        { id: row.id, type: 'text', x: labelX, y: row.labelY, style: { text: row.text, ...text, align: 'left', verticalAlign: 'middle' } },
      ]
    }),
  ]
  // ECharts assigns the drawing layer to individual elements, rather than inheriting it from the group.
  return [{ id: `guide:${guide.id}`, type: 'group', x: bounds.x, y: bounds.y, silent: true, children: children.map((item) => ({ ...item, z: 2000 })) }]
}

function affixSeries(scene: ResolvedXYScene) {
  const config = scene.compatibilityConfig, xMin = scene.plot.xScale.minimum ?? scene.plot.xScale.automaticDomain.minimum, xMax = scene.plot.xScale.maximum ?? scene.plot.xScale.automaticDomain.maximum, yMin = scene.plot.yScale.minimum ?? scene.plot.yScale.automaticDomain.minimum, yMax = scene.plot.yScale.maximum ?? scene.plot.yScale.automaticDomain.maximum
  const xLastTick = lastNumericTick(xMin, xMax, scene.plot.xScale.type === 'linear' ? scene.plot.xScale.step : undefined)
  const yLastTick = lastNumericTick(yMin, yMax, scene.plot.yScale.type === 'linear' ? scene.plot.yScale.step : undefined)
  const yStyle = config.yAxisLabelText ?? config.axisLabelText
  const yValues = numericEdgeTicks(yMin, yLastTick, config.yAxisAffixScope)
  const y = usesYAxisEdgeOverlay(scene) ? [{ name: '__y-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100, data: yValues.map(([position, value]) => [xMin, value, position === 'first' ? 0 : 1]), renderItem: (params: { coordSys: { x: number; width: number } }, api: { value(index: number): number; coord(value: [number, number]): [number, number] }) => { const value = api.value(1), position = api.value(2) === 0 ? 'first' : 'last', left = config.yAxisPosition === 'left', edge = left ? params.coordSys.x - (config.yAxisLabelGap ?? 8) : params.coordSys.x + params.coordSys.width + (config.yAxisLabelGap ?? 8); return axisAffixHalo({ x: edge, y: api.coord([xMin, value])[1], text: formatYAxisNumber(value, config, position), ...graphicTextStyle(yStyle), align: left ? 'right' : 'left', verticalAlign: 'middle' }, config.canvasBackground) } }] : []
  const xStyle = config.xAxisLabelText ?? config.axisLabelText
  const x = usesXAxisEdgeOverlay(scene) ? [{ name: '__x-axis-edge-affixes', type: 'custom', coordinateSystem: 'cartesian2d', silent: false, tooltip: { show: false }, clip: false, z: 100, data: numericEdgeTicks(xMin, xLastTick, config.xAxisAffixScope).filter(([position]) => axisAffixApplies(config.xAxisAffixScope, position)).map(([position, value]) => [value, yMin, position === 'first' ? 0 : 1]), renderItem: (params: { coordSys: { y: number; height: number } }, api: { value(index: number): number; coord(value: [number, number]): [number, number] }) => { const value = api.value(0), first = api.value(2) === 0, top = config.xAxisPosition === 'top'; return axisAffixHalo({ x: api.coord([value, yMin])[0], y: top ? params.coordSys.y - (config.xAxisLabelGap ?? 8) : params.coordSys.y + params.coordSys.height + (config.xAxisLabelGap ?? 8), text: formatXAxisNumber(value, config, first ? 'first' : 'last'), ...graphicTextStyle(xStyle), align: first ? 'left' : 'right', verticalAlign: top ? 'bottom' : 'top' }, config.canvasBackground) } }] : []
  return [...y, ...x]
}

function renderConnections(scene: ResolvedXYScene, series: XYSeriesScene): Array<Record<string, unknown>> {
  const connection = series.connection
  if (!connection) return []
  const points = connection.points.map((point) => point && (scene.plot.yScale.type !== 'log' || point.y > 0) ? point : null)
  const connectNulls = seriesMissingMode(scene.compatibilityConfig, series.name) === 'connect'
  const common = { id: `xy-connection:${series.id}`, name: `__xy-connection:${series.name}`, segmentOf: series.name, silent: true, clip: true, tooltip: { show: false }, z: 30 }
  const scale = scene.plot.colorGradient
  const { stroke } = connection
  if (!scale) return [{
    ...common, type: 'line', symbol: 'none', connectNulls,
    data: points.map((point) => point ? [point.x, point.y] : null), lineStyle: stroke,
  }]
  const path = connectNulls ? points.filter((point) => point != null) : points
  const colorField = scene.compatibilityConfig.colorEncoding?.field
  const colorPosition = scene.plot.yScale.type === 'log' && (!colorField || colorField === series.yField) ? Math.log10 : undefined
  const links = path.flatMap((to, index) => {
    const from = path[index - 1]
    if (!from || !to) return []
    const stops = segmentColorStops(from.colorValue ?? null, to.colorValue ?? null, scale, colorPosition)
    return [{
      from: [from.x, from.y] as [number, number], to: [to.x, to.y] as [number, number],
      startsPath: !path[index - 2], colorStops: stops.map(({ value, color }) => ({ offset: value, color })),
    }]
  })
  return [{
    ...common, type: 'custom', coordinateSystem: 'cartesian2d', animation: false, hoverScope: 'series',
    encode: { x: [0, 2], y: [1, 3] }, data: links.map(({ from, to }) => [...from, ...to]),
    renderItem: ({ dataIndex, context }: { dataIndex: number; context: { dashOffsets?: number[] } }, api: { coord(value: [number, number]): number[] }) => {
      const link = links[dataIndex]
      const [x1, y1] = api.coord(link.from), [x2, y2] = api.coord(link.to)
      if (![x1, y1, x2, y2].every(Number.isFinite) || x1 === x2 && y1 === y2) return null
      const { colorStops } = link
      const paint = colorStops.every(({ color }) => color === colorStops[0].color)
        ? colorStops[0].color : { type: 'linear', global: true, x: x1, y: y1, x2, y2, colorStops }
      if (stroke.type !== 'solid' && !context.dashOffsets) {
        let distance = 0
        context.dashOffsets = links.map(({ from, to, startsPath }) => {
          if (startsPath) distance = 0
          const offset = distance
          const [x1, y1] = api.coord(from), [x2, y2] = api.coord(to)
          distance += Math.hypot(x2 - x1, y2 - y1)
          return -offset
        })
      }
      return {
        type: 'line', shape: { x1, y1, x2, y2 },
        style: {
          stroke: paint,
          lineWidth: stroke.width, lineDash: stroke.type, lineDashOffset: context.dashOffsets?.[dataIndex], opacity: stroke.opacity,
        },
      }
    },
  }]
}

export function renderXYScene(scene: ResolvedXYScene): Record<string, unknown> {
  const config = scene.compatibilityConfig, plot = scene.geometry.plot, canvas = scene.geometry.canvas
  const legend = scene.guides.find((guide) => guide.kind === 'categorical-legend'), legendRail = scene.geometry.reservations['guide:legend']
  const colorScale = scene.guides.find((guide) => guide.kind === 'color-scale')
  const scaleRail = colorScale && scene.geometry.reservations[`guide:${colorScale.id}`]
  const scaleGraphics = renderColorScale(colorScale, colorScale && scaleRail ? layoutColorScale(colorScale, plot, scaleRail, config) : undefined, config)
  const legendItems = legend?.kind === 'categorical-legend' ? legend.items.filter((item) => item.visible && item.target.kind === 'series') : []
  const labels = new Map(legendItems.map((item) => [scene.plot.series.find((series) => series.id === (item.target.kind === 'series' ? item.target.seriesId : ''))?.name ?? '', item.label]))
  const xScale = scene.plot.xScale, yScale = scene.plot.yScale
  const xMin = xScale.minimum ?? xScale.automaticDomain.minimum, xMax = xScale.maximum ?? xScale.automaticDomain.maximum
  const yMin = yScale.minimum ?? yScale.automaticDomain.minimum, yMax = yScale.maximum ?? yScale.automaticDomain.maximum
  const logY = yScale.type === 'log', yStart = logY ? Math.log(yMin) : yMin, yEnd = logY ? Math.log(yMax) : yMax
  const timeAxis = scene.plot.xAxis.timeScale, inset = scene.plot.xAxis.pointInset ?? 0
  const positionX = (value: number) => timeAxis && timeAxis.min !== timeAxis.max ? inset + (1 - 2 * inset) * (value - timeAxis.min) / (timeAxis.max - timeAxis.min) : timeAxis ? .5 + (value - timeAxis.min) / 86400000 : (value - xMin) / Math.max(1e-12, xMax - xMin)
  const hasLabels = scene.plot.series.some((series) => series.points.some((point) => point.label.visible))
  const placements = hasLabels ? layoutScatterValueLabels(scene.plot.series.flatMap((series) => series.points.map((point) => {
    const value = logY ? Math.log(point.y) : point.y
    return { id: point.id, x: plot.x + plot.width * positionX(point.x), y: plot.y + plot.height * (1 - (value - yStart) / (yEnd - yStart)), radius: (point.marker.size + point.marker.strokeWidth) / 2, text: point.label.text, style: point.label.style, visible: point.label.visible, position: point.label.position, forced: config.elementStyles[point.legacyKey]?.showLabel === true }
  })), plot) : new Map()
  const pointSeries = scene.plot.series.map((series, index) => ({
    id: series.id, name: series.name, type: 'scatter', triggerEvent: true, clip: true, z: 40 + scene.plot.series.length - index, symbol: 'circle', itemStyle: { color: series.points[0]?.marker.fill ?? series.color, borderColor: series.color, borderWidth: series.points[0]?.marker.strokeWidth ?? 1 }, emphasis: { focus: 'series', scale: 1.12 }, labelLayout: ({ dataIndex }: { dataIndex: number }) => { const placement = placements.get(series.points[dataIndex]?.id); return { hideOverlap: true, dx: placement?.dx ?? 0, dy: placement?.dy ?? 0 } },
    data: series.points.map((point) => {
      const placement = placements.get(point.id), position = placement?.position ?? (point.label.position === 'auto' ? 'right' : point.label.position)
      const label = { show: Boolean(point.label.visible && placement?.visible), formatter: placement?.text ?? point.label.text, position, distance: 5, ...textStyle(point.label.style), ...valueLabelAlignment(position), ...pointLabelPlacement(position) }
      return { id: point.id, value: [point.x, point.y], elementId: point.id, datumId: point.datumId, seriesId: point.seriesId, elementKey: point.legacyKey, sourceSeriesName: series.name, displayCategory: point.displayX, displayValue: point.displayY, displayLabel: point.label.text, displayColor: colorScale ? point.marker.fill === 'transparent' ? point.marker.stroke : point.marker.fill : series.color, displayColorValue: point.displayColorValue, bubbleValue: point.sizeValue, displaySizeValue: point.displaySizeValue, displayOrder: point.displayOrder, bubbleSize: point.marker.size, symbol: point.marker.shape, symbolSize: point.marker.size, itemStyle: { color: point.marker.fill, borderColor: point.marker.stroke, borderWidth: point.marker.strokeWidth, opacity: point.marker.opacity }, label, emphasis: { label } }
    }),
  }))
  const connections = scene.plot.series.flatMap((series) => renderConnections(scene, series))
  const derived = scene.plot.analyticalLayers.flatMap<Record<string, unknown>>((layer) => layer.kind === 'trend' ? trendSeries(layer) as Array<Record<string, unknown>> : layer.kind === 'reference' ? [referenceSeries(scene, layer) as Record<string, unknown>] : quadrantSeries(layer) as Array<Record<string, unknown>>)
  const title = scene.frameElements.find((item) => item.role === 'title'), subtitle = scene.frameElements.find((item) => item.role === 'subtitle')
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source').map((item, index, items) => ({ id: `chart-${item.role}`, type: 'text', left: scene.geometry.content.x, bottom: canvas.height - scene.geometry.content.y - scene.geometry.content.height + (items.length - index - 1) * (Math.round(item.style.size * item.style.lineHeight / 100) + scene.document.composition.noteSource), style: { text: item.text, width: scene.geometry.content.width, overflow: 'break', ...graphicTextStyle(item.style) } }))
  const verticalTitle = scene.plot.yAxis.title?.visible && scene.plot.yAxis.title.text ? [{ id: 'chart-y-axis-title', type: 'text', left: config.yAxisPosition === 'left' ? scene.geometry.content.x : undefined, right: config.yAxisPosition === 'right' ? canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined, top: 'middle', rotation: config.yAxisPosition === 'right' ? -Math.PI / 2 : Math.PI / 2, style: { text: scene.plot.yAxis.title.text, ...graphicTextStyle(scene.plot.yAxis.title.style), align: 'center', verticalAlign: 'middle' } }] : []
  const markerWidth = legendMarkerWidth(config.legendMarker, false)
  return {
    animation: true, backgroundColor: scene.document.canvas.background, color: scene.plot.series.map((series) => series.color), textStyle: { fontFamily: scene.document.theme.fontFamily },
    title: { text: title?.text ?? '', subtext: subtitle?.text ?? '', left: scene.geometry.content.x, top: Math.max(0, scene.geometry.content.y - 8), textStyle: title ? textStyle(title.style) : undefined, subtextStyle: subtitle ? textStyle(subtitle.style) : undefined, itemGap: scene.document.composition.titleSubtitle, triggerEvent: true },
    tooltip: { trigger: 'item', formatter: ({ seriesName, data }: { seriesName?: string; data?: typeof pointSeries[number]['data'][number] }) => {
      if (!data) return ''
      const series = scene.plot.series.find((item) => item.name === seriesName)
      const name = data.sourceSeriesName ?? seriesName
      const label = data.displayLabel
      const title = label && label !== data.displayCategory && label !== data.displayValue ? label : name ?? ''
      const color = data.itemStyle?.color === 'transparent' ? data.itemStyle.borderColor : data.itemStyle?.color
      const sizeField = scene.plot.variant === 'bubble' ? scene.plot.sizeEncoding?.field : undefined
      const orderField = scene.plot.variant === 'connected-scatter' ? config.scatterOrderField : undefined
      const colorField = colorScale ? config.colorEncoding?.field : undefined
      return tooltipTable(title, [
        { label: config.xField, value: data.displayCategory },
        { name, label: series?.yField ?? config.yField, value: data.displayValue, color: color ?? data.displayColor ?? series?.color },
        ...(sizeField && data.displaySizeValue != null ? [{ label: sizeField, value: data.displaySizeValue }] : []),
        ...(orderField && data.displayOrder != null ? [{ label: orderField === config.xField ? `Порядок · ${orderField}` : orderField, value: data.displayOrder }] : []),
        ...(colorField && data.displayColorValue != null && ![config.xField, series?.yField, sizeField, orderField].includes(colorField) ? [{ label: colorField, value: data.displayColorValue }] : []),
      ], '', 'Координаты точки')
    } },
    legend: { show: Boolean(legend?.visible && legendItems.length), data: legendItems.map((item) => ({ name: scene.plot.series.find((series) => series.id === (item.target.kind === 'series' ? item.target.seriesId : ''))?.name, icon: config.legendMarker === 'triangle' ? 'triangle' : config.legendMarker === 'diamond' ? 'diamond' : config.legendMarker === 'square' ? 'rect' : config.legendMarker === 'line' ? 'path://M0 4H24V7H0Z' : 'circle', itemStyle: { color: item.color } })), formatter: (name: string) => legendLabelText(labels.get(name) ?? name, config.legendText, legendRail, legend?.position, markerWidth), ...legendBoxOptions(legendRail?.width ?? scene.geometry.content.width, legend?.position, markerWidth), left: legendRail?.x ?? scene.geometry.content.x, top: legendRail?.y, right: legend?.kind === 'categorical-legend' && legend.position === 'right' ? canvas.width - (legendRail?.x ?? 0) - (legendRail?.width ?? 0) : undefined, textStyle: textStyle(config.legendText) },
    grid: { left: plot.x, top: plot.y, right: canvas.width - plot.x - plot.width, bottom: canvas.height - plot.y - plot.height, containLabel: false }, xAxis: xAxis(scene), yAxis: yAxis(scene),
    series: [...derived.filter((item) => Number(item.z) < 10), ...connections, ...pointSeries, ...derived.filter((item) => Number(item.z) >= 10), ...affixSeries(scene)], graphic: [...verticalTitle, ...scaleGraphics, ...sizeGuideGraphics(scene), ...footer],
  }
}
