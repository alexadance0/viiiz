import { nonCartesianFrame } from '../../chart-types/nonCartesianFrame'
import type { TreemapNodeScene } from '../../../entities/chart/model/ChartScene'
import { nativeGraphicTextStyle, renderNativeBarScene } from './renderBarScene'
import type { ResolvedTreemapScene } from '../../chart-types/treemap/layout'
import { tooltipTable } from './chartTooltip'


export function renderTreemapScene(scene: ResolvedTreemapScene): Record<string, unknown> {
  const config = scene.compatibilityConfig
  const fake = { ...nonCartesianFrame(scene), geometry: scene.geometry, resolvedReservations: scene.resolvedReservations }

  const option = renderNativeBarScene(fake)
  const all = scene.plot.nodes.flatMap((node) => [node, ...node.children])
  const nodeById = new Map(all.map((node) => [node.id, node]))
  const ordered = [...scene.plot.nodes, ...scene.plot.nodes.flatMap((node) => node.children)]
  const selectionHits = ordered.flatMap((node) => { const geometry = scene.geometry.treemap.nodes[node.id]; return geometry ? [{ rect: geometry.rect, info: { elementKey: node.legacyKey, sourceSeriesName: node.groupName, displayCategory: node.displayCategory, displayValue: node.displayValue, displayLabel: node.displayLabel, displayColor: node.color } }] : [] })
  const series = { id: 'native-treemap', name: 'Treemap', type: 'custom', coordinateSystem: 'none', triggerEvent: true, clip: true, z: 5, data: ordered.map((node) => ({ value: node.value, elementId: node.id, datumId: node.datumId, seriesId: node.seriesId, elementKey: node.legacyKey, sourceSeriesName: node.groupName, displayCategory: node.displayCategory, displayValue: node.displayValue, displayLabel: node.displayLabel, displayColor: node.color })), renderItem: (params: { dataIndex: number }) => {
    const node = ordered[params.dataIndex], geometry = node && scene.geometry.treemap.nodes[node.id]
    if (!node || !geometry) return null
    const info = { elementId: node.id, datumId: node.datumId, seriesId: node.seriesId, elementKey: node.legacyKey, sourceSeriesName: node.groupName, displayCategory: node.displayCategory, displayValue: node.displayValue, displayLabel: node.displayLabel, displayColor: node.color }
    const label = geometry.labelRect && geometry.labelText ? [{ type: 'text', z2: node.role === 'group' ? 4 : 2, silent: false, info, style: { x: geometry.labelRect.x + (node.label.position.endsWith('right') ? geometry.labelRect.width - 4 : node.label.position.endsWith('center') || node.label.position === 'center' ? geometry.labelRect.width / 2 : 4), y: geometry.labelRect.y + geometry.labelRect.height / 2, text: geometry.labelText, ...nativeGraphicTextStyle(node.label.style), fill: node.label.color, fontSize: geometry.fontSize, lineHeight: geometry.lineHeight, fontWeight: node.role === 'group' ? Math.max(700, node.label.style.weight) : node.label.style.weight, align: node.label.position.endsWith('right') ? 'right' : node.label.position.endsWith('center') || node.label.position === 'center' ? 'center' : 'left', verticalAlign: 'middle' } }] : []
    const silhouette = node.role === 'group' && label.length ? [{ ...label[0], z2: 3, info: { ...info, labelHalo: true }, style: { ...label[0].style, fill: node.color, stroke: node.color, lineWidth: Math.max(3, (geometry.fontSize ?? node.label.style.size) * .35), lineJoin: 'round' } }] : []
    return { type: 'group', info, children: [{ type: 'rect', z2: node.role === 'group' ? 0 : 1, info, shape: geometry.rect, style: { fill: node.children.length ? config.canvasBackground : node.color, stroke: config.canvasBackground, lineWidth: node.role === 'group' ? scene.plot.groupGap : 0 }, emphasis: { style: { stroke: config.axisLineColor, lineWidth: Math.max(2, scene.plot.leafGap) } } }, ...silhouette, ...label] }
  } }
  const lookup = (dataIndex: number): TreemapNodeScene | undefined => nodeById.get(ordered[dataIndex]?.id)
  const plot = scene.geometry.plot
  const tooltip = { trigger: 'item', formatter: ({ dataIndex }: { dataIndex?: number }) => {
    const node = lookup(dataIndex ?? -1)
    return node ? tooltipTable(node.displayCategory, [{ name: node.groupName, label: config.yField, value: node.displayValue, color: node.color }]) : ''
  } }
  return { ...option, xAxis: undefined, yAxis: undefined, legend: { show: false }, tooltip, series: [series], nativeSelectionHits: selectionHits, nativeTreemapHits: selectionHits, nativePlotBounds: { left: plot.x, right: plot.x + plot.width, top: plot.y, bottom: plot.y + plot.height }, graphic: option.graphic }
}
