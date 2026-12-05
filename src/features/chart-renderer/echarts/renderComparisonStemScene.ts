import { legendBoxOptions, legendLabelText } from '../../chart-layout/legendLayout'
import { renderAnchoredDirectLabels } from './renderAnchoredDirectLabels'
import type { ChartTextStyle } from '../../../core/types'
import type { CartesianPointScene } from '../../../entities/chart/model/ChartScene'
import type { ResolvedComparisonStemScene } from '../../chart-types/comparison-stem/layout'
import { calendarCategoryGraphics, nativeGraphicTextStyle, nativeTextStyle, renderNativeCartesianAxis } from './renderBarScene'
import { tooltipTable } from './chartTooltip'
import { markerGraphic } from './markerGraphic'
import { directLeaderShape, directLeaderStyle } from '../../chart-layout/directLabelLayout'

const dash = (type: 'solid' | 'dashed' | 'dotted') => type === 'dashed' ? [8, 5] : type === 'dotted' ? [2, 4] : undefined
const pointInfo = (point: CartesianPointScene, seriesName: string, color: string) => ({ elementId: point.id, datumId: point.datumId, seriesId: point.seriesId, elementKey: point.legacyKey, sourceSeriesName: seriesName, displayValue: point.displayValue, displayCategory: point.displayCategory, displayColor: color })
const font = (style: ChartTextStyle) => `${style.italic ? 'italic ' : ''}${style.weight} ${style.size}px ${style.fontFamily}`

