import { isMarimekkoChart } from '../../../core/chartKinds'
import { graphic, helper, type ECharts } from 'echarts/core'
import type Text from 'zrender/lib/graphic/Text.js'
import type { ChartConfig } from '../../../core/types'
import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'
import type { Rect } from '../../chart-layout/geometry'
import { directLeaderShape, directLeaderStyle, packDirectLabels } from '../../chart-layout/directLabelLayout'
import { routeDirectLeaders } from '../../chart-layout/directLeaderRouting'

type Polyline = InstanceType<typeof graphic.Polyline>
type DirectLabelSide = 'left' | 'right'
type LabelSeries = { id?: string; name?: string; segmentOf?: string; customBarOf?: string; directLabelSide?: DirectLabelSide; directLabelAnchor?: [string | number, number] }

export interface EditableDirectLabel { id: string; seriesId: string; seriesName?: string; side?: DirectLabelSide; name: string; bounds: Rect; texts: Text[]; leaders: Polyline[] }
const automaticPositions = new WeakMap<Text, { x: number; y: number }>()
const automaticLeaders = new WeakMap<Polyline, number[][]>()
const addedLeaders = new WeakMap<ECharts, Polyline[]>()
const edgeAttachedLeaders = new WeakSet<Polyline>()
const hiddenLabels = new WeakMap<ECharts, Array<Text | Polyline>>()
const normalize = (text: string) => text.replace(/\{[^{}|]+\|([^{}]*)\}/g, '$1').replace(/\s+/g, ' ').trim()
const bounds = (text: Text): Rect => {
  const rect = text.getBoundingRect().clone()
  rect.applyTransform(text.getComputedTransform())
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
}
const union = (rects: Rect[]): Rect => {
  const x = Math.min(...rects.map((rect) => rect.x)), y = Math.min(...rects.map((rect) => rect.y))
  return { x, y, width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x, height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y }
}
const closestLabelEdge = ([x, y]: number[], box: Rect) => [
  Math.max(box.x - 3, Math.min(x, box.x + box.width + 3)),
  Math.max(box.y - 3, Math.min(y, box.y + box.height + 3)),
]

function setLeaderPoints(leader: Polyline, points: number[][]) {
  const axis = (leader.shape as Polyline['shape'] & { leaderAxis?: 0 | 1 }).leaderAxis
  leader.setShape(axis == null ? { points } : directLeaderShape(points[0], points.at(-1)!, axis))
}

