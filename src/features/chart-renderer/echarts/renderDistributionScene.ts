import { contrastText } from '../../../core/color'
import { containStyledValueLabel } from '../../chart-layout/valueLabelBounds'
import { sampledDensityAt } from '../../chart-types/distribution/density'
import { formatHistogramAmount } from '../../chart-types/distribution/frequency'
import { legendBoxOptions, legendLabelText, legendMarkerWidth } from '../../chart-layout/legendLayout'
import { formatChartNumber, formatYAxisNumber } from '../../../core/numberFormat'
import type { ChartConfig, ChartTextStyle } from '../../../core/types'
import { seriesId } from '../../../entities/chart/model/ChartElement'
import { gridLabelTicks, horizontalCategoryLabelPlacement, labelsAboveGrid, verticalAxisLabelPlacement } from '../../chart-layout/axisLabelPlacement'
import type { ResolvedDistributionMarkPlacement, ResolvedDistributionScene } from '../../chart-types/distribution/layout'
import { distributionGroupElementKey, legacyDistributionElementKey } from '../../chart-types/distribution/prepare'
import { tooltipTable } from './chartTooltip'

type DistributionTooltipEntry = { seriesName?: string; data?: {
  sourceSeriesName?: string; displayColor?: string; groupName?: string; displayLabel?: string; displayValue?: string; count?: number
  frequencyTooltip?: { group: string; range: string; amount: number }
  kdeTooltip?: { group: string; value: number; density: number }
  summary?: { group: string; count: number; median: string; mean: string; quartiles: string }
} }

function distributionTooltip(input: DistributionTooltipEntry | DistributionTooltipEntry[], config: ChartConfig) {
  const entries = Array.isArray(input) ? input : [input]
  const first = entries.find((entry) => entry?.data)
  const data = first?.data
  if (!data) return ''
  const category = { name: data.sourceSeriesName ?? first?.seriesName, color: data.displayColor }
  if (data.frequencyTooltip) {
    const { group, range, amount } = data.frequencyTooltip
    const detail = config.distributionHistogramUnit === 'percent' ? 'Доля наблюдений' : 'Наблюдений'
    return tooltipTable(range, [{ ...category, label: group, detail, value: formatHistogramAmount(amount, config) }], '', 'Гистограмма')
  }
  if (data.kdeTooltip) {
    return tooltipTable(formatYAxisNumber(data.kdeTooltip.value, config), entries.flatMap((entry) => {
      const sample = entry.data?.kdeTooltip
      return sample ? [{ name: entry.data?.sourceSeriesName ?? entry.seriesName, label: sample.group, color: entry.data?.displayColor, value: sample.density.toLocaleString('ru-RU', { maximumFractionDigits: 4 }) }] : []
    }), 'Плотность')
  }
  if (data.summary) {
    const { group, count, median, mean, quartiles } = data.summary
    return tooltipTable(group, [
      { ...category, label: 'Медиана', value: median },
      { label: 'Среднее', value: mean },
      { label: 'Q1–Q3', value: quartiles },
      { label: 'Наблюдений', value: String(count) },
    ], '', 'Статистика распределения')
  }
  const pointName = config.distributionLabelField && data.displayLabel ? data.displayLabel : undefined
  return tooltipTable(pointName ?? data.groupName ?? '', [
    { ...category, label: pointName && data.groupName ? data.groupName : 'Значение', value: data.displayValue ?? '—' },
    ...(data.count != null ? [{ label: 'Наблюдений', value: String(data.count) }] : []),
  ])
}

function groupInfo(scene: ResolvedDistributionScene, groupId: string) {
  const group = scene.plot.groups.find((group) => group.id === groupId)!
  return { elementKey: distributionGroupElementKey(group), sourceSeriesName: group.sourceSeriesName, displayCategory: group.displayName, displayValue: formatChartNumber(group.summary.median, scene.compatibilityConfig), displayLabel: group.displayName, displayColor: group.color }
}

function groupLabel(scene: ResolvedDistributionScene, info: ReturnType<typeof groupInfo>, points: number[][]) {
  const override = scene.compatibilityConfig.elementStyles[info.elementKey]
  if (!(override?.showLabel ?? scene.compatibilityConfig.distributionShowLabels ?? false) || !points.length) return []
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1])
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys)
  const position = override?.labelPosition ?? scene.compatibilityConfig.distributionLabelPosition ?? 'top'
  const x = position === 'left' ? left - 6 : position === 'right' ? right + 6 : (left + right) / 2
  const y = position === 'top' ? top - 6 : position === 'bottom' ? bottom + 6 : (top + bottom) / 2
  return [{ type: 'text', z2: 20, info, style: { x, y, text: override?.label || info.displayValue, ...graphicTextStyle(override?.valueText ?? scene.compatibilityConfig.valueText), ...labelPlacement(position) } }]
}

