import type { ChartConfig } from '../../../core/types'
import type { GuideSpec } from '../../chart-layout/guides/types'
import type { Rect } from '../../chart-layout/geometry'
import { centeredSideLegendTop, horizontalLegendLayout } from '../../chart-layout/legendLayout'
import { wrapMeasuredText } from '../../../core/textMetrics'

export const missingDecal = (pattern?: 'diagonal') => pattern ? { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 5], rotation: -Math.PI / 4, color: 'rgba(32,32,39,.45)' } : undefined
export function renderColorLegend(guides: GuideSpec[], reservations: Record<string, Rect>, config: ChartConfig, plot?: Rect) {
  const guide = guides.find((item) => item.kind === 'categorical-legend' && item.items.some((item) => item.target.kind === 'group' && !item.target.seriesIds.length))
  if (!guide?.visible || guide.kind !== 'categorical-legend') return []
  const rail = reservations[`guide:${guide.id}`]
  if (!rail) return []
  const style = config.legendText, horizontal = guide.position === 'top' || guide.position === 'bottom', lineHeight = Math.round(style.size * style.lineHeight / 100)
  const items = guide.items.filter((item) => item.visible).map((item) => ({
    item, label: horizontal ? item.label : wrapMeasuredText(item.label, style.size, Math.max(20, rail.width - 38), style.fontFamily, style.weight, false).text,
  }))
  const height = items.reduce((total, { label }) => total + label.split('\n').length * lineHeight, 0) + Math.max(0, items.length - 1) * 7
  const positions = horizontal ? horizontalLegendLayout(items.map(({ label }) => label), style, rail.width, 10).items : []
  let y = !horizontal && plot ? centeredSideLegendTop(rail, plot, height) : rail.y
  return items.map(({ item, label }, index) => {
    const position = positions[index]
    const cx = rail.x + (position?.x ?? 0), cy = position ? rail.y + position.y : y
    const markerY = cy + Math.max(0, (lineHeight - 12) / 2)
    y += label.split('\n').length * lineHeight + 7
    return { id: `color-legend:${item.id}`, type: 'group', silent: true, z: 90, children: [
      { type: 'group', clipPath: { type: 'rect', shape: { x: cx, y: markerY, width: 12, height: 12 } }, children: [
        { type: 'rect', shape: { x: cx, y: markerY, width: 12, height: 12 }, style: { fill: item.color } },
        ...(item.pattern ? [-12, -6, 0, 6, 12].map((offset) => ({ type: 'line', shape: { x1: cx + offset, y1: markerY + 12, x2: cx + offset + 12, y2: markerY }, style: { stroke: config.axisLineColor, lineWidth: 1, opacity: .5 } })) : []),
      ] },
      { type: 'text', style: { x: cx + (position?.textX ?? 20), y: cy, text: position?.text ?? label, fill: config.legendLabelColorByCategory ? item.color : style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight, verticalAlign: 'top' } },
    ] }
  })
}
