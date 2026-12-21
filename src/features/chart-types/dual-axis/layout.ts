import { dualAxisTitlePlan } from './axisTitles'
import { dualAxisSettings } from './config'
import { planDualAxisLegend } from './legend'
import type { DualAxisLayerScene, NativeDualAxisScene, ResolvedScene, ResolvedSceneGeometry } from '../../../entities/chart/model/ChartScene'
import { measuredAxis, resolveNativeCartesianScene } from '../bar/layout'
import { resolveFrame } from '../../chart-layout/frameLayout'
import type { LayoutReservation } from '../../chart-layout/reservations'
import { fitCalendarAxis } from '../../../core/chartDateAxis'
import { prepareDirectLabelLayout } from '../../chart-layout/directLabelLayout'

export type ResolvedDualAxisLayer = DualAxisLayerScene & { geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedScene['resolvedReservations'] }
export type ResolvedDualAxisScene = NativeDualAxisScene & { geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedScene['resolvedReservations']; plot: NativeDualAxisScene['plot'] & { layers: [ResolvedDualAxisLayer, ResolvedDualAxisLayer] } }

export function resolveDualAxisScene(scene: NativeDualAxisScene): ResolvedDualAxisScene {
  const topTitles = dualAxisSettings(scene.compatibilityConfig).axisTitlePosition === 'top'
  const legend = scene.guides.find((guide) => guide.kind === 'categorical-legend')!
  const measured = scene.plot.layers.map((layer) => resolveNativeCartesianScene(prepareDirectLabelLayout({ ...layer, plot: { ...layer.plot, valueAxis: { ...layer.plot.valueAxis, title: topTitles && layer.plot.valueAxis.title ? { ...layer.plot.valueAxis.title, visible: false } : layer.plot.valueAxis.title } }, guides: layer.guides.map((guide) => guide.kind === 'categorical-legend' ? legend : guide).filter((guide) => guide.visible) })))
  const reservations = new Map<string, LayoutReservation>()
  measured.forEach((layer, index) => layer.resolvedReservations.forEach(({ reservation }) => {
    const id = reservation.id === 'axis:value' || reservation.id === 'guide:direct-series' ? `${reservation.id}:${index}` : reservation.id
    const previous = reservations.get(id)
    if (!previous || previous.size < reservation.size) reservations.set(id, { ...reservation, id })
  }))
  if (legend.visible) {
    const plan = planDualAxisLegend(scene, measured[0].geometry.content.width)
    reservations.set('guide:legend', { id: 'guide:legend', side: scene.compatibilityConfig.legendPosition === 'bottom' ? 'bottom' : 'top', size: plan.height, gap: scene.document.composition.legendPlot, priority: 20, mode: 'outside' })
  }
  if (topTitles) {
    const titles = dualAxisTitlePlan(scene, measured[0].geometry.content.width)
    if (titles.height) reservations.set('axis:value-titles', { id: 'axis:value-titles', side: 'top', size: titles.height, gap: titles.gap, mode: 'outside', priority: 45 })
  }
  let frame = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition, reservations: [...reservations.values()] })
  for (let pass = 0; pass < 2; pass++) {
    const axes = measured.map((layer) => measuredAxis(layer, layer.plot.categoryAxis, frame.plot))
    const size = Math.max(...axes.map((axis) => (axis.labels.visible ? axis.labels.size : 0) + (axis.labels.visible ? axis.labels.gap : 0) + (axis.ticks.visible ? Math.max(0, axis.ticks.length - (axis.labels.visible ? axis.labels.gap : 0)) : 0) + (axis.title?.visible && axis.title.text ? axis.title.size + axis.title.gap : 0)))
    const existing = reservations.get('axis:category')
    if (existing) reservations.set('axis:category', { ...existing, size })
    axes.forEach((axis, index) => { measured[index].plot.categoryAxis = axis })
    frame = resolveFrame({ canvas: scene.document.canvas, spacing: scene.document.composition, reservations: [...reservations.values()] })
  }
  const rails = Object.fromEntries(frame.resolvedReservations.map(({ reservation, bounds }) => [reservation.id, bounds]))
  const hasBars = scene.plot.layers.some((layer) => layer.plot.kind === 'bar')
  const pointLayersOnly = !hasBars
  const layers = measured.map((layer, index): ResolvedDualAxisLayer => {
    const original = prepareDirectLabelLayout(scene.plot.layers[index])
    const categoryAxis = { ...layer.plot.categoryAxis }
    categoryAxis.pointInset = pointLayersOnly || categoryAxis.timeScale ? Math.max(...measured.map((layer) => layer.plot.categoryAxis.pointInset ?? 0), Math.min(.04, 20 / Math.max(1, frame.plot.width)), scene.compatibilityConfig.sharedXPointInset ?? 0) : undefined
    for (const key of ['pointInsetStart', 'pointInsetEnd'] as const) categoryAxis[key] = pointLayersOnly || categoryAxis.timeScale ? Math.max(...measured.map((item) => item.plot.categoryAxis[key] ?? item.plot.categoryAxis.pointInset ?? 0), Math.min(.04, 20 / Math.max(1, frame.plot.width)), scene.compatibilityConfig.sharedXPointInset ?? 0) : undefined
    if (categoryAxis.timeScale) categoryAxis.timeScale = fitCalendarAxis(categoryAxis.timeScale, original.compatibilityConfig, frame.plot.width, 'horizontal')
    const category = rails['axis:category'] ?? { x: frame.plot.x, y: frame.plot.y + frame.plot.height, width: frame.plot.width, height: 0 }
    const value = rails[`axis:value:${index}`] ?? { x: frame.plot.x + (index ? frame.plot.width : 0), y: frame.plot.y, width: 0, height: frame.plot.height }
    const geometry = { canvas: frame.canvas, content: frame.content, plot: frame.plot, reservations: { ...rails, 'guide:direct-series': rails[`guide:direct-series:${index}`] }, axes: { category, value }, elements: layer.geometry.elements, guides: {} }
    const plot = { ...layer.plot, valueAxis: { ...layer.plot.valueAxis, title: topTitles ? original.plot.valueAxis.title : layer.plot.valueAxis.title }, categoryAxis, dateAxis: categoryAxis.timeScale, categoryPlacement: hasBars ? 'band' as const : layer.plot.categoryPlacement }
    return { ...original, plot, geometry, resolvedReservations: frame.resolvedReservations } as ResolvedDualAxisLayer
  }) as [ResolvedDualAxisLayer, ResolvedDualAxisLayer]
  const xLayer = layers.find((layer) => layer.plot.kind === 'bar') ?? layers[0]
  return { ...scene, plot: { ...scene.plot, categoryAxis: xLayer.plot.categoryAxis, layers }, geometry: { ...xLayer.geometry, axes: { category: xLayer.geometry.axes.category, value: layers[0].geometry.axes.value, rightValue: layers[1].geometry.axes.value } }, resolvedReservations: frame.resolvedReservations }
}