const textStyle = (style: ChartTextStyle) => ({ color: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: style.align })
const graphicTextStyle = (style: ChartTextStyle) => { const { color, ...rest } = textStyle(style); return { ...rest, fill: color } }
const labelPlacement = (position: 'top' | 'right' | 'bottom' | 'left') => ({ align: position === 'left' ? 'right' : position === 'right' ? 'left' : 'center', verticalAlign: position === 'top' ? 'bottom' : position === 'bottom' ? 'top' : 'middle', opacity: 1 })
const lineDash = (type: 'solid' | 'dashed' | 'dotted') => type === 'dashed' ? [6, 4] : type === 'dotted' ? [2, 3] : undefined
const axisSide = (axis: ResolvedDistributionScene['plot']['valueAxis']) => axis.placement.kind === 'side' ? axis.placement.side : undefined
const rendererName = (scene: ResolvedDistributionScene, group: ResolvedDistributionScene['plot']['groups'][number]) => new Set(scene.plot.groups.filter((candidate) => candidate.sourceSeriesName === group.sourceSeriesName).map((candidate) => candidate.seriesKey)).size > 1 ? `distribution:${group.seriesKey}` : group.sourceSeriesName

function shape(placement: ResolvedDistributionMarkPlacement) {
  const mark = placement.mark, info = { elementId: mark.id, datumId: mark.datumId, elementKey: mark.legacyKey }
  if ('stroke' in mark && placement.line) return { type: 'line', info, shape: placement.line, style: { stroke: mark.stroke.color, lineWidth: mark.stroke.width, opacity: mark.stroke.opacity } }
  if (!('marker' in mark)) return { type: 'group', children: [] }
  const size = placement.markerDiameter, half = size / 2, common = { fill: mark.marker.fill, stroke: mark.marker.stroke, lineWidth: mark.marker.strokeWidth, opacity: mark.marker.opacity }
  if (mark.marker.shape === 'rect' || mark.marker.shape === 'roundRect') return { type: 'rect', info, shape: { x: placement.x - half, y: placement.y - half, width: size, height: size, r: mark.marker.shape === 'roundRect' ? size * .22 : 0 }, style: common }
  if (mark.marker.shape === 'diamond') return { type: 'polygon', info, shape: { points: [[placement.x, placement.y - half], [placement.x + half, placement.y], [placement.x, placement.y + half], [placement.x - half, placement.y]] }, style: common }
  if (mark.marker.shape === 'triangle') return { type: 'polygon', info, shape: { points: [[placement.x, placement.y - half], [placement.x + half, placement.y + half], [placement.x - half, placement.y + half]] }, style: common }
  return { type: 'circle', info, shape: { cx: placement.x, cy: placement.y, r: half }, style: common }
}

