import type { ChartConfig, ChartTextStyle } from '../../core/types'
import { measureTextWidth } from '../../core/textMetrics'
import type { ChartScene, ResolvedScene } from '../../entities/chart/model/ChartScene'
import type { DirectSeriesGuideItem } from './guides/types'
import { layoutText, plainTextDocument } from './textLayout'

export const MAX_DIRECT_LABEL_RAIL_FRACTION = .32

export const stackedLabelGap = (gap: number, stacked: boolean, seriesCount: number) => gap + (stacked && seriesCount >= 3 ? 24 : 0)

export function directLeaderShape(start: number[], end: number[], axis: 0 | 1) {
  const delta = end[axis] - start[axis]
  const crossAxis = axis === 0 ? 1 : 0
  if (Math.abs(delta) < 1 || Math.abs(end[crossAxis] - start[crossAxis]) < 1) {
    return { points: [start, end], smooth: 0, leaderAxis: axis }
  }
  const lead = Math.sign(delta) * Math.min(8, Math.abs(delta) * .3)
  const from = [...start], to = [...end]
  from[axis] += lead
  to[axis] -= lead
  return { points: [start, from, to, end], smooth: 0, leaderAxis: axis }
}

export const directLeaderStyle = (config: Pick<ChartConfig, 'directLabelLineWidth' | 'directLabelLineType'>, color: string) => ({
  fill: 'none', stroke: color, lineWidth: config.directLabelLineWidth ?? 1,
  lineDash: config.directLabelLineType === 'dashed' ? [6, 4] : config.directLabelLineType === 'dotted' ? [2, 3] : undefined,
  lineCap: 'round' as const, lineJoin: 'round' as const,
})

export function packDirectLabels(items: Array<{ center: number; size: number }>, min: number, max: number, gap = 5) {
  if (!items.length) return []
  const offsets = items.map((item, index) => index ? 0 : item.size / 2)
  for (let i = 1; i < items.length; i++) offsets[i] = offsets[i - 1] + (items[i - 1].size + items[i].size) / 2 + gap
  const low = min, high = max - items.at(-1)!.size / 2 - offsets.at(-1)!
  const blocks: Array<{ sum: number; count: number }> = []
  for (let i = 0; i < items.length; i++) {
    blocks.push({ sum: items[i].center - offsets[i], count: 1 })
    while (blocks.length > 1 && blocks.at(-2)!.sum / blocks.at(-2)!.count > blocks.at(-1)!.sum / blocks.at(-1)!.count) {
      const last = blocks.pop()!, previous = blocks.at(-1)!
      previous.sum += last.sum; previous.count += last.count
    }
  }
  const base = blocks.flatMap(({ sum, count }) => Array(count).fill(Math.max(low, Math.min(high, sum / count))) as number[])
  return base.map((value, index) => value + offsets[index])
}

export function aboveDirectLabelPlan(items: DirectSeriesGuideItem[], width: number) {
  const size = (item: DirectSeriesGuideItem) => ({
    width: Math.max(...`${item.label}\n${item.note ?? ''}`.split('\n').map((line) => measureTextWidth(line, item.style.size, item.style.fontFamily, item.style.weight))),
    height: Math.round(item.style.size * item.style.lineHeight / 100) * `${item.label}${item.note ? `\n${item.note}` : ''}`.split('\n').length,
  })
  const dimensions = items.map(size)
  const perRow = Math.max(1, Math.floor((width + 5) / (Math.max(0, ...dimensions.map((entry) => entry.width)) + 5)))
  const rowHeight = Math.max(0, ...dimensions.map((entry) => entry.height)) + 5
  return { perRow, rowHeight, size, height: Math.ceil(items.length / perRow) * rowHeight }
}

export function wrapSeriesLabel(text: string, style: ChartTextStyle, maxWidth = 160) {
  if (text.includes('\n') || measureTextWidth(text, style.size, style.fontFamily, style.weight) <= maxWidth) return text
  const words = text.trim().split(/\s+/)
  let best = text, bestWidth = Infinity
  for (let split = 1; split < words.length; split++) {
    const lines = [words.slice(0, split).join(' '), words.slice(split).join(' ')]
    const width = Math.max(...lines.map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight)))
    if (width < bestWidth) { best = lines.join('\n'); bestWidth = width }
  }
  return best
}

export function prepareDirectLabelLayout<T extends ChartScene | ResolvedScene>(scene: T): T {
  const config = scene.compatibilityConfig
  if (config.directLabelWrap === false) return scene
  const { canvas, composition } = scene.document
  const labelWidth = config.directLabelMaxWidth ?? 160
  const railWidth = Math.max(1, (canvas.width - composition.canvasInsets.left - composition.canvasInsets.right) * MAX_DIRECT_LABEL_RAIL_FRACTION - composition.directLabelPlot - 2)
  return { ...scene, guides: scene.guides.map((guide) => guide.kind !== 'direct-series' ? guide : {
    ...guide, items: guide.items.map((item) => {
      if (config.kind !== 'bump' || !item.visible) return { ...item, label: wrapSeriesLabel(item.label, item.style, labelWidth) }
      const widestWord = Math.max(1, ...`${item.label} ${item.note ?? ''}`.split(/\s+/).map((word) => measureTextWidth(word, item.style.size, item.style.fontFamily, item.style.weight)))
      const minimumSize = Math.min(item.style.size, Math.max(12, Math.floor(item.style.size * 2 / 3)))
      const size = Math.max(minimumSize, Math.min(item.style.size, Math.floor(item.style.size * railWidth / widestWord)))
      const style = { ...item.style, size }
      const fit = (text: string) => layoutText({ document: plainTextDocument(text, style), maxWidth: railWidth }).lines.join('\n')
      const label = wrapSeriesLabel(item.label, style, Math.min(labelWidth, railWidth))
      return { ...item, style, label: fit(label), note: item.note ? fit(item.note) : undefined }
    }),
  }) }
}
