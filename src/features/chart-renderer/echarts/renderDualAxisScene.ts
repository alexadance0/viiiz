import { dualAxisTitlePlan } from '../../chart-types/dual-axis/axisTitles'
import type { ResolvedDualAxisScene } from '../../chart-types/dual-axis/layout'
import { dualAxisSettings } from '../../chart-types/dual-axis/config'
import { renderNativeBarScene, type ResolvedNativeBarScene } from './renderBarScene'
import { renderNativePointScene, type ResolvedPointScene } from './renderLineAreaScene'
import { seriesTooltip } from './chartTooltip'
import { planDualAxisLegend } from '../../chart-types/dual-axis/legend'
import { renderExtendedZeroLine, zeroLineGutters } from './renderZeroLine'

export function renderDualAxisScene(scene: ResolvedDualAxisScene): Record<string, unknown> {
  const config = scene.compatibilityConfig, settings = dualAxisSettings(config)
  const zeroLineIndex = settings.gridSide === 'left' ? 0 : 1
  const zeroLineLayer = scene.plot.layers[zeroLineIndex]
  const zeroLine = renderExtendedZeroLine(zeroLineLayer.compatibilityConfig, zeroLineLayer.plot.valueDomain, zeroLineGutters(...scene.plot.layers.map((layer) => layer.plot.valueAxis)), undefined, 70)
  const options = scene.plot.layers.map((layer, index) => {
    const source = zeroLine && index === zeroLineIndex ? { ...layer, compatibilityConfig: { ...layer.compatibilityConfig, showZeroLine: false } } : layer
    return source.plot.kind === 'bar' ? renderNativeBarScene(source as ResolvedNativeBarScene) : renderNativePointScene(source as ResolvedPointScene)
  })
  const xIndex = scene.plot.layers.findIndex((layer) => layer.plot.kind === 'bar') === 1 ? 1 : 0
  const sources = scene.plot.layers.flatMap<{ id: string; name: string; color: string }>((layer) => layer.plot.series)
  const guide = scene.guides.find((guide) => guide.kind === 'categorical-legend')!
  const plan = planDualAxisLegend(scene, scene.geometry.content.width)
  const rail = scene.geometry.reservations['guide:legend']
  const legends = plan.groups.map((group, index) => {
    const base = options[index].legend as { data: Array<{ name: string }>; [key: string]: unknown }
    const labels = new Map(group.items.map((item) => [item.name, item.label]))
    const right = plan.split && index === 1
    return { ...base, id: `dual-axis-legend:${group.side}`, show: guide.visible && group.items.length > 0, selectedMode: false, padding: 0, orient: 'horizontal', width: group.width, itemGap: 18,
      left: right ? undefined : scene.geometry.content.x, right: right ? scene.geometry.canvas.width - scene.geometry.content.x - scene.geometry.content.width : undefined,
      top: (rail?.y ?? 0) + group.offsetY + group.headingHeight, align: right ? 'right' : 'left',
      data: base.data.filter((item) => labels.has(item.name)), formatter: (name: string) => labels.get(name) ?? name }
  })
  const headings = guide.visible && settings.legendLabels === 'groups' ? plan.groups.flatMap((group, index) => {
    if (!group.items.length) return []
    const right = plan.split && index === 1, style = config.legendText
    return [{ id: `dual-axis-legend-heading:${group.side}`, type: 'text', x: right ? scene.geometry.content.x + scene.geometry.content.width : scene.geometry.content.x, y: (rail?.y ?? 0) + group.offsetY,
      style: { text: index ? 'Правая:' : 'Левая:', fill: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: 600, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100), align: right ? 'right' : 'left', verticalAlign: 'top' } }]
  }) : []
  const titles = dualAxisTitlePlan(scene, scene.geometry.content.width)
  const titleRail = scene.geometry.reservations['axis:value-titles']
  const graphic = options.flatMap((option, index) => (option.graphic as Array<Record<string, unknown>> ?? []).filter((item) => {
    const id = String(item.id ?? '')
    if (id === 'chart-y-axis-title' && settings.axisTitlePosition === 'top' && !titles.items.some((title) => title.index === index)) return false
    if (id.startsWith('category-') || id.startsWith('calendar-')) return index === xIndex
    return index === 0 || id !== 'chart-note' && id !== 'chart-source'
  }).map((item) => {
    if (item.id !== 'chart-y-axis-title') return item
    const layer = scene.plot.layers[index], rail = layer.geometry.axes.value
    const title = layer.plot.valueAxis.title!
    if (settings.axisTitlePosition === 'top') {
      const planned = titles.items.find((item) => item.index === index)!
      return { ...item, id: `chart-y-axis-title:${index}`, rotation: 0, left: undefined, right: undefined, top: undefined,
        x: index ? scene.geometry.content.x + scene.geometry.content.width : scene.geometry.content.x, y: titleRail?.y ?? scene.geometry.plot.y - planned.height - planned.gap,
        style: { ...(item.style as object), text: planned.text, align: index ? 'right' : 'left', verticalAlign: 'top' } }
    }
    const thickness = Math.round(title.style.size * title.style.lineHeight / 100)
    return { ...item, id: `chart-y-axis-title:${index}`, left: undefined, right: undefined, top: undefined, x: index ? rail.x + rail.width - thickness / 2 : rail.x + thickness / 2, y: scene.geometry.plot.y + scene.geometry.plot.height / 2 }
  }))
  const series = options.flatMap((option, index) => (option.series as Array<Record<string, unknown>>).filter((series) => index === xIndex || series.name !== '__x-axis-edge-affixes').map((series) => {
    const line = scene.plot.layers[index].plot.kind === 'line'
    const name = String(series.name ?? '')
    const content = !name.startsWith('__') || series.segmentOf != null || name.startsWith('__native-bar:')
    const z = series.interactionLayer === 'hit' ? line ? 100 : 90 : content ? line ? 60 : 10 : series.z
    return { ...series, z, yAxisIndex: index, xAxisIndex: 0, ...(series.stack ? { stack: `dual-axis:${index}` } : {}), ...(series.id == null ? { id: `dual-axis:${index}:${name}` } : {}) }
  }))
  const category = scene.plot.layers[xIndex].plot.categories
  return { ...options[0], grid: { ...(options[0].grid as object), outerBoundsMode: 'none' }, xAxis: options[xIndex].xAxis,
    yAxis: options.map((option, index) => {
      const axis = option.yAxis as { axisTick: { gridLabelGutter?: number } }
      const ticks = scene.plot.layers[index].plot.valueAxis.ticks
      return {
        ...axis, id: `dual-axis:${index ? 'right' : 'left'}`, position: index ? 'right' : 'left',
        // Extend the shared split lines instead of drawing one half with axis ticks.
        axisTick: axis.axisTick.gridLabelGutter && scene.plot.layers[index].compatibilityConfig.showHorizontalGrid
          ? { ...axis.axisTick, show: ticks.visible, length: ticks.length, lineStyle: { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType } }
          : axis.axisTick,
      }
    }), series: [...series, ...(zeroLine ? [{ ...zeroLine, xAxisIndex: 0, yAxisIndex: zeroLineIndex }] : [])], graphic: [...graphic, ...headings],
    legend: legends,
    tooltip: { trigger: 'axis', formatter: (input: unknown) => seriesTooltip(input, { ...config, numberSuffix: '' }, sources, (index) => String(category[index]?.label ?? '')) },
    nativeSelectionHits: options.flatMap((option, index) => index === xIndex ? option.nativeSelectionHits as unknown[] ?? [] : (option.nativeSelectionHits as Array<{ info?: { selectionTarget?: string } }> ?? []).filter((hit) => hit.info?.selectionTarget !== 'category-label')),
    nativeCategoryLayouts: options[xIndex].nativeCategoryLayouts,
    dualAxisTickAlignment: settings.tickAlignment,
  }
}