function markSeries(scene: ResolvedDistributionScene) {
  const elements = new Map(scene.elements.filter((item) => item.role === 'mark').map((item) => [item.id, item]))
  return scene.plot.groups.flatMap<Record<string, unknown>>((group, groupIndex) => {
    const placements = scene.distributionGeometry.marks.filter((item) => item.groupId === group.id)
    if (!placements.length) return []
    const data = placements.map((placement) => { const mark = placement.mark, element = elements.get(mark.id); return { id: mark.id, value: scene.plot.orientation === 'horizontal' ? [mark.value, placement.laneCoordinate] : [placement.laneCoordinate, mark.value], rawValue: mark.value, count: 'count' in mark ? mark.count : undefined, elementId: mark.id, datumId: mark.datumId, seriesId: element?.role === 'mark' ? element.seriesId : group.id, elementKey: mark.legacyKey, sourceSeriesName: group.sourceSeriesName, groupName: group.displayName, displayCategory: mark.displayCategory, displayValue: mark.displayValue, displayLabel: mark.displayLabel, displayColor: group.color, ...('marker' in mark ? { symbol: mark.marker.shape, symbolSize: mark.marker.size, itemStyle: { color: mark.marker.fill, borderColor: mark.marker.stroke, borderWidth: mark.marker.strokeWidth, opacity: mark.marker.opacity }, label: { show: mark.label.visible, formatter: mark.label.text, position: mark.label.position, distance: 5, ...textStyle(mark.label.style), ...labelPlacement(mark.label.position) } } : {}) } })
    if (scene.plot.variant !== 'beeswarm' && scene.plot.variant !== 'barcode') { const first = placements[0].mark; return [{ id: group.id, name: rendererName(scene, group), sourceSeriesName: group.sourceSeriesName, type: 'scatter', clip: true, triggerEvent: true, z: 40 + scene.plot.groups.length - groupIndex, symbol: 'circle', symbolSize: 'marker' in first ? first.marker.size : 0, itemStyle: 'marker' in first ? { color: first.marker.fill, borderColor: first.marker.stroke, borderWidth: first.marker.strokeWidth, opacity: first.marker.opacity } : undefined, emphasis: { disabled: true, scale: false }, label: { show: first.label.visible, formatter: '{b}' }, data }] }
    return [{ id: group.id, name: rendererName(scene, group), sourceSeriesName: group.sourceSeriesName, type: 'custom', coordinateSystem: 'cartesian2d', clip: false, triggerEvent: true, z: 40 + scene.plot.groups.length - groupIndex,
      data,
      renderItem: (params: { dataIndex: number } | null) => { const placement = placements[params?.dataIndex ?? 0], mark = placement.mark, label = mark.label, gap = ('stroke' in mark && placement.line ? Math.hypot(placement.line.x2 - placement.line.x1, placement.line.y2 - placement.line.y1) / 2 : placement.markerDiameter / 2) + 5; const labelX = placement.x + (label.position === 'right' ? gap : label.position === 'left' ? -gap : 0), labelY = placement.y + (label.position === 'bottom' ? gap : label.position === 'top' ? -gap : 0); return { type: 'group', info: { elementId: mark.id, datumId: mark.datumId, elementKey: mark.legacyKey }, children: [shape(placement), ...(label.visible && label.text ? [{ type: 'text', info: { elementId: mark.id, datumId: mark.datumId, elementKey: mark.legacyKey }, style: { ...containStyledValueLabel({ x: labelX, y: labelY, ...labelPlacement(label.position) }, label.text, label.style, scene.geometry.plot), text: label.text, ...graphicTextStyle(label.style), ...labelPlacement(label.position) } }] : [])] } },
    }]
  })
}

function derivedShapeSeries(scene: ResolvedDistributionScene) {
  const box = scene.distributionGeometry.boxShapes.map((shape) => { const group = scene.plot.groups.find((candidate) => candidate.id === shape.groupId)!; return { id: shape.layerId, name: rendererName(scene, group), sourceSeriesName: group.sourceSeriesName, type: 'custom', coordinateSystem: 'cartesian2d', z: 20, preserveLayerOrder: true, data: [{ value: [0, 0], summary: shape.mark.tooltip, ...groupInfo(scene, group.id) }], renderItem: () => ({ type: 'group', info: groupInfo(scene, group.id), children: [shape.lowerWhisker, shape.upperWhisker, shape.lowerCap, shape.upperCap].map((line) => ({ type: 'line', shape: line, style: { stroke: shape.mark.whiskerStyle.color, lineWidth: shape.mark.whiskerStyle.width } })).concat([{ type: 'rect', shape: shape.box, style: { fill: shape.mark.boxStyle.fillColor, opacity: shape.mark.boxStyle.fillOpacity, stroke: shape.mark.boxStyle.strokeColor, lineWidth: shape.mark.boxStyle.strokeWidth } }] as never[], shape.median ? [{ type: 'line', shape: shape.median, style: { stroke: shape.mark.medianStyle.color, lineWidth: shape.mark.medianStyle.width } }] as never[] : [], groupLabel(scene, groupInfo(scene, group.id), [[shape.box.x, shape.box.y], [shape.box.x + shape.box.width, shape.box.y + shape.box.height]]) as never[]) }) } })
  const density = scene.distributionGeometry.densityShapes.map((shape) => { const group = scene.plot.groups.find((candidate) => candidate.id === shape.groupId)!; return { id: shape.layerId, name: rendererName(scene, group), sourceSeriesName: group.sourceSeriesName, type: 'custom', coordinateSystem: 'cartesian2d', clip: true, z: 10, preserveLayerOrder: true, data: [{ value: [0, 0], summary: shape.tooltip, ...groupInfo(scene, group.id) }], renderItem: () => ({ type: 'group', info: groupInfo(scene, group.id), children: [{ type: 'polygon', shape: { points: shape.polygon }, style: { fill: shape.fillColor, opacity: shape.fillOpacity } }, { type: 'polyline', z2: 10, shape: { points: shape.outline }, style: { fill: 'none', stroke: shape.stroke.color, lineWidth: shape.stroke.width } }, ...groupLabel(scene, groupInfo(scene, group.id), shape.polygon)] }) } })
  return [...density, ...box]
}

