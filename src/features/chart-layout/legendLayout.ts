import { measureTextWidth, wrapMeasuredText } from '../../core/textMetrics'
import type { ChartTextStyle } from '../../core/types'
import type { Rect } from './geometry'
import { layoutText, plainTextDocument } from './textLayout'

const markerGap = 5
const itemHeight = 10
const itemGap = 18
const padding = 5

const isSideLegend = (position: string | undefined) => position === 'left' || position === 'right'
const innerWidth = (width: number, inset = padding) => Math.max(1, width - inset * 2)

export const legendMarkerWidth = (marker: string | undefined, autoLine: boolean) =>
  marker === 'line' || (marker ?? 'auto') === 'auto' && autoLine ? 24 : 10

export function legendBoxOptions(width: number, position: string | undefined, markerWidth: number) {
  const side = isSideLegend(position)
  return { orient: side ? 'vertical' as const : 'horizontal' as const, width: side ? undefined : innerWidth(width), padding, itemWidth: markerWidth, itemHeight, itemGap }
}

export const legendItemWidth = (label: string, style: ChartTextStyle, markerRail = 64) => Math.max(0, ...label.split('\n').map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight))) + markerRail

export function sideLegendWidth(labels: string[], style: ChartTextStyle, content: Rect) {
  const natural = Math.max(90, ...labels.map((label) => legendItemWidth(label, style)))
  return Math.ceil(Math.min(natural, Math.max(90, content.width - 160)))
}

function horizontalLabel(label: string, style: ChartTextStyle, width: number, markerWidth: number, inset = padding) {
  return layoutText({ document: plainTextDocument(label, style), maxWidth: Math.max(1, innerWidth(width, inset) - markerWidth - markerGap) })
}

export function legendLabelText(label: string, style: ChartTextStyle, rail: Rect | undefined, position: string | undefined, markerWidth = 10) {
  if (!rail) return label
  if (isSideLegend(position)) return wrapMeasuredText(label, style.size, Math.max(1, rail.width - 64), style.fontFamily, style.weight, false).text
  return horizontalLabel(label, style, rail.width, markerWidth).lines.join('\n')
}

export function horizontalLegendLayout(labels: string[], style: ChartTextStyle, width: number, markerWidth: number, inset = padding) {
  let x = 0, y = 0, rowHeight = 0
  const items = labels.map((label) => {
    const layout = horizontalLabel(label, style, width, markerWidth, inset)
    const itemWidth = layout.size.width + markerWidth + markerGap
    const height = Math.max(itemHeight, layout.size.height)
    if (x && x + itemWidth > innerWidth(width, inset)) {
      x = 0
      y += rowHeight + itemGap
      rowHeight = 0
    }
    const item = { text: layout.lines.join('\n'), x: inset + x, y: inset + y, height, textX: markerWidth + markerGap }
    x += itemWidth + itemGap
    rowHeight = Math.max(rowHeight, height)
    return item
  })
  return { items, height: Math.ceil(y + rowHeight + inset * 2) }
}

export function legendSize(labels: string[], style: ChartTextStyle, content: Rect, position: string, markerWidth: number) {
  return isSideLegend(position) ? sideLegendWidth(labels, style, content) : horizontalLegendLayout(labels, style, content.width, markerWidth).height
}

export function centeredSideLegendTop(rail: Rect, plot: Rect, height: number) {
  return Math.max(rail.y, Math.min(plot.y + (plot.height - height) / 2, rail.y + rail.height - height))
}
