import type { ChartConfig, DataTable } from '../../../core/types'
import { getSeriesColor } from '../../../core/seriesColor'

export const sankeyNodeKey = (name: string) => `sankey-node:${name}`

export function sankeyNodeColor(config: ChartConfig, name: string, index: number) {
  return config.elementStyles[sankeyNodeKey(name)]?.color ?? getSeriesColor(config, name, index)
}

export function clearSankeyColors(config: ChartConfig, kind: 'node' | 'link') {
  return Object.fromEntries(Object.entries(config.elementStyles).map(([key, style]) => {
    if (!key.startsWith(`sankey-${kind}:`) || style.color == null) return [key, style]
    const { color: _color, ...rest } = style
    return [key, rest]
  }))
}

export function sankeyGraph(table: DataTable, config: ChartConfig) {
  const weights = new Map<string, { source: string; target: string; value: number }>()
  for (const row of table.rows) {
    const source = String(row[config.xField] ?? '').trim(), target = String(row[config.sankeyTargetField ?? ''] ?? '').trim(), value = row[config.yField]
    if (!source || !target || typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue
    const key = JSON.stringify([source, target])
    weights.set(key, { source, target, value: (weights.get(key)?.value ?? 0) + value })
  }
  const links = [...weights.values()], names = [...new Set(links.flatMap((link) => [link.source, link.target]))]
  const incoming = new Map(names.map((name) => [name, 0])), outgoing = new Map(names.map((name) => [name, [] as typeof links]))
  links.forEach((link) => { incoming.set(link.target, incoming.get(link.target)! + 1); outgoing.get(link.source)!.push(link) })
  const queue = names.filter((name) => !incoming.get(name)), depths = new Map(names.map((name) => [name, 0]))
  for (let index = 0; index < queue.length; index++) {
    const name = queue[index]
    for (const link of outgoing.get(name)!) {
      depths.set(link.target, Math.max(depths.get(link.target)!, depths.get(name)! + 1))
      incoming.set(link.target, incoming.get(link.target)! - 1)
      if (!incoming.get(link.target)) queue.push(link.target)
    }
  }
  const values = new Map(names.map((name) => [name, Math.max(links.filter((link) => link.source === name).reduce((sum, link) => sum + link.value, 0), links.filter((link) => link.target === name).reduce((sum, link) => sum + link.value, 0))]))
  return { names, links, depths, values, overflow: !Number.isFinite(links.reduce((sum, link) => sum + link.value, 0)), cyclic: queue.length !== names.length }
}