function frequencySeries(scene: ResolvedDistributionScene) {
  const bins = scene.plot.groups.flatMap((group, groupIndex) => { const placements = scene.distributionGeometry.frequencyBins.filter(({ mark }) => mark.groupId === group.id); if (!placements.length) return []; return [{ id: `frequency:${group.id}`, name: group.sourceSeriesName, type: 'custom', coordinateSystem: 'cartesian2d', z: 3 + groupIndex, preserveLayerOrder: true, data: placements.map(({ mark }) => ({ value: scene.plot.orientation === 'horizontal' ? [mark.center, mark.amount] : [mark.amount, mark.center], elementId: mark.id, datumId: mark.datumId, seriesId: group.id, elementKey: legacyDistributionElementKey(group.sourceSeriesName, mark.datumId), sourceSeriesName: group.sourceSeriesName, displayCategory: mark.tooltip.range, displayValue: formatHistogramAmount(mark.amount, scene.compatibilityConfig), displayColor: mark.fill.color, frequencyTooltip: mark.tooltip })), renderItem: (params: { dataIndex: number }) => { const placement = placements[params.dataIndex], mark = placement.mark, info = { elementId: mark.id, datumId: mark.datumId, elementKey: legacyDistributionElementKey(group.sourceSeriesName, mark.datumId), sourceSeriesName: group.sourceSeriesName, displayCategory: mark.tooltip.range, displayValue: formatHistogramAmount(mark.amount, scene.compatibilityConfig), displayColor: mark.fill.color }; const fittedLabel = mark.label && placement.label ? containStyledValueLabel(placement.label, mark.label.text, mark.label.style, scene.geometry.plot) : undefined; return { type: 'group', info, children: [{ type: 'rect', info, shape: placement.rect, style: { fill: mark.fill.color, opacity: mark.fill.opacity, stroke: mark.fill.stroke, lineWidth: mark.fill.strokeWidth } }, ...(mark.label && placement.label ? [{ type: 'text', silent: true, style: { ...fittedLabel, text: mark.label.text, ...graphicTextStyle(mark.label.style), ...(fittedLabel && (fittedLabel.x !== placement.label.x || fittedLabel.y !== placement.label.y) && scene.compatibilityConfig.valueLabelAutoContrast !== false ? { fill: contrastText(mark.fill.color, 4.5, mark.fill.opacity, scene.compatibilityConfig.canvasBackground) } : {}), align: placement.label.align, verticalAlign: placement.label.verticalAlign } }] : [])] } } }] })
  const frequencyCurves = scene.distributionGeometry.frequencyCurves
  const { min, max } = scene.plot.valueDomain
  // The shapes use local samples. A shared hover grid keeps tooltips comparable
  // across groups, including peaks too narrow for a uniform grid to find.
  const hoverValues = frequencyCurves.length > 1 ? [...new Set([
    ...Array.from({ length: 121 }, (_, index) => min + (max - min) * index / 120),
    ...frequencyCurves.map(({ samples }) => samples.reduce((peak, sample) => sample.density > peak.density ? sample : peak).value),
  ])].sort((a, b) => a - b) : undefined
  const curves = frequencyCurves.map((curve) => {
    const info = groupInfo(scene, curve.groupId)
    const samples = hoverValues?.map((value) => ({ value, density: sampledDensityAt(curve.samples, value) })) ?? curve.samples
    return {
      id: curve.layerId, name: scene.plot.groups.find((group) => group.id === curve.groupId)?.sourceSeriesName,
      type: 'custom', coordinateSystem: 'cartesian2d', clip: true, z: 3, preserveLayerOrder: true,
      data: samples.map((sample) => ({
        value: scene.plot.orientation === 'horizontal' ? [sample.value, sample.density] : [sample.density, sample.value],
        ...info, kdeTooltip: { ...curve.tooltip, ...sample },
      })),
      renderItem: (params: { dataIndex: number }) => params.dataIndex ? { type: 'group', children: [] } : {
        type: 'group', info, children: [
          { type: 'polygon', shape: { points: curve.polygon }, style: { fill: curve.fill.color, opacity: curve.fill.opacity } },
          { type: 'polyline', z2: 10, shape: { points: curve.points }, style: { fill: 'none', stroke: curve.stroke.color, lineWidth: curve.stroke.width } },
          ...groupLabel(scene, info, curve.polygon),
        ],
      },
    }
  })
  return [...bins, ...curves]
}