export function collectDirectLabels(instance: ECharts, scene: ResolvedScene): EditableDirectLabel[] {
  const guide = scene.guides.find((guide) => guide.kind === 'direct-series')
  if (!guide?.visible) return []
  const texts = new Set<Text>()
  for (const element of instance.getZr().storage.getDisplayList(true)) {
    if (element.type === 'tspan' && element.parent?.type === 'text' && !element.ignore && !element.invisible) texts.add(element.parent as unknown as Text)
  }
  const seriesOptions = instance.getOption().series as LabelSeries[]
  const owners = new Map<Text, { id?: string; name?: string; side?: DirectLabelSide }>()
  for (const text of texts) {
    let element = text as unknown as { parent?: unknown; __hostTarget?: unknown; info?: { seriesId?: string; sourceSeriesName?: string } }
    for (let depth = 0; element && depth < 12; depth++) {
      if (element.info?.seriesId || element.info?.sourceSeriesName) { owners.set(text, { id: element.info.seriesId, name: element.info.sourceSeriesName }); break }
      const data = helper.getECData(element as unknown as Parameters<typeof helper.getECData>[0])
      if (['xAxis', 'yAxis', 'title', 'legend'].includes(String(data.eventData?.componentType))) { texts.delete(text); break }
      const index = data.seriesIndex
      if (index != null && seriesOptions[index]) {
        const series = seriesOptions[index]
        owners.set(text, { id: series.id, name: series.segmentOf ?? series.customBarOf ?? series.name, side: series.directLabelSide }); break
      }
      element = (element.parent ?? element.__hostTarget) as typeof element
    }
  }
  return guide.items.filter((item) => item.visible).flatMap((item) => {
    const sources = scene.plot.kind === 'dual-axis' ? scene.plot.layers.flatMap<{ id: string; name: string }>((layer) => layer.plot.series) : 'series' in scene.plot && Array.isArray(scene.plot.series) ? scene.plot.series : 'layers' in scene.plot && Array.isArray(scene.plot.layers) ? scene.plot.layers : []
    const source = sources.find((series) => 'id' in series && series.id === item.seriesId)
    const sourceName = source && 'name' in source ? source.name : undefined
    const expected = [item.label, `${item.label}${item.note ? `\n${item.note}` : ''}`, ...(item.note ? [item.note] : [])].map(normalize)
    const matches = [...texts].filter((text) => {
      const owner = owners.get(text)
      return expected.includes(normalize(String(text.style.text ?? ''))) && (!owner || owner.id === item.seriesId || owner.id?.endsWith(`:${item.seriesId}`) || sourceName != null && owner.name === sourceName)
    })
    const groups: Text[][] = []
    for (const text of matches.sort((a, b) => bounds(a).x - bounds(b).x)) {
      const box = bounds(text)
      const side = owners.get(text)?.side
      const group = groups.find((group) => {
        const groupSide = owners.get(group[0])?.side
        if (side || groupSide) return side === groupSide
        const other = union(group.map(bounds))
        return Math.abs(box.x - other.x) < Math.max(box.width, other.width) && Math.abs(box.y - other.y) < Math.max(40, box.height + other.height)
      })
      if (group) group.push(text); else groups.push([text])
    }
    groups.sort((a, b) => Number(owners.get(a[0])?.side === 'right') - Number(owners.get(b[0])?.side === 'right'))
    return groups.map((texts, index) => {
      const leaders = new Set<Polyline>()
      for (const text of texts) {
        const line = text.__hostTarget?.getTextGuideLine()
        if (line?.type === 'polyline') leaders.add(line as unknown as Polyline)
      }
      for (const element of instance.getZr().storage.getDisplayList()) {
        if (element.type === 'polyline' && (element.name === `direct-guide-line:${item.seriesId}` || String(element.id).includes(`direct-guide-line:${item.seriesId}`))) leaders.add(element as unknown as Polyline)
      }
      return { id: `${scene.compatibilityConfig.kind}:${item.seriesId}:${index}`, seriesId: item.seriesId, seriesName: sourceName, side: owners.get(texts[0])?.side, name: normalize(item.label), texts, leaders: [...leaders], bounds: union(texts.map(bounds)) }
    })
  })
}

export function moveDirectLabel(label: EditableDirectLabel, x: number, y: number) {
  const dx = x - label.bounds.x - label.bounds.width / 2, dy = y - label.bounds.y - label.bounds.height / 2
  const movedBounds = { ...label.bounds, x: label.bounds.x + dx, y: label.bounds.y + dy }
  for (const text of label.texts) {
    if (!automaticPositions.has(text)) automaticPositions.set(text, { x: Number(text.style.x ?? 0), y: Number(text.style.y ?? 0) })
    const origin = text.transformCoordToLocal(0, 0), target = text.transformCoordToLocal(dx, dy)
    text.setStyle({ x: Number(text.style.x ?? 0) + target[0] - origin[0], y: Number(text.style.y ?? 0) + target[1] - origin[1] })
  }
  for (const leader of label.leaders) {
    const points = leader.shape.points?.map((point) => [...point]) ?? []
    if (!points.length) continue
    if (!automaticLeaders.has(leader)) automaticLeaders.set(leader, points.map((point) => [...point]))
    const [lastX, lastY] = points.at(-1)!
    points[points.length - 1] = edgeAttachedLeaders.has(leader) ? closestLabelEdge(points[0], movedBounds) : [lastX + dx, lastY + dy]
    setLeaderPoints(leader, points)
  }
  label.bounds = movedBounds
}