export function renderComparisonStemScene(scene: ResolvedComparisonStemScene): Record<string, unknown> {
  if (scene.plot.kind !== 'comparison-stem') throw new Error('Comparison/stem renderer requires resolved comparison/stem geometry.')
  const config = scene.compatibilityConfig, horizontal = scene.plot.orientation === 'horizontal'
  const legendGuide = scene.guides.find((guide) => guide.kind === 'categorical-legend')
  const legendRail = scene.geometry.reservations['guide:legend']
  const names = new Map(scene.plot.series.map((series) => [series.id, series.name]))
  const directGuide = scene.guides.find((guide) => guide.kind === 'direct-series')
  const legendItems = legendGuide?.items.flatMap((item) => item.visible && item.target.kind === 'series' ? [{ ...item, rendererName: names.get(item.target.seriesId) ?? String(item.target.seriesId) }] : []) ?? []
  const legendLabels = new Map(legendItems.map((item) => [item.rendererName, item.label]))
  const series = scene.plot.series.map((source) => {
    const data = source.points.map((point) => ({ value: point.categoryIndex, ...pointInfo(point, source.name, point.marker.fill), itemStyle: { color: point.marker.fill, borderColor: point.marker.stroke, borderWidth: point.marker.strokeWidth, opacity: point.marker.opacity ?? 1 } }))
    return {
    id: source.id, name: source.name, type: 'custom', coordinateSystem: 'none', triggerEvent: true, silent: false, z: 10, itemStyle: { opacity: 1 }, data,
    renderItem: (params: { dataIndex: number }) => {
      const point = source.points[params.dataIndex], resolved = point && scene.comparisonGeometry.points[point.id]
      if (!point || !resolved || point.value == null) return null
      const arrow = scene.plot.variant === 'arrow'
      const connector = arrow ? scene.plot.connectors[point.categoryIndex] : undefined
      const connectorGeometry = connector && scene.comparisonGeometry.connectors[connector.id]
      const dx = connectorGeometry ? connectorGeometry.x2 - connectorGeometry.x1 : 0, dy = connectorGeometry ? connectorGeometry.y2 - connectorGeometry.y1 : 0
      const length = Math.hypot(dx, dy), head = Math.min(point.marker.size, length)
      const ux = length ? dx / length : 0, uy = length ? dy / length : 0
      const shape = arrow && source.role === 'end' && length > 0
        ? { type: 'polyline', shape: { points: [[resolved.x - ux * head - uy * head / 2, resolved.y - uy * head + ux * head / 2], [resolved.x, resolved.y], [resolved.x - ux * head + uy * head / 2, resolved.y - uy * head - ux * head / 2]] } }
        : markerGraphic(point.marker.shape, resolved.x, resolved.y, point.marker.size, Math.min(4, point.marker.size / 2))
      const info = pointInfo(point, source.name, point.marker.fill)
      const interactiveStyle = (data[params.dataIndex]?.itemStyle ?? {}) as Record<string, string | number | undefined>
      const arrowColor = interactiveStyle.fill ?? interactiveStyle.color ?? point.marker.fill
      return { type: 'group', $mergeChildren: 'byName', info, children: [
        ...(!arrow || source.role === 'end' ? [{ ...shape, name: 'marker', info, style: { fill: arrow && length > 0 ? 'none' : interactiveStyle.fill ?? interactiveStyle.color ?? point.marker.fill, stroke: arrow ? arrowColor : interactiveStyle.stroke ?? interactiveStyle.borderColor ?? point.marker.stroke, lineWidth: arrow ? connector?.stroke.width ?? 3 : interactiveStyle.lineWidth ?? interactiveStyle.borderWidth ?? point.marker.strokeWidth, opacity: arrow ? Number(interactiveStyle.opacity ?? 1) * (connector?.stroke.opacity ?? 1) : interactiveStyle.opacity, shadowColor: interactiveStyle.shadowColor, shadowBlur: interactiveStyle.shadowBlur, lineCap: 'round', lineJoin: 'round' } }] : []),
        ...(resolved.label?.visible ? [{ type: 'text', name: 'value-label', info, style: { x: resolved.label.x, y: resolved.label.y, text: point.label.text, fill: point.label.style.color, font: font(point.label.style), align: resolved.label.align, verticalAlign: resolved.label.verticalAlign, lineHeight: Math.round(point.label.style.size * point.label.style.lineHeight / 100) } }] : []),
      ] }
    },
  }})
  const directSeries = scene.plot.series.flatMap((source) => {
    const item = directGuide?.items.find((candidate) => candidate.seriesId === source.id && candidate.visible)
    const geometry = scene.comparisonGeometry.directLabels[source.id]
    if (!item || !geometry) return []
    const info = { value: 0, elementKey: `guide:direct:${source.id}`, sourceSeriesName: source.name, displayCategory: '', displayValue: item.label, displayColor: item.color, selectionTarget: 'guide' as const, itemStyle: { opacity: 1 } }
    const leaderShape = geometry.leader && directLeaderShape(geometry.leader.points[0], horizontal
      ? [geometry.x, geometry.y + 3]
      : [geometry.x + (geometry.align === 'right' ? 3 : -3), geometry.y], horizontal ? 1 : 0)
    return [{
      id: `comparison-direct-guide:${source.id}`, name: `__comparison-direct-guide:${source.name}`, type: 'custom', coordinateSystem: 'none', triggerEvent: true, silent: false, z: 20, data: [info],
      renderItem: () => ({ type: 'group', info, children: [
        ...(leaderShape ? [{ name: `direct-guide-line:${source.id}`, type: 'polyline', info, shape: leaderShape, style: { ...directLeaderStyle(config, item.color), opacity: info.itemStyle.opacity } }] : []),
        { type: 'text', info, style: { x: geometry.x, y: geometry.y, text: item.label, fill: item.style.color, font: font(item.style), align: geometry.align, verticalAlign: geometry.verticalAlign, opacity: info.itemStyle.opacity } },
        ...(item.note && geometry.noteY != null ? [{ type: 'text', info, style: { x: geometry.x, y: geometry.noteY, text: item.note, fill: item.style.color, font: font({ ...item.style, size: Math.max(8, item.style.size - 2), weight: 400 }), align: geometry.align, verticalAlign: 'top', opacity: .78 * info.itemStyle.opacity } }] : []),
      ] }),
    }]
  })
  const anchoredLabels = directGuide?.placement ? renderAnchoredDirectLabels(scene, (id) => {
    const source = scene.plot.series.find((item) => item.id === id)
    if (!source) return undefined
    const end = source.points.flatMap((point) => {
      const position = scene.comparisonGeometry.points[point.id]
      const plot = scene.geometry.plot
      return position && position.x >= plot.x - .1 && position.x <= plot.x + plot.width + .1
        && position.y >= plot.y - .1 && position.y <= plot.y + plot.height + .1 ? [position] : []
    }).sort((a, b) => horizontal ? a.y - b.y : directGuide.side === 'left' ? a.x - b.x : b.x - a.x)[0]
    return end && { x: end.x, y: end.y, name: source.name }
  }) : []
  const connectors = scene.plot.connectors.flatMap((connector) => {
    const geometry = scene.comparisonGeometry.connectors[connector.id]
    if (!geometry) return []
    const sourceSeriesNames = connector.endpointIds.flatMap((id) => scene.plot.series.filter((series) => series.points.some((point) => point.id === id)).map((series) => series.name))
    return [{ id: connector.id, type: 'group', silent: true, z: 2, comparisonConnectorSeriesNames: sourceSeriesNames, children: [
      { type: 'line', shape: { x1: geometry.x1, y1: geometry.y1, x2: geometry.x2, y2: geometry.y2 }, style: { stroke: connector.stroke.color, opacity: connector.stroke.opacity, lineWidth: connector.stroke.width, lineDash: dash(connector.stroke.type), lineCap: 'round' } },
      ...(connector.change?.visible && geometry.changeLabel ? [{ type: 'text', style: { x: geometry.changeLabel.x, y: geometry.changeLabel.y, text: connector.change.label, fill: connector.change.color, font: font(config.valueText), align: geometry.changeLabel.align, verticalAlign: geometry.changeLabel.verticalAlign } }] : []),
    ] }]
  })
  const categoryGrid = scene.comparisonGeometry.categoryGridLines.map((line, index) => ({ id: `comparison-category-grid:${index}`, type: 'line', silent: true, z: 1, shape: line, style: { stroke: config.gridColor, lineWidth: config.gridWidth, lineDash: dash(config.gridType) } }))
  const plot = scene.geometry.plot, canvas = scene.geometry.canvas
  const title = scene.frameElements.find((item) => item.role === 'title'), subtitle = scene.frameElements.find((item) => item.role === 'subtitle')
  const footer = scene.frameElements.filter((item) => item.role === 'note' || item.role === 'source').map((item, index, items) => ({ id: `chart-${item.role}`, type: 'text', left: scene.geometry.content.x, bottom: canvas.height - scene.geometry.content.y - scene.geometry.content.height + (items.length - index - 1) * (Math.round(item.style.size * item.style.lineHeight / 100) + scene.document.composition.noteSource), style: { text: item.text, width: scene.geometry.content.width, overflow: 'break', ...nativeGraphicTextStyle(item.style) } }))
  const verticalAxis = horizontal ? scene.plot.categoryAxis : scene.plot.valueAxis, verticalTitle = verticalAxis.title
  const verticalTitleGraphic = verticalTitle?.visible && verticalTitle.text ? [{ id: 'chart-y-axis-title', type: 'text', left: verticalAxis.placement.kind === 'side' && verticalAxis.placement.side === 'left' ? scene.geometry.content.x : undefined, right: verticalAxis.placement.kind === 'side' && verticalAxis.placement.side === 'right' ? canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined, top: 'middle', rotation: verticalAxis.placement.kind === 'side' && verticalAxis.placement.side === 'right' ? -Math.PI / 2 : Math.PI / 2, style: { text: verticalTitle.text, ...nativeGraphicTextStyle(verticalTitle.style), align: 'center', verticalAlign: 'middle' } }] : []
  return {
    animation: true, backgroundColor: scene.document.canvas.background, color: scene.plot.series.map((item) => item.color), textStyle: { fontFamily: scene.document.theme.fontFamily },
    title: { text: title?.text ?? '', subtext: subtitle?.text ?? '', left: scene.geometry.content.x, top: Math.max(0, scene.geometry.content.y - 8), textStyle: title ? nativeTextStyle(title.style) : undefined, subtextStyle: subtitle ? nativeTextStyle(subtitle.style) : undefined, itemGap: scene.document.composition.titleSubtitle, triggerEvent: true },
    tooltip: { trigger: 'item', formatter: (input: { dataIndex?: number; seriesName?: string }) => {
      const source = scene.plot.series.find((item) => item.name === input.seriesName), point = source?.points[input.dataIndex ?? 0]
      if (!source || !point) return ''
      const paired = scene.plot.variant === 'dumbbell' || scene.plot.variant === 'arrow'
      const rows = (paired ? scene.plot.series : [source]).flatMap((item) => {
        const endpoint = item.points[point.categoryIndex]
        if (!endpoint) return []
        const color = endpoint.marker.fill === 'transparent' ? endpoint.marker.stroke : endpoint.marker.fill
        return [{ name: item.name, label: config.seriesStyles[item.name]?.legendLabel?.trim() || item.name, value: endpoint.displayValue, color }]
      })
      const change = paired ? scene.plot.connectors[point.categoryIndex]?.change?.label : undefined
      return tooltipTable(point.displayCategory, [...rows, ...(change ? [{ label: 'Изменение', value: change }] : [])])
    } },
    legend: { show: Boolean(legendGuide?.visible && legendItems.length), data: legendItems.map((item) => ({ name: item.rendererName, icon: config.legendMarker === 'circle' ? 'circle' : config.legendMarker === 'diamond' ? 'diamond' : config.legendMarker === 'triangle' ? 'triangle' : 'rect', itemStyle: { color: item.color, borderWidth: 0 } })), formatter: (name: string) => legendLabelText(legendLabels.get(name) ?? name, config.legendText, legendRail, legendGuide?.position), ...legendBoxOptions(legendRail?.width ?? scene.geometry.content.width, legendGuide?.position, 10), left: legendRail?.x ?? scene.geometry.content.x, top: legendRail?.y, textStyle: nativeTextStyle(config.legendText) },
    grid: { left: plot.x, top: plot.y, right: canvas.width - plot.x - plot.width, bottom: canvas.height - plot.y - plot.height, containLabel: false, outerBoundsMode: 'none' },
    xAxis: horizontal ? renderNativeCartesianAxis(scene, 'value') : renderNativeCartesianAxis(scene, 'category'),
    yAxis: horizontal ? renderNativeCartesianAxis(scene, 'category') : renderNativeCartesianAxis(scene, 'value'),
    series: [...series, ...directSeries],
    nativeSelectionHits: scene.plot.series.flatMap((source) => source.points.flatMap((point) => {
      const placement = scene.comparisonGeometry.points[point.id]
      if (!placement || point.value == null || scene.plot.variant === 'arrow' && source.role !== 'end') return []
      const size = Math.max(24, point.marker.size)
      const connector = scene.plot.variant === 'arrow' ? scene.comparisonGeometry.connectors[scene.plot.connectors[point.categoryIndex]?.id] : undefined
      const startX = connector?.x1 ?? placement.x, startY = connector?.y1 ?? placement.y
      return [{ rect: { x: Math.min(startX, placement.x) - size / 2, y: Math.min(startY, placement.y) - size / 2, width: Math.abs(startX - placement.x) + size, height: Math.abs(startY - placement.y) + size }, info: pointInfo(point, source.name, point.marker.fill) }]
    })),
    graphic: [...(scene.plot.categoryAxis.calendarTicks ? calendarCategoryGraphics(scene) : categoryGrid), ...connectors, ...anchoredLabels, ...verticalTitleGraphic, ...footer],
  }
}
