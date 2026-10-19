import { measureTextWidth, wrapMeasuredText } from '../../../core/textMetrics'
import type { NativeDualAxisScene } from '../../../entities/chart/model/ChartScene'
import { dualAxisSettings } from './config'

export function planDualAxisLegend(scene: NativeDualAxisScene, availableWidth: number) {
  const config = scene.compatibilityConfig, settings = dualAxisSettings(config)
  const split = settings.legendLayout === 'split', width = Math.max(40, split ? (availableWidth - 24) / 2 : availableWidth)
  const lineHeight = Math.round(config.legendText.size * config.legendText.lineHeight / 100)
  const headingHeight = settings.legendLabels === 'groups' ? lineHeight + 6 : 0
  const groups = scene.plot.layers.map((layer, index) => {
    const guide = layer.guides.find((guide) => guide.kind === 'categorical-legend')!
    const names = new Map(layer.plot.series.map((series) => [series.id, series.name]))
    const items = guide.items.flatMap((item) => {
      if (!item.visible || item.target.kind !== 'series') return []
      const label = settings.legendLabels === 'series' ? `${item.label} · ${index ? 'правая' : 'левая'}` : item.label
      return [{ name: names.get(item.target.seriesId)!, label: wrapMeasuredText(label, config.legendText.size, Math.max(20, width - 38), config.legendText.fontFamily, config.legendText.weight, true).text }]
    })
    let height = 0, occupied = 0, rowHeight = 0
    items.forEach(({ label }) => {
      const lines = label.split('\n'), itemWidth = Math.max(...lines.map((line) => measureTextWidth(line, config.legendText.size, config.legendText.fontFamily, config.legendText.weight))) + 38
      if (occupied && occupied + itemWidth > width) { height += rowHeight + 18; occupied = 0; rowHeight = 0 }
      occupied += itemWidth + 18
      rowHeight = Math.max(rowHeight, lines.length * lineHeight)
    })
    height += rowHeight
    return { side: index ? 'right' as const : 'left' as const, items, width, height: items.length ? height + headingHeight : 0, headingHeight, offsetY: 0 }
  })
  if (!split) groups[1].offsetY = groups[0].height ? groups[0].height + 12 : 0
  return { groups, split, height: split ? Math.max(...groups.map((group) => group.height)) : groups[0].height + groups[1].height + (groups.every((group) => group.height) ? 12 : 0) }
}
