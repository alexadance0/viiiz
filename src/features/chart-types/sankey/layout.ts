import type { NativeSankeyChartScene, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import type { Rect } from '../../chart-layout/geometry'
import { resolveNativeCartesianScene } from '../bar/layout'
import { nonCartesianFrame } from '../nonCartesianFrame'
import { wrapTreemapLabelText } from '../treemap/text'
import { measureTextWidth } from '../../../core/textMetrics'

export type SankeyNodeGeometry = { rect: Rect; label: { x: number; y: number; text: string; align: 'left' | 'right' | 'center'; width: number; height: number; inside: boolean } }
export type ResolvedSankeyScene = ResolvedScene & NativeSankeyChartScene & { geometry: ResolvedScene['geometry'] & { sankey: { nodes: Record<string, SankeyNodeGeometry>; links: Record<string, string>; linkHits: Record<string, Array<[number, number]>> } } }

export function resolveNativeSankeyScene(scene: NativeSankeyChartScene): ResolvedSankeyScene {
  const base = resolveNativeCartesianScene(nonCartesianFrame(scene)), config = scene.compatibilityConfig, plot = base.geometry.plot
  const vertical = config.sankeyOrientation === 'vertical'
  // Lay out nodes in flow coordinates, then swap axes for top-to-bottom charts.
  const bounds = vertical ? { x: plot.y, y: plot.x, width: plot.height, height: plot.width } : plot
  const point = (x: number, y: number): [number, number] => vertical ? [y, x] : [x, y]
  const nodes: Record<string, SankeyNodeGeometry> = {}, links: Record<string, string> = {}, linkHits: Record<string, Array<[number, number]>> = {}
  const maxDepth = Math.max(1, ...scene.plot.nodes.map((node) => node.depth))
  const byNodeName = new Map(scene.plot.nodes.map((node) => [node.name, node]))
  const children = new Map(scene.plot.nodes.map((node) => [node.name, [] as string[]]))
  for (const link of scene.plot.links) children.get(link.source)!.push(link.target)
  const terminal = new Set(scene.plot.nodes.filter((node) => !children.get(node.name)!.length).map((node) => node.name))
  const columns = Array.from({ length: maxDepth + 1 }, (_, depth) => scene.plot.nodes.filter((node) => (config.sankeyNodeAlign === 'justify' && terminal.has(node.name) ? maxDepth : node.depth) === depth))
  if (config.sankeyNodeAlign === 'justify') {
    // Expand each branch before its next sibling, including endpoints moved to the last stage.
    const order = new Map<string, number>()
    const pending = scene.plot.nodes.filter((node) => node.depth === 0).map((node) => node.name).reverse()
    while (pending.length) {
      const name = pending.pop()!
      if (order.has(name)) continue
      order.set(name, order.size)
      pending.push(...[...children.get(name)!].reverse())
    }
    for (const column of columns) column.sort((a, b) => order.get(a.name)! - order.get(b.name)!)
  }
  const outside = config.sankeyLabelPosition !== 'inside'
  const compact = outside && config.sankeyCompactLabels
  const labelText = (node: typeof scene.plot.nodes[number]) => {
    const isEndpoint = node.depth === 0 || terminal.has(node.name)
    if (compact && isEndpoint && !node.displayLabel.includes('\n') && node.label.text === `${node.displayLabel}\n${node.displayValue}`) {
      return `${node.displayLabel} ${node.displayValue}`
    }
    return node.label.text
  }
  const rail = outside ? Math.min(180, plot.width * .22) : Math.min(90, plot.width * .12)
  const labelRail = (nodes: typeof scene.plot.nodes) => {
    if (!compact) return rail
    const widths = nodes.filter((node) => node.label.visible).flatMap((node) =>
      labelText(node).split('\n').map((line) => measureTextWidth(line, node.label.style.size, node.label.style.fontFamily, node.label.style.weight) + 24),
    )
    return Math.min(plot.width * .3, Math.max(rail, ...widths))
  }
  const verticalLabels = new Map(vertical ? columns.flatMap((column) => column.map((node) => {
    const { size, fontFamily, weight, lineHeight } = node.label.style
    const maxWidth = Math.max(size, (plot.width - 6 * (column.length - 1)) / column.length)
    const lines = wrapTreemapLabelText(labelText(node), maxWidth, size, fontFamily, weight)
    const width = Math.max(0, ...lines.map((line) => measureTextWidth(line, size, fontFamily, weight)))
    return [node.id, { text: lines.join('\n'), width, height: lines.length * size * lineHeight / 100 }] as const
  })) : [])
  const rowRail = (nodes: typeof scene.plot.nodes) => {
    if (!outside) return 0
    return Math.min(plot.height * .28, Math.max(0, ...nodes.filter((node) => node.label.visible && node.label.text)
      .map((node) => verticalLabels.get(node.id)!.height + 8)))
  }
  const endpoints = scene.plot.nodes.filter((node) => terminal.has(node.name))
  const leftRail = vertical ? rowRail(columns[0]) : labelRail(columns[0])
  const rightRail = vertical ? rowRail(endpoints) : labelRail(endpoints)
  const usableWidth = bounds.width - leftRail - rightRail
  const nodeWidth = Math.min(40, Math.max(1, config.sankeyNodeWidth ?? 10), vertical ? Math.max(1, usableWidth / (maxDepth + 1)) : 40)
  const width = Math.max(nodeWidth * 2, usableWidth)
  const gap = Math.min(Math.max(0, config.sankeyNodeGap ?? 24), bounds.height / Math.max(2, ...columns.map((column) => column.length)) / 2)
  const scale = Math.max(0, Math.min(...columns.filter((column) => column.length).map((column) => (bounds.height - gap * (column.length - 1)) / column.reduce((sum, node) => sum + node.value, 0))))
  const columnEntries = [...columns.entries()]
  if (config.sankeyNodeAlign === 'justify') columnEntries.reverse()
  for (const [depth, column] of columnEntries) {
    let y = bounds.y
    let remainingHeight = column.reduce((sum, node) => sum + node.value * scale, 0) + gap * Math.max(0, column.length - 1)
    const x = bounds.x + leftRail + depth / maxDepth * (width - nodeWidth)
    for (const node of column) {
      if (config.sankeyNodeAlign === 'justify' && !terminal.has(node.name)) {
        const childTop = Math.min(...children.get(node.name)!.map((name) => nodes[byNodeName.get(name)!.id].rect.y))
        y = Math.max(y, Math.min(childTop, bounds.y + bounds.height - remainingHeight))
      }
      const rect = { x, y, width: nodeWidth, height: node.value * scale }
      const isTerminal = terminal.has(node.name), inside = !outside || depth > 0 && !isTerminal
      if (vertical) {
        const label = verticalLabels.get(node.id)!
        const below = inside ? depth === 0 : isTerminal
        const offset = 8 + label.height / 2
        nodes[node.id] = { rect, label: {
          ...label, x: y + rect.height / 2, y: below ? x + nodeWidth + offset : x - offset, align: 'center', inside,
        } }
      } else {
        const align = !outside && depth === 0 ? 'left' : depth === 0 || inside ? 'right' : 'left'
        const labelWidth = inside ? Math.max(30, (width - nodeWidth) / maxDepth - 24) : (depth > 0 ? rightRail : leftRail) - 12
        const style = node.label.style, text = wrapTreemapLabelText(labelText(node), labelWidth, style.size, style.fontFamily, style.weight).join('\n')
        const height = text.split('\n').length * style.size * style.lineHeight / 100
        nodes[node.id] = { rect, label: { x: align === 'right' ? x - 10 : x + nodeWidth + 10, y: y + rect.height / 2, text, align, width: labelWidth, height, inside } }
      }
      y += rect.height + gap
      remainingHeight -= rect.height + gap
    }
    // Keep small endpoint captions readable without changing the flow thickness.
    const captions = column.filter((node) => node.label.visible && node.label.text && (vertical || !nodes[node.id].label.inside))
      .map((node) => nodes[node.id].label)
    const coordinate = vertical ? 'x' : 'y'
    const size = vertical ? 'width' : 'height'
    let bottom = bounds.y
    for (const label of captions) {
      label[coordinate] = Math.max(label[coordinate], bottom + label[size] / 2)
      bottom = label[coordinate] + label[size] / 2 + 6
    }
    let top = bounds.y + bounds.height
    for (const label of [...captions].reverse()) {
      label[coordinate] = Math.min(label[coordinate], top - label[size] / 2)
      top = label[coordinate] - label[size] / 2 - 6
    }
  }
  const byName = new Map(scene.plot.nodes.map((node) => [node.name, nodes[node.id].rect]))
  const sourceOffsets = new Map<string, number>(), targetOffsets = new Map<string, number>()
  const orderedLinks = [...scene.plot.links].sort((a, b) => byName.get(a.source)!.y - byName.get(b.source)!.y || byName.get(a.target)!.y - byName.get(b.target)!.y)
  for (const link of orderedLinks) {
    const source = byName.get(link.source)!, target = byName.get(link.target)!
    const sy = source.y + (sourceOffsets.get(link.source) ?? 0), ty = target.y + (targetOffsets.get(link.target) ?? 0), h = link.value * scale
    const x1 = source.x + source.width, x2 = target.x, bend = (x2 - x1) * Math.min(1, Math.max(0, config.sankeyCurvature ?? .5))
    links[link.id] = `M${point(x1, sy)} C${point(x1 + bend, sy)} ${point(x2 - bend, ty)} ${point(x2, ty)} L${point(x2, ty + h)} C${point(x2 - bend, ty + h)} ${point(x1 + bend, sy + h)} ${point(x1, sy + h)} Z`
    const edge = Array.from({ length: 25 }, (_, index): [number, number] => {
      const t = index / 24, u = 1 - t
      return [u ** 3 * x1 + 3 * u ** 2 * t * (x1 + bend) + 3 * u * t ** 2 * (x2 - bend) + t ** 3 * x2, sy + (ty - sy) * (3 * t ** 2 - 2 * t ** 3)]
    })
    linkHits[link.id] = [...edge.map(([x, y]) => point(x, y)), ...[...edge].reverse().map(([x, y]) => point(x, y + h))]
    sourceOffsets.set(link.source, (sourceOffsets.get(link.source) ?? 0) + h)
    targetOffsets.set(link.target, (targetOffsets.get(link.target) ?? 0) + h)
  }
  if (vertical) for (const node of Object.values(nodes)) {
    const { x, y, width, height } = node.rect
    node.rect = { x: y, y: x, width: height, height: width }
  }
  return { ...scene, resolvedReservations: base.resolvedReservations, geometry: { ...base.geometry, elements: { ...base.geometry.elements, ...Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, node.rect])) }, sankey: { nodes, links, linkHits } } }
}
