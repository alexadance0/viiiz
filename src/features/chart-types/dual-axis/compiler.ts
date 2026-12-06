import { dateValue, orderedBounds, prepareVisibleChartData } from '../../../core/chartScale'
import { sourceFieldLabel } from '../../../core/dataSources'
import { getSeriesColor } from '../../../core/seriesColor'
import type { ChartConfig, DataTable, DualAxisSide } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import type { DualAxisLayerScene, NativeDualAxisScene } from '../../../entities/chart/model/ChartScene'
import { compileNativeBarScene } from '../bar/compiler'
import { compilePreparedPointScene, type NativePointKind } from '../line/compiler'
import { dualAxisLayerConfig, dualAxisSettings, dualAxisSide } from './config'

export function validateDualAxisMapping(table: DataTable, config: ChartConfig) {
  const errors: Array<{ field: string; message: string }> = []
  const prepared = prepareVisibleChartData(table, { ...config, valueMode: 'absolute' })
  const names = prepared.series.map((series) => series.name), settings = dualAxisSettings(config)
  if (settings.left.type !== 'line' && settings.right.type !== 'line') errors.push({ field: 'dualAxis', message: 'Хотя бы одна сторона должна показывать линии.' })
  for (const side of ['left', 'right'] as const) {
    if (!prepared.series.some((series) => dualAxisSide(config, series.name, names) === side && series.data.some((value) => value != null && Number.isFinite(value)))) errors.push({ field: 'dualAxis', message: `Добавьте ряд на ${side === 'left' ? 'левую' : 'правую'} шкалу.` })
    const axis = dualAxisLayerConfig(config, side)
    if (axis.yAxisScaleType === 'log') {
      if (prepared.series.some((series) => dualAxisSide(config, series.name, names) === side && series.data.some((value) => value != null && value <= 0))) errors.push({ field: 'dualAxis', message: 'Логарифмическая шкала требует положительных значений.' })
      if (settings.tickAlignment === 'aligned') errors.push({ field: 'dualAxis', message: 'Для логарифмической шкалы используйте независимые деления.' })
    }
    if (axis.yAxisMin != null && axis.yAxisMax != null && axis.yAxisMin >= axis.yAxisMax) errors.push({ field: 'dualAxis', message: 'Минимум шкалы должен быть меньше максимума.' })
    if (axis.yAxisStep != null && (!Number.isFinite(axis.yAxisStep) || axis.yAxisStep <= 0)) errors.push({ field: 'dualAxis', message: 'Шаг шкалы должен быть положительным.' })
  }
  return { ok: errors.length === 0, errors }
}