function distributionAxis(scene: ResolvedDistributionScene, screen: 'x' | 'y') {
  const horizontal = scene.plot.orientation === 'horizontal', valueAxis = horizontal === (screen === 'x'), frequency = scene.plot.variant === 'histogram' || scene.plot.variant === 'kde', axis = valueAxis ? scene.plot.valueAxis : scene.plot.laneAxis, config = scene.compatibilityConfig, secondary = scene.plot.frequencyDomain ?? scene.plot.laneDomain
  const domain = valueAxis ? scene.plot.valueDomain : secondary
  const interval = 'step' in domain ? domain.step : domain.interval
  const categorical = !valueAxis && !frequency, side = axisSide(axis)
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const ticks = gridLabelTicks(axis, config, lineStyle)
  const nameGap = (axis.ticks.visible ? axis.ticks.length : 0) + (axis.labels.visible ? axis.labels.gap + axis.labels.size : 0) + (axis.title?.gap ?? 0)
  return { type: 'value', data: valueAxis || frequency ? undefined : scene.plot.lanes.map((lane) => lane.label), position: axisSide(axis), min: domain.min, max: domain.max, interval, inverse: !frequency && !valueAxis && horizontal, triggerEvent: true,
    name: axis.title?.visible && axis.orientation === 'horizontal' ? axis.title.text : '', nameLocation: 'middle', nameGap, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle },
    axisTick: { ...ticks, show: ticks.show && !(scene.plot.variant === 'ridgeline' && categorical) },
    axisLabel: { show: axis.labels.visible && !(scene.plot.variant === 'ridgeline' && categorical), rotate: axis.labels.rotation ?? 0, hideOverlap: false, ...textStyle(axis.labels.style), ...(axis.orientation === 'vertical' ? verticalAxisLabelPlacement(side as 'left' | 'right' | undefined, axis.labels.size, axis.labels.gap, axis.ticks.visible ? axis.ticks.length : 0, categorical ? config.categoryAxisLabelAlignment : undefined) : { margin: axis.labels.gap, ...(categorical ? horizontalCategoryLabelPlacement(side as 'top' | 'bottom' | undefined, axis.labels.rotation ?? 0) : { align: 'center' as const }) }), ...(!categorical && axis.labels.placement === 'above-grid' ? labelsAboveGrid(axis) : {}), formatter: valueAxis || frequency ? (value: number) => !valueAxis && scene.plot.variant === 'histogram' && config.distributionHistogramUnit === 'percent' ? formatHistogramAmount(value, config) : formatYAxisNumber(value, config) : (value: number) => Number.isInteger(value) ? scene.plot.lanes[value]?.label ?? '' : '' },
    splitLine: { show: valueAxis ? scene.plot.grid.valueVisible : frequency && scene.plot.grid.laneVisible, lineStyle: { color: scene.plot.grid.color, width: scene.plot.grid.width, type: scene.plot.grid.type } },
  }
}

