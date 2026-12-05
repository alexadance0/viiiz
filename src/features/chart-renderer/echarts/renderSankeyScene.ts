import { contrastText, mixHexColors } from '../../../core/color'
import { formatChartNumber } from '../../../core/numberFormat'
import { nonCartesianFrame } from '../../chart-types/nonCartesianFrame'
import type { ResolvedSankeyScene } from '../../chart-types/sankey/layout'
import { nativeGraphicTextStyle, renderNativeBarScene } from './renderBarScene'
import { tooltipTable } from './chartTooltip'

export function renderSankeyScene(scene: ResolvedSankeyScene): Record<string, unknown> {
  const config = scene.compatibilityConfig
  const option = renderNativeBarScene({ ...nonCartesianFrame(scene), geometry: scene.geometry, resolvedReservations: scene.resolvedReservations })
  const items = [...scene.plot.links, ...scene.plot.nodes]
  const nodes = new Map(scene.plot.nodes.map((node) => [node.name, node]))
  const incoming = new Map(scene.plot.nodes.map(({ name }) => [name, [] as typeof scene.plot.links]))
  const outgoing = new Map(scene.plot.nodes.map(({ name }) => [name, [] as typeof scene.plot.links]))
  for (const link of scene.plot.links) {
    incoming.get(link.target)?.push(link)
    outgoing.get(link.source)?.push(link)
  }
  const total = (links: typeof scene.plot.links) => links.reduce((sum, link) => sum + link.value, 0)
  const outgoingTotals = new Map([...outgoing].map(([name, links]) => [name, total(links)]))
  const share = (value: number, sum: number) => formatChartNumber(sum > 0 ? value / sum * 100 : 0, {
    ...config, valueMode: 'percent', numberOperation: 'none', numberFactor: 1, numberPrefix: '', numberSuffix: '', valueLabelAffixesLinked: true,
  })
  const itemTooltip = ({ dataIndex }: { dataIndex?: number }) => {
    const item = items[dataIndex ?? -1]
    if (!item) return ''
    const row = (link: typeof scene.plot.links[number], label: string, detail: string) => ({ name: link.legacyKey, label, detail, color: link.color, value: link.displayValue })
    if (!('name' in item)) return tooltipTable(item.displayCategory, [row(item, 'Доля исходящих потоков', share(item.value, outgoingTotals.get(item.source) ?? 0))], '', 'Поток')
    const inputs = incoming.get(item.name) ?? [], outputs = outgoing.get(item.name) ?? []
    const inputTotal = total(inputs), outputTotal = outgoingTotals.get(item.name) ?? 0
    return tooltipTable(item.displayLabel || item.name, [
      ...inputs.map((link) => row(link, `Из «${nodes.get(link.source)?.displayLabel || link.source}»`, `Входящий · ${share(link.value, inputTotal)}`)),
      ...outputs.map((link) => row(link, `В «${nodes.get(link.target)?.displayLabel || link.target}»`, `Исходящий · ${share(link.value, outputTotal)}`)),
    ], '', 'Связанные потоки')
  }
  const connectedKeys = (item: typeof items[number]) => {
    if (!('name' in item)) return [item.legacyKey, nodes.get(item.source)?.legacyKey, nodes.get(item.target)?.legacyKey]
    return [item.legacyKey, ...(incoming.get(item.name) ?? []).flatMap((link) => [link.legacyKey, nodes.get(link.source)?.legacyKey]), ...(outgoing.get(item.name) ?? []).flatMap((link) => [link.legacyKey, nodes.get(link.target)?.legacyKey])]
  }
  const infoFor = (item: typeof items[number]) => ({ elementId: item.id, datumId: item.datumId, seriesId: item.seriesId, elementKey: item.legacyKey, sourceSeriesName: 'name' in item ? item.name : item.source, displayCategory: item.displayCategory, displayValue: item.displayValue, displayLabel: 'displayLabel' in item ? item.displayLabel : undefined, displayColor: item.color })
  return { ...option, xAxis: undefined, yAxis: undefined, legend: { show: false }, tooltip: { trigger: 'item', formatter: itemTooltip }, nativePlotBounds: { left: scene.geometry.plot.x, top: scene.geometry.plot.y, right: scene.geometry.plot.x + scene.geometry.plot.width, bottom: scene.geometry.plot.y + scene.geometry.plot.height }, nativeSelectionHits: [...scene.plot.links.map((link) => {
    const points = scene.geometry.sankey.linkHits[link.id]
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
    const x = Math.min(...xs), y = Math.min(...ys)
    return { points, rect: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, info: infoFor(link) }
  }), ...scene.plot.nodes.flatMap((node) => {
    const { rect, label } = scene.geometry.sankey.nodes[node.id]
    const labelLeft = label.align === 'center' ? label.x - label.width / 2 : label.align === 'right' ? label.x - label.width : label.x
    return [{ rect, info: infoFor(node) }, ...(node.label.visible && node.label.text ? [{ rect: { x: labelLeft, y: label.y - label.height / 2, width: label.width, height: label.height }, info: { ...infoFor(node), selectionTarget: 'value-label' } }] : [])]
  })], series: [{ id: 'native-sankey', name: 'Санкей', type: 'custom', triggerEvent: true, coordinateSystem: 'none', z: 5, data: items.map((item) => ({ value: item.value, ...infoFor(item), hoverKeys: connectedKeys(item) })), renderItem: (params: { dataIndex: number }) => {
    const item = items[params.dataIndex], info = infoFor(item)
    if (!('name' in item)) return { type: 'path', info, shape: { pathData: scene.geometry.sankey.links[item.id] }, style: { fill: item.color, opacity: config.elementStyles[item.legacyKey]?.fillOpacity ?? config.sankeyLinkOpacity ?? .45 }, emphasis: { style: { opacity: .8 } } }
    const { rect, label } = scene.geometry.sankey.nodes[item.id]
    const color = config.sankeyLabelColorByCategory ? item.color : label.inside && config.valueLabelAutoContrast !== false ? contrastText(mixHexColors(item.color, config.canvasBackground ?? '#ffffff', 1 - (config.sankeyLinkOpacity ?? .45))) : item.label.style.color
    const centerX = rect.x + rect.width / 2, centerY = rect.y + rect.height / 2
    const below = label.y > centerY
    const leaderShape = label.align === 'center'
      ? { x1: centerX, y1: below ? rect.y + rect.height : rect.y, x2: label.x, y2: label.y + (below ? -1 : 1) * label.height / 2 }
      : { x1: label.align === 'left' ? rect.x + rect.width : rect.x, y1: centerY, x2: label.x, y2: label.y }
    const displaced = label.align === 'center' ? Math.abs(label.x - centerX) > 3 : Math.abs(label.y - centerY) > 3
    const leader = item.label.visible && item.label.text && !label.inside && displaced
      ? [{ type: 'line', silent: true, shape: leaderShape, style: { stroke: item.color, lineWidth: 1 } }] : []
    return { type: 'group', info, children: [{ type: 'rect', info, shape: rect, style: { fill: item.color } }, ...leader, ...(item.label.visible && item.label.text ? [{ type: 'text', silent: false, info, style: { x: label.x, y: label.y, text: label.text, ...nativeGraphicTextStyle(item.label.style), fill: color, align: label.align, verticalAlign: 'middle' } }] : [])] }
  } }] }
}
