import type { ChartConfig, DataTable } from '../../../core/types'
import { formatChartNumber } from '../../../core/numberFormat'
import { formatTimeValue, inferTimeProfile } from '../../../core/timeFrequency'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { compileNativeBarScene } from '../bar/compiler'
import type { NativeBarChartScene } from '../../../entities/chart/model/ChartScene'
import { chartDataValueKey, prepareChartData } from '../../../core/chartData'
import { isAbsoluteMarimekko } from '../../../core/chartKinds'
import { niceNumericScale, orderedBounds } from '../../../core/chartScale'
import { insideBarLabelPosition } from '../../../core/chartLabels'

function groupWidths(table: DataTable, config: ChartConfig, field: string) {
  const data = prepareChartData(table, { ...config, yField: field, yFields: [field], seriesField: '', valueMode: 'absolute' })
  return new Map(data.categories.map((category, index) => [chartDataValueKey(category), data.series[0]?.data[index] ?? 0]))
}

export function validateMarimekkoMapping(table: DataTable, config: ChartConfig) {
  const fields = config.seriesField ? [config.yFields[0] ?? config.yField] : config.yFields.length ? config.yFields : [config.yField]
  const values = table.rows.flatMap((row) => fields.map((field) => row[field])).filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  const errors: Array<{ field: string; message: string }> = []
  if (values.some((value) => value < 0)) errors.push({ field: 'yField', message: 'Для Marimekko нужны неотрицательные значения. Уберите отрицательные значения или выберите другой график.' })
  if (!values.some((value) => value > 0)) errors.push({ field: 'yField', message: 'Для Marimekko нужен хотя бы один положительный размер группы.' })
  const widthField = config.marimekkoWidthField
  if (!widthField ? config.kind === 'marimekko-absolute' : widthField === config.xField || !table.columns.includes(widthField)) {
    errors.push({ field: 'marimekkoWidthField', message: 'Выберите числовой показатель ширины группы.' })
  } else if (widthField) {
    const widths = [...groupWidths(table, config, widthField).values()]
    if (widths.some((width) => width < 0) || !widths.some((width) => Number.isFinite(width) && width > 0)) {
      errors.push({ field: 'marimekkoWidthField', message: 'Ширина групп должна быть неотрицательной, и хотя бы одна группа должна иметь положительную ширину.' })
    }
  }
  return { ok: errors.length === 0, errors }
}

export function compileMarimekkoScene(table: DataTable, config: ChartConfig): NativeBarChartScene {
  const normalized = !isAbsoluteMarimekko(config)
  const horizontal = config.barOrientation === 'horizontal'
  config = { ...config, valueMode: 'absolute', barOrientation: horizontal ? 'horizontal' : 'vertical', yAxisScaleType: 'linear' }
  // Reuse aggregation, ordering, mark identities, colors and the Cartesian frame.
  const scene = compileNativeBarScene(table, { ...config, kind: horizontal ? 'horizontal-stacked-bar' : 'stacked-bar', showStackTotals: false })
  const totals = scene.plot.categories.map((_, index) => scene.plot.series.reduce((sum, series) => sum + Math.max(0, series.marks[index]?.value ?? 0), 0))
  const widthsByGroup = config.marimekkoWidthField ? groupWidths(table, config, config.marimekkoWidthField) : undefined
  const widths = widthsByGroup ? scene.plot.categories.map(({ value }) => widthsByGroup.get(chartDataValueKey(value)) ?? 0) : config.kind === 'marimekko-absolute' ? [] : totals
  const indices = widths.flatMap((width, index) => width > 0 && Number.isFinite(width) ? [index] : [])
  const totalWidth = indices.reduce((sum, index) => sum + widths[index], 0)
  const values = scene.plot.categories.map((category) => category.value)
  const timeProfile = table.timeProfiles?.[config.xField] ?? inferTimeProfile(values, values) ?? undefined
  let start = 0
  const categories = indices.map((index) => {
    const end = start + widths[index] / totalWidth * 100
    const original = scene.plot.categories[index]
    const category = { ...original, label: original.value instanceof Date ? config.categoryLabelOverrides?.x?.[original.coordinate] ?? formatTimeValue(original.value, timeProfile, config.dateLabelFormat, index) : original.label, span: { start, end, total: totals[index] } }
    start = end
    return category
  })
  const series = scene.plot.series.map((series) => ({ ...series, marks: indices.map((index, categoryIndex) => {
    const mark = series.marks[index], raw = mark.value
    const label = { ...mark.label, position: insideBarLabelPosition(mark.label.position) }
    if (!normalized) return { ...mark, categoryIndex, label }
    const value = raw == null ? null : totals[index] > 0 ? Math.max(0, raw) / totals[index] * 100 : 0
    const percent = formatChartNumber(value, { ...config, kind: 'bar', valueMode: 'percent', numberPrefix: '', numberSuffix: '', numberOperation: 'none', valueLabelAffixesLinked: true })
    return { ...mark, categoryIndex, value, displayValue: `${formatChartNumber(raw, { ...config, kind: 'bar', valueMode: 'absolute' })} · ${percent}`, label: { ...label, text: config.elementStyles[mark.legacyKey]?.label || percent } }
  }) }))
  const retained = new Set([...series.flatMap((series) => series.marks.map((mark) => mark.id)), ...categories.map((category) => `category-label:${category.id}`)])
  const stackTotals = !normalized && config.showStackTotals ? indices.map((index, categoryIndex) => ({ categoryIndex, value: totals[index], displayValue: formatChartNumber(totals[index], config) })) : []
  const visibleScale = niceNumericScale(indices.map((index) => totals[index]), true)
  const [min, max] = orderedBounds(config.yAxisMin, config.yAxisMax)
  const valueDomain = normalized
    ? { min: 0, max: 100, step: config.yAxisStep != null && config.yAxisStep > 0 ? Math.min(100, config.yAxisStep) : 20 }
    : { min: min ?? visibleScale.min, max: max ?? visibleScale.max, step: config.yAxisStep ?? visibleScale.step }
  return {
    ...scene, guides: scene.guides.map((guide) => guide.kind === 'direct-series' && horizontal ? { ...guide, placement: 'above' } : guide), document: chartDocumentFromLegacy(table, config), compatibilityConfig: config,
    elements: scene.elements.filter((element) => element.role !== 'mark' && element.role !== 'category-label' || retained.has(element.id)),
    plot: { ...scene.plot, totals: stackTotals, dateAxis: undefined, categoryAxis: { ...scene.plot.categoryAxis, timeScale: undefined, calendarTicks: undefined }, categories, series, stacking: normalized ? 'normalized' : 'stacked', valueDomain, barWidth: 100, seriesGap: 0 },
  }
}
