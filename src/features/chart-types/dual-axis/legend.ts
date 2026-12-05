import type { NativeDualAxisScene } from '../../../entities/chart/model/ChartScene'
import { horizontalLegendLayout, legendMarkerWidth } from '../../chart-layout/legendLayout'
import { dualAxisSettings } from './config'

export function planDualAxisLegend(scene: NativeDualAxisScene, availableWidth: number) {
  const config = scene.compatibilityConfig, settings = dualAxisSettings(config)
  const split = settings.legendLayout === 'split', width = Math.max(40, split ? (availableWidth - 24) / 2 : availableWidth)
  const lineHeight = Math.round(config.legendText.size * config.legendText.lineHeight / 100)
  const headingHeight = settings.legendLabels === 'groups' ? lineHeight + 6 : 0
  const groups = scene.plot.layers.map((layer, index) => {
    const guide = layer.guides.find((guide) => guide.kind === 'categorical-legend')!
    const names = new Map(layer.plot.series.map((series) => [series.id, series.name]))
    const entries = guide.items.flatMap((item) => {
      if (!item.visible || item.target.kind !== 'series') return []
      const label = settings.legendLabels === 'series' ? `${item.label} · ${index ? 'правая' : 'левая'}` : item.label
      return [{ name: names.get(item.target.seriesId)!, label, marker: item.marker }]
    })
    const markerWidth = layer.plot.kind === 'bar' ? 10 : legendMarkerWidth(config.legendMarker, entries.some((item) => item.marker?.kind !== 'point'))
    const layout = horizontalLegendLayout(entries.map(({ label }) => label), config.legendText, width, markerWidth, 0)
    const items = entries.map(({ name }, itemIndex) => ({ name, label: layout.items[itemIndex].text }))
    return { side: index ? 'right' as const : 'left' as const, items, width, height: items.length ? layout.height + headingHeight : 0, headingHeight, offsetY: 0 }
  })
  if (!split) groups[1].offsetY = groups[0].height ? groups[0].height + 12 : 0
  return { groups, split, height: split ? Math.max(...groups.map((group) => group.height)) : groups[0].height + groups[1].height + (groups.every((group) => group.height) ? 12 : 0) }
}
