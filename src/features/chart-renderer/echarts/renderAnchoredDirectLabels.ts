import type { GuideSpec } from '../../chart-layout/guides/types'
import { aboveDirectLabelPlan, directLeaderShape, directLeaderStyle, packDirectLabels } from '../../chart-layout/directLabelLayout'
import type { ResolvedNativeChartScene } from '../../../entities/chart/model/ChartScene'
import { nativeGraphicTextStyle } from './renderBarScene'

type Anchor = { x: number; y: number; name: string }

export function renderAnchoredDirectLabels(scene: ResolvedNativeChartScene, anchorFor: (id: string) => Anchor | undefined) {
  const guide = scene.guides.find((value): value is Extract<GuideSpec, { kind: 'direct-series' }> => value.kind === 'direct-series')
  const rail = scene.geometry.reservations['guide:direct-series']
  if (!guide?.visible || !rail) return []
  const config = scene.compatibilityConfig
  const above = guide.placement === 'above', left = guide.side === 'left'
  const leaderAxis = above ? 1 : 0
  const { content, plot } = scene.geometry
  const items = guide.items.filter((item) => item.visible)
  const plan = aboveDirectLabelPlan(items, content.width)
  const candidates = items.flatMap((item) => {
    const anchor = anchorFor(item.seriesId)
    return anchor ? [{ item, anchor, ...plan.size(item) }] : []
  }).sort((a, b) => above ? a.anchor.x - b.anchor.x : a.anchor.y - b.anchor.y)
  const rowSize = above ? plan.perRow : Math.max(1, candidates.length)
  let availableHeight = plot.height + 5
  const visible = above
    ? candidates.filter((entry) => entry.width <= content.width).slice(0, Math.floor((rail.height + .01) / plan.rowHeight) * rowSize)
    : candidates.filter((entry) => {
      if (entry.height + 5 > availableHeight || entry.width > rail.width) return false
      availableHeight -= entry.height + 5
      return true
    })

  return visible.flatMap((_, index) => {
    if (index % rowSize) return []
    const row = visible.slice(index, index + rowSize)
    const centers = packDirectLabels(row.map((entry) => ({ center: above ? entry.anchor.x : entry.anchor.y, size: above ? entry.width : entry.height })),
      above ? content.x : plot.y, above ? content.x + content.width : plot.y + plot.height)
    return row.flatMap(({ item, anchor, height }, rowIndex) => {
      const x = above ? centers[rowIndex] : left ? rail.x + rail.width : rail.x
      const y = above ? rail.y + (Math.floor(index / rowSize) + 1) * plan.rowHeight - 5 : centers[rowIndex]
      const info = { elementKey: `guide:direct:${item.seriesId}`, seriesId: item.seriesId, sourceSeriesName: anchor.name, directLabelAnchor: [anchor.x, anchor.y], selectionTarget: 'guide' }
      const style = nativeGraphicTextStyle(item.style)
      const start = [anchor.x, anchor.y]
      const leaderY = y - height / 2 + style.lineHeight / 2
      const end = above ? [x, y + 3] : [x + (left ? 3 : -3), leaderY]
      return [
        ...(item.leaderLine || config.seriesStyles[anchor.name]?.showLegendLine !== false && Math.abs((above ? x : y) - (above ? anchor.x : anchor.y)) > 1 ? [{
          id: `direct-guide-line:${item.seriesId}`, name: `direct-guide-line:${item.seriesId}`, type: 'polyline', silent: true, z: 49,
          info,
          shape: directLeaderShape(start, end, leaderAxis),
          style: directLeaderStyle(config, item.color),
        }] : []),
        { id: `direct-guide-text:${item.seriesId}`, type: 'text', z: 50, cursor: 'pointer', info,
          style: { ...style, text: `${item.label}${item.note ? `\n${item.note}` : ''}`, x, y: above ? y : y - height / 2, align: above ? 'center' : left ? 'right' : 'left', verticalAlign: above ? 'bottom' : 'top' } },
      ]
    })
  })
}