// Native end labels reuse their Text objects; clear our offsets before ECharts lays them out again.
export function restoreDirectLabelPositions(instance: ECharts) {
  for (const line of addedLeaders.get(instance) ?? []) instance.getZr().remove(line)
  addedLeaders.delete(instance)
  for (const text of hiddenLabels.get(instance) ?? []) { text.ignore = false; text.markRedraw() }
  hiddenLabels.delete(instance)
  for (const element of instance.getZr().storage.getDisplayList()) {
    const line = element as unknown as Polyline, points = automaticLeaders.get(line)
    if (points) { setLeaderPoints(line, points); automaticLeaders.delete(line) }
    if (element.parent?.type !== 'text') continue
    const text = element.parent as unknown as Text, position = automaticPositions.get(text)
    if (position) { text.setStyle(position); automaticPositions.delete(text) }
  }
}

export function applyDirectLabelPositions(instance: ECharts, scene: ResolvedScene, config: ChartConfig) {
  restoreDirectLabelPositions(instance)
  let labels = collectDirectLabels(instance, scene)
  const hidden: Array<Text | Polyline> = []
  const hide = (element: Text | Polyline) => { element.ignore = true; element.markRedraw(); hidden.push(element) }
  const guide = scene.guides.find((item) => item.kind === 'direct-series')
  const bar = scene.plot.kind === 'bar' && !isMarimekkoChart(config.kind)
  const above = bar && scene.plot.kind === 'bar' && scene.plot.orientation === 'horizontal'
  if (guide?.visible && (bar || ['line', 'area', 'smoothing', 'interval'].includes(scene.plot.kind)) && guide.placement !== 'inside') {
    const plot = scene.geometry.plot
    const sides = new Map<boolean, EditableDirectLabel[]>()
    const leaders: Polyline[] = []
    const series = instance.getOption().series as LabelSeries[]
    for (const label of labels) {
      const left = label.side ? label.side === 'left' : !above && label.bounds.x + label.bounds.width / 2 < plot.x + plot.width / 2
      const items = sides.get(left) ?? []
      items.push(label)
      sides.set(left, items)
    }
    labels = [...sides].flatMap(([left, items]) => {
      const axis = above ? 'x' : 'y', size = above ? 'width' : 'height'
      const limits = above ? scene.geometry.content : plot
      let min = limits[axis], max = min + limits[size]
      if (config.kind === 'bump') {
        // Labels centered on the first and last ranks can straddle the plot boundary.
        min = Math.max(0, Math.min(min, ...items.map(({ bounds }) => bounds.y)))
        max = Math.min(instance.getHeight(), Math.max(max, ...items.map(({ bounds }) => bounds.y + bounds.height)))
      }
      let room = max - min + 5
      const center = ({ bounds }: EditableDirectLabel) => bounds[axis] + bounds[size] / 2
      const anchors = new Map(items.map((label) => {
        const x = left ? label.bounds.x + label.bounds.width : label.bounds.x
        const y = label.bounds.y + label.bounds.height / 2
        const existing = label.leaders[0]?.shape.points?.[0]
        if (existing) return [label, existing]
        const candidates = series.flatMap(({ directLabelAnchor, directLabelSide, id, segmentOf }) => {
          if (!directLabelAnchor || label.side && directLabelSide !== label.side || !(id === label.seriesId || id?.endsWith(`:${label.seriesId}`) || segmentOf === label.seriesName)) return []
          const point = instance.convertToPixel({ gridIndex: 0 }, directLabelAnchor) as number[]
          return point?.every(Number.isFinite) ? [point] : []
        })
        const nearest = candidates.sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0]
        return [label, nearest ?? (above ? [center(label), plot.y] : [left ? plot.x : plot.x + plot.width, y])]
      }))
      const crossAxis = above ? 0 : 1
      const visible = items.sort((a, b) => anchors.get(a)![crossAxis] - anchors.get(b)![crossAxis] || center(a) - center(b)).filter((item) => {
        if (config.directLabelPositions?.[item.id]) return true
        if (item.bounds[size] + 5 <= room) { room -= item.bounds[size] + 5; return true }
        for (const element of [...item.texts, ...item.leaders]) hide(element)
        return false
      })
      const automatic = visible.filter((item) => !config.directLabelPositions?.[item.id])
      const packed = packDirectLabels(automatic.map((item) => ({ center: item.bounds[axis] + item.bounds[size] / 2, size: item.bounds[size] })), min, max)
      for (const label of visible) {
        const naturalX = label.bounds.x + label.bounds.width / 2
        const naturalY = label.bounds.y + label.bounds.height / 2
        const position = packed[automatic.indexOf(label)]
        const targetX = above ? position ?? naturalX : naturalX, targetY = above ? naturalY : position ?? naturalY
        const item = guide.items.find((item) => item.seriesId === label.seriesId)
        const pinned = config.directLabelPositions?.[label.id]
        const anchor = anchors.get(label)!
        const moved = pinned
          ? Math.abs(pinned.x * instance.getWidth() - naturalX) > 1 || Math.abs(pinned.y * instance.getHeight() - naturalY) > 1
          : Math.abs((above ? targetX : targetY) - anchor[crossAxis]) > 1
        const x = left ? label.bounds.x + label.bounds.width : label.bounds.x
        const lineHeight = item ? Math.round(item.style.size * item.style.lineHeight / 100) : label.bounds.height
        const edge = above ? [naturalX, label.bounds.y + label.bounds.height + 3] : [x + (left ? 3 : -3), label.bounds.y + Math.min(lineHeight, label.bounds.height) / 2]
        if (bar) for (const leader of label.leaders) {
          if (!leader.shape.points?.length) continue
          automaticLeaders.set(leader, leader.shape.points)
          setLeaderPoints(leader, [leader.shape.points[0], edge])
        }
        if (!label.leaders.length && item && (item.leaderLine || config.kind !== 'bump' && config.seriesStyles[label.seriesName ?? '']?.showLegendLine !== false && moved)) {
          const ranking = config.kind === 'bump'
          // A centered endpoint leaves room to branch from a rank shared by several series.
          const end = ranking ? pinned ? closestLabelEdge(anchor, label.bounds) : [edge[0], naturalY] : edge
          const line = new graphic.Polyline({ silent: true, z: 49, shape: directLeaderShape(anchor, end, above ? 1 : 0), style: directLeaderStyle(config, item.color) })
          if (ranking && pinned) edgeAttachedLeaders.add(line)
          label.leaders.push(line)
          leaders.push(line)
          instance.getZr().add(line)
        }
        if (targetX !== naturalX || targetY !== naturalY) moveDirectLabel(label, targetX, targetY)
      }
      return visible
    })
    addedLeaders.set(instance, leaders)
  }
  for (const label of labels) {
    const position = config.directLabelPositions?.[label.id]
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) moveDirectLabel(label, position.x * instance.getWidth(), position.y * instance.getHeight())
  }
  const candidates = labels.map((label) => ({
    label, pinned: Boolean(config.directLabelPositions?.[label.id]), bounds: label.bounds,
    leaders: label.leaders.filter((leader) => (leader.shape.points?.length ?? 0) > 1).map((leader) => ({
      leader, points: leader.shape.points, axis: (leader.shape as Polyline['shape'] & { leaderAxis?: 0 | 1 }).leaderAxis ?? 0,
    })),
  }))
  if (candidates.some(({ pinned, leaders }) => !pinned && leaders.length)) {
    const routes = routeDirectLeaders(candidates, config.directLabelLineWidth)
    labels = candidates.flatMap((candidate) => {
      const { label, pinned, leaders } = candidate
      if (pinned) return [label]
      const routesForLabel = routes.get(candidate)
      if (!routesForLabel) {
        for (const element of [...label.texts, ...label.leaders]) hide(element)
        return []
      }
      leaders.forEach(({ leader, points }, index) => {
        if (points === routesForLabel[index]) return
        if (!automaticLeaders.has(leader)) automaticLeaders.set(leader, points)
        leader.setShape({ points: routesForLabel[index] })
      })
      return [label]
    })
  }
  hiddenLabels.set(instance, hidden)
  instance.getZr().flush()
  return labels
}