export function compileDualAxisScene(table: DataTable, config: ChartConfig): NativeDualAxisScene {
  config = { ...config, showLegend: config.showLegend || Boolean(config.showDirectLabels), showDirectLabels: false, legendPosition: config.legendPosition === 'bottom' ? 'bottom' : 'top' }
  const settings = dualAxisSettings(config)
  const prepared = prepareVisibleChartData(table, { ...config, valueMode: 'absolute' })
  const names = prepared.series.map((series) => series.name)
  const seriesStyles = { ...config.seriesStyles }
  names.forEach((name, index) => { seriesStyles[name] = { ...seriesStyles[name], color: getSeriesColor(config, name, index) } })
  const layers = (['left', 'right'] as DualAxisSide[]).map((side): DualAxisLayerScene => {
    const group = settings[side]
    const normalized = group.type !== 'line' && group.stacking === 'normalized'
    const effective = dualAxisLayerConfig({ ...config, seriesStyles }, side)
    effective.yAxisTitle = sourceFieldLabel(table, effective.yAxisTitle)
    const data = { categories: prepared.categories, series: prepared.series.filter((series) => dualAxisSide(config, series.name, names) === side).map((series) => ({ ...series, data: [...series.data] })) }
    if (group.type === 'bar' && data.categories.some((value) => value instanceof Date)) {
      const [min, max] = orderedBounds(dateValue(config.xAxisMin), dateValue(config.xAxisMax))
      data.series.forEach((series) => { series.data = series.data.map((value, index) => { const category = data.categories[index]; return category instanceof Date && (min != null && +category < min || max != null && +category > max) ? null : value }) })
    }
    if (normalized) {
      data.categories.forEach((_, index) => {
        const positive = data.series.reduce((sum, series) => sum + Math.max(0, series.data[index] ?? 0), 0)
        const negative = data.series.reduce((sum, series) => sum + Math.abs(Math.min(0, series.data[index] ?? 0)), 0)
        data.series.forEach((series) => { const value = series.data[index]; series.data[index] = value == null ? null : value >= 0 ? positive ? value / positive * 100 : 0 : negative ? value / negative * 100 : 0 })
      })
    }
    const layer = (group.type === 'bar' ? compileNativeBarScene(table, effective, data) : compilePreparedPointScene(table, effective, effective.kind as NativePointKind, data)) as DualAxisLayerScene
    layer.guides = layer.guides.map((guide) => guide.kind === 'direct-series' ? { ...guide, side, placement: 'outside-axis' } : guide)
    if (group.type !== 'line') {
      layer.plot.valueDomain.min = Math.min(0, layer.plot.valueDomain.min)
      layer.plot.valueDomain.max = Math.max(0, layer.plot.valueDomain.max)
    }
    if (layer.plot.valueDomain.max <= layer.plot.valueDomain.min) {
      layer.plot.valueDomain.max = normalized ? 100 : layer.plot.valueDomain.min + layer.plot.valueDomain.step
    }
    if (settings.matchColors && new Set(layer.plot.series.map((series) => series.color)).size === 1) {
      const color = layer.plot.series[0].color
      layer.plot.valueAxis.labels.style = { ...layer.plot.valueAxis.labels.style, color }
      layer.compatibilityConfig = { ...layer.compatibilityConfig, yAxisLabelText: layer.plot.valueAxis.labels.style }
      if (layer.plot.valueAxis.title) layer.plot.valueAxis.title.style = { ...layer.plot.valueAxis.title.style, color }
    }
    return layer
  }) as [DualAxisLayerScene, DualAxisLayerScene]
  if (settings.tickAlignment === 'aligned' && layers.every((layer) => layer.compatibilityConfig.yAxisScaleType !== 'log')) {
    const count = Math.min(12, Math.max(2, ...layers.map((layer) => Math.ceil((layer.plot.valueDomain.max - layer.plot.valueDomain.min) / layer.plot.valueDomain.step))))
    layers.forEach((layer) => { const domain = layer.plot.valueDomain; domain.step = (domain.max - domain.min) / count })
  }
  const legend = layers[0].guides.find((guide) => guide.kind === 'categorical-legend')!
  const items = layers.flatMap((layer, index) => layer.guides.flatMap((guide) => guide.kind === 'categorical-legend' ? guide.items.map((item) => ({ ...item, label: settings.legendLabels === 'series' ? `${item.label} · ${index ? 'правая' : 'левая'}` : item.label })) : []))
  const direct = layers.flatMap((layer) => layer.guides.flatMap((guide) => guide.kind === 'direct-series' ? guide.items : []))
  const xLayer = layers.find((layer) => layer.plot.kind === 'bar') ?? layers[0]
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, elements: [...new Map(layers.flatMap((layer) => layer.elements).map((element) => [element.id, element])).values()], frameElements: layers[0].frameElements,
    guides: [{ ...legend, items, visible: config.showLegend && items.some((item) => item.visible) }, { id: 'direct-series', kind: 'direct-series', visible: Boolean(config.showDirectLabels), coordinateSpace: 'plot', side: 'right', items: direct }],
    plot: { kind: 'dual-axis', categories: xLayer.plot.categories, categoryAxis: xLayer.plot.categoryAxis, layers } }
}