export function renderDistributionScene(scene: ResolvedDistributionScene): Record<string, unknown> {
  const config = scene.compatibilityConfig, plot = scene.geometry.plot, canvas = scene.geometry.canvas
  const title = scene.frameElements.find((item) => item.role === 'title'), subtitle = scene.frameElements.find((item) => item.role === 'subtitle')
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source').map((item, index, items) => ({ id: `chart-${item.role}`, type: 'text', left: scene.geometry.content.x, bottom: canvas.height - scene.geometry.content.y - scene.geometry.content.height + (items.length - index - 1) * (Math.round(item.style.size * item.style.lineHeight / 100) + scene.document.composition.noteSource), style: { text: item.text, width: scene.geometry.content.width, overflow: 'break', ...graphicTextStyle(item.style) } }))
  const verticalAxes = [scene.plot.valueAxis, scene.plot.laneAxis].filter((axis) => axis.orientation === 'vertical' && axis.title?.visible && axis.title.text).map((axis) => ({ id: `chart-${axis.id}-axis-title`, type: 'text', left: axisSide(axis) === 'left' ? scene.geometry.content.x : undefined, right: axisSide(axis) === 'right' ? canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined, top: 'middle', rotation: axisSide(axis) === 'right' ? -Math.PI / 2 : Math.PI / 2, style: { text: axis.title!.text, ...graphicTextStyle(axis.title!.style), align: 'center', verticalAlign: 'middle' } }))
  const gridGraphics = scene.distributionGeometry.laneGrid.map((line) => ({ id: `distribution-grid:${line.laneId}`, type: 'line', silent: true, z: 1, shape: { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 }, style: { stroke: line.stroke.color, lineWidth: line.stroke.width, lineDash: lineDash(line.stroke.type) } }))
  const summaries = scene.distributionGeometry.summaries.map((line) => ({ id: line.id, type: 'line', silent: true, z: 60, shape: { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 }, style: { stroke: line.color, lineWidth: line.width, lineCap: line.cap } }))
  const frequencySummaries = scene.distributionGeometry.frequencySummaries.map((line) => ({ id: line.id, type: 'line', silent: true, z: 60, shape: { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 }, style: { stroke: line.color, lineWidth: line.width, lineCap: line.cap } }))
  const densitySummaries = scene.distributionGeometry.densitySummaries.flatMap((summary) => [...summary.boxes.map((box, index) => ({ id: `${summary.id}:box:${index}`, type: 'rect', silent: true, z: 30, shape: { x: box.x, y: box.y, width: box.width, height: box.height }, style: { fill: box.fill, opacity: box.opacity, stroke: box.stroke, lineWidth: box.strokeWidth } })), ...summary.lines.map((line, index) => ({ id: `${summary.id}:line:${index}`, type: 'line', silent: true, z: 35, shape: { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 }, style: { stroke: line.color, lineWidth: line.width, lineDash: line.dash } }))])
  const ridgeLaneGraphics = scene.plot.variant === 'ridgeline' ? scene.distributionGeometry.laneLabels.flatMap((label) => {
    const axis = scene.plot.laneAxis, side = axis.placement.kind === 'side' ? axis.placement.side : scene.plot.orientation === 'horizontal' ? 'left' : 'bottom', ticks = axis.ticks.visible ? axis.ticks.length : 0
    const horizontal = scene.plot.orientation === 'horizontal', plotEdge = side === 'left' ? plot.x : side === 'right' ? plot.x + plot.width : side === 'top' ? plot.y : plot.y + plot.height
    const x = horizontal ? plotEdge + (side === 'left' ? -1 : 1) * (Math.max(ticks, axis.labels.gap)) : label.coordinate
    const y = horizontal ? label.coordinate : plotEdge + (side === 'top' ? -1 : 1) * (Math.max(ticks, axis.labels.gap))
    const info = { elementKey: `category-label:${label.axis}:${label.sourceKey}`, sourceSeriesName: '', displayCategory: label.sourceKey, displayValue: label.displayText, selectionTarget: 'category-label' as const, axis: label.axis }
    const text = axis.labels.visible ? [{ id: `distribution-lane-label:${label.laneId}`, type: 'text', z: 50, cursor: 'pointer', info, rotation: horizontal ? 0 : (axis.labels.rotation ?? 0) * Math.PI / 180, originX: x, originY: y, style: { x, y, text: label.displayText, ...graphicTextStyle(axis.labels.style), align: horizontal ? side === 'left' ? 'right' : 'left' : 'center', verticalAlign: horizontal ? 'middle' : side === 'top' ? 'bottom' : 'top', ...(!horizontal ? horizontalCategoryLabelPlacement(side as 'top' | 'bottom', axis.labels.rotation ?? 0) : {}) } }] : []
    const tick = axis.ticks.visible ? [{ id: `distribution-lane-tick:${label.laneId}`, type: 'line', silent: true, z: 2, shape: horizontal ? { x1: plotEdge, y1: y, x2: plotEdge + (side === 'left' ? -ticks : ticks), y2: y } : { x1: x, y1: plotEdge, x2: x, y2: plotEdge + (side === 'top' ? -ticks : ticks) }, style: { stroke: config.axisLineColor, lineWidth: config.axisLineWidth, lineDash: lineDash(config.axisLineType) } }] : []
    return [...tick, ...text]
  }) : []
  const legend = scene.guides.find((guide) => guide.kind === 'categorical-legend'), rail = scene.geometry.reservations['guide:legend'], items = legend?.kind === 'categorical-legend' ? legend.items.filter((item) => item.visible && (item.target.kind === 'series' || item.target.kind === 'group')) : []
  const groups = new Map(scene.plot.groups.map((group) => [group.id, group]))
  const markerWidth = legendMarkerWidth(config.legendMarker, scene.plot.variant === 'kde')
  const legendGroups = items.flatMap((item) => { const group = scene.plot.groups.find((candidate) => { const id = seriesId(`distribution:${candidate.field}`, candidate.categoryKey ?? ''); return item.target.kind === 'series' ? item.target.seriesId === id : item.target.kind === 'group' && item.target.seriesIds.includes(id) }); return group ? [{ item, group }] : [] })
  const nativeSelectionHits = scene.distributionGeometry.marks.map((placement) => { const group = groups.get(placement.groupId)!, size = Math.max(14, placement.markerDiameter); return { rect: { x: placement.x - size / 2, y: placement.y - size / 2, width: size, height: size }, info: { elementKey: placement.mark.legacyKey, sourceSeriesName: group.sourceSeriesName, displayCategory: placement.mark.displayCategory, displayValue: placement.mark.displayValue, displayLabel: placement.mark.displayLabel, displayColor: group.color } } })
  return { animation: true, backgroundColor: scene.document.canvas.background, color: scene.plot.groups.map((group) => group.color), textStyle: { fontFamily: scene.document.theme.fontFamily },
    title: { text: title?.text ?? '', subtext: subtitle?.text ?? '', left: scene.geometry.content.x, top: Math.max(0, scene.geometry.content.y - 8), textStyle: title ? textStyle(title.style) : undefined, subtextStyle: subtitle ? textStyle(subtitle.style) : undefined, itemGap: scene.document.composition.titleSubtitle, triggerEvent: true },
    tooltip: { trigger: scene.plot.variant === 'kde' ? 'axis' : 'item', axisPointer: { axis: scene.plot.orientation === 'horizontal' ? 'x' : 'y' }, formatter: (input: DistributionTooltipEntry | DistributionTooltipEntry[]) => distributionTooltip(input, config) },
    legend: { show: Boolean(legend?.visible && legendGroups.length), data: legendGroups.map(({ group }) => ({ name: rendererName(scene, group), icon: config.legendMarker === 'circle' ? 'circle' : config.legendMarker === 'triangle' ? 'triangle' : config.legendMarker === 'diamond' ? 'diamond' : config.legendMarker === 'square' ? 'rect' : markerWidth === 24 ? 'path://M0 4H24V7H0Z' : scene.plot.variant === 'histogram' ? 'rect' : 'circle', itemStyle: { color: group.color } })), formatter: (name: string) => legendLabelText(legendGroups.find(({ group }) => rendererName(scene, group) === name)?.item.label ?? name, config.legendText, rail, legend?.position, markerWidth), ...legendBoxOptions(rail?.width ?? scene.geometry.content.width, legend?.position, markerWidth), left: rail?.x ?? scene.geometry.content.x, top: rail?.y, textStyle: textStyle(config.legendText) },
    grid: { left: plot.x, top: plot.y, right: canvas.width - plot.x - plot.width, bottom: canvas.height - plot.y - plot.height, containLabel: false, outerBoundsMode: 'none' }, xAxis: distributionAxis(scene, 'x'), yAxis: distributionAxis(scene, 'y'), series: [...frequencySeries(scene), ...derivedShapeSeries(scene), ...markSeries(scene)], graphic: [...verticalAxes, ...gridGraphics, ...summaries, ...frequencySummaries, ...densitySummaries, ...ridgeLaneGraphics, ...footer],
    nativeCategoryLayouts: scene.distributionGeometry.laneLabels.map((label) => ({ axis: label.axis, category: label.sourceKey, left: label.bounds.x, top: label.bounds.y, width: label.bounds.width, size: scene.plot.laneAxis.labels.style.size, rotation: scene.plot.laneAxis.labels.rotation ?? 0, style: scene.plot.laneAxis.labels.style })),
    nativeSelectionHits,
  }
}
