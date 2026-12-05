import { calendarAxis, metricFrequency, sourceFieldLabel, sourceGroups } from './dataSources'
import { chartDataValueKey, chartSourceTable, chartTableForConfig, type PreparedChartData } from './chartData'
import { prepareVisibleChartData } from './chartScale'
import type { ChartConfig, DataTable, DataValue } from './types'

export const supportsPanelReference = (config: ChartConfig) => ['line', 'spline', 'step-line', 'indexed-line', 'seasonal-line', 'area', 'stacked-area', 'normalized-stacked-area', 'bar', 'horizontal-bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'range-line', 'step-range-line', 'confidence-line'].includes(config.kind)

export function referenceAxesCompatible(table: DataTable, source: ChartConfig, target: ChartConfig) {
  if (!source.xField || !target.xField) return false
  if (source.kind === 'seasonal-line' || target.kind === 'seasonal-line') return source.kind === target.kind
  const type = (config: ChartConfig) => {
    for (const group of sourceGroups(table)) for (const [field, alias] of Object.entries(group.fields)) if (alias === config.xField) return group.types[field]
  }
  const sourceType = type(source)
  return sourceType != null && sourceType === type(target)
}
function referenceKey(table: DataTable, source: ChartConfig, target: ChartConfig) {
  const calendar = calendarAxis(table, source) && calendarAxis(table, target)
  return (value: DataValue) => {
    if (!calendar || !(value instanceof Date)) return chartDataValueKey(value)
    const local = value.getHours() + value.getMinutes() + value.getSeconds() + value.getMilliseconds() === 0
    return local ? `day:${value.getFullYear()}:${value.getMonth()}:${value.getDate()}` : `day:${value.getUTCFullYear()}:${value.getUTCMonth()}:${value.getUTCDate()}`
  }
}
/** A reference retains its own observations, including dates absent from the destination source. */
export function withReferenceCategories(table: DataTable, config: ChartConfig, prepared: PreparedChartData): PreparedChartData {
  if (!config.panelReferenceLines?.length || !supportsPanelReference(config)) return prepared
  const root = chartSourceTable(table), categories = [...prepared.categories]
  for (const reference of config.panelReferenceLines) {
    if (!referenceAxesCompatible(root, reference.source, config)) continue
    const source = { ...reference.source, panelReferenceLines: undefined }
    const key = referenceKey(root, source, config), existing = new Set(categories.map(key))
    const data = prepareVisibleChartData(root, source)
    if (!data.series.find((series) => series.name === reference.name)?.data.some((value) => value != null)) continue
    data.categories.forEach((category) => { if (!existing.has(key(category))) { categories.push(category); existing.add(key(category)) } })
  }
  if (categories.length === prepared.categories.length) return prepared
  categories.sort((a, b) => a instanceof Date && b instanceof Date ? +a - +b : typeof a === 'number' && typeof b === 'number' ? a - b : 0)
  const positions = new Map(prepared.categories.map((category, index) => [chartDataValueKey(category), index]))
  return { categories, series: prepared.series.map((series) => ({ ...series,
    data: categories.map((category) => { const index = positions.get(chartDataValueKey(category)); return index == null ? null : series.data[index] }),
    absent: categories.map((category) => { const index = positions.get(chartDataValueKey(category)); return index == null || series.absent?.[index] === true }),
  })) }
}

export function prepareReferenceLines(table: DataTable, config: ChartConfig, categories: DataValue[]) {
  if (!supportsPanelReference(config)) return []
  return (config.panelReferenceLines ?? []).flatMap((reference) => {
    if (!referenceAxesCompatible(chartSourceTable(table), reference.source, config)) return []
    const source = { ...reference.source, panelReferenceLines: undefined }
    const prepared = prepareVisibleChartData(chartTableForConfig(chartSourceTable(table), source), source)
    const series = prepared.series.find((item) => item.name === reference.name)
    if (!series) return []
    const key = referenceKey(chartSourceTable(table), source, config)
    const values = new Map(prepared.categories.map((category, index) => [key(category), series.data[index]]))
    const positions = new Map(prepared.categories.map((category, index) => [key(category), index]))
    const absent = categories.map((category) => { const index = positions.get(key(category)); return index == null || series.absent?.[index] === true })
    const data = categories.map((category) => values.get(key(category)) ?? null)
    if (!data.some((value) => value != null)) return []
    const interpolation = source.kind === 'spline' ? 'spline' as const : source.kind === 'step-line' || source.kind === 'step-range-line' ? source.stepPosition === 'start' ? 'step-start' as const : 'step-end' as const : 'linear' as const
    const name = `reference:${reference.id}`
    const style = { ...reference.style, ...config.seriesStyles[name] }
    return [{ id: reference.id, name, interpolation, frequency: metricFrequency(chartSourceTable(table), source, reference.name), style: { ...style, missingMode: style.missingMode ?? source.missingMode, connectIrregularPoints: style.connectIrregularPoints ?? source.connectIrregularPoints, lineType: style.lineType ?? 'solid' as const, valueLabelMode: 'none' as const, legendLabel: style.legendLabel?.trim() || sourceFieldLabel(chartSourceTable(table), reference.name) }, data, absent }]
  })
}
