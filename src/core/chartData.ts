import type { ChartConfig, DataTable, DataValue } from './types'
import { chartUsesAggregation } from './chartKinds'

export interface PreparedSeries { name: string; data: Array<number | null> }
export interface PreparedChartData { categories: DataValue[]; series: PreparedSeries[] }

export const chartDataValueKey = (value: DataValue) => value instanceof Date ? `date:${value.toISOString()}` : `${typeof value}:${String(value)}`
const facetCache = new WeakMap<DataTable, Map<string, DataTable>>()
const facetViews = new WeakMap<DataTable, { key: string; source: DataTable }>()

export function chartTableForConfig(table: DataTable, config: Pick<ChartConfig, 'facetFilters'>): DataTable {
  const filters = config.facetFilters
  if (!filters?.length) return table
  const key = JSON.stringify(filters)
  if (facetViews.get(table)?.key === key) return table
  const views = facetCache.get(table) ?? new Map<string, DataTable>()
  const saved = views.get(key)
  if (saved) return saved
  const rows = filters.some(({ field }) => !table.columns.includes(field)) ? []
    : table.rows.filter((row) => filters.every(({ field, key }) => chartDataValueKey(row[field] ?? null) === key))
  const view = { ...table, rows }
  facetViews.set(view, { key, source: table })
  if (views.size >= 64) views.delete(views.keys().next().value!)
  views.set(key, view)
  facetCache.set(table, views)
  return view
}

export function repeatedChartCategories(table: DataTable, config: ChartConfig) {
  if (!chartUsesAggregation(config.kind)) return []
  const fields = config.seriesField ? [config.yFields[0] ?? config.yField] : [...new Set(config.yFields.length ? config.yFields : [config.yField])]
  const counts = new Map<string, number>(), repeated = new Map<string, DataValue>()
  table.rows.forEach((row) => {
    const category = row[config.xField], categoryKey = chartDataValueKey(category)
    const series = config.seriesField ? String(row[config.seriesField] ?? 'Без категории') : ''
    fields.forEach((field) => {
      if (typeof row[field] !== 'number' || !Number.isFinite(row[field])) return
      const key = `${categoryKey}\u001f${series}\u001f${field}`
      const count = (counts.get(key) ?? 0) + 1
      counts.set(key, count)
      if (count > 1) repeated.set(categoryKey, category)
    })
  })
  return [...repeated.values()]
}
export const aggregate = (values: number[], operation: ChartConfig['aggregation']): number | null => {
  if (!values.length) return null
  if (operation === 'count') return values.length
  if (operation === 'sum') return values.reduce((sum, value) => sum + value, 0)
  if (operation === 'average') return values.reduce((sum, value) => sum + value, 0) / values.length
  if (operation === 'min') return values.reduce((result, value) => value < result ? value : result, Number.POSITIVE_INFINITY)
  if (operation === 'max') return values.reduce((result, value) => value > result ? value : result, Number.NEGATIVE_INFINITY)
  return values[0]
}

export function prepareSeasonalChartData(table: DataTable, config: ChartConfig): PreparedChartData {
  const valueField = config.yFields[0] ?? config.yField
  const datedRows = table.rows.flatMap((row) => row[config.xField] instanceof Date ? [{ row, date: row[config.xField] as Date }] : [])
  const years = [...new Set(datedRows.map(({ date }) => date.getFullYear()))].sort((left, right) => left - right)
  const values = new Map(years.map((year) => [year, Array.from({ length: 12 }, () => [] as number[])]))
  datedRows.forEach(({ row, date }) => { const value = row[valueField]; if (typeof value === 'number' && Number.isFinite(value)) values.get(date.getFullYear())![date.getMonth()].push(value) })
  const categories = Array.from({ length: 12 }, (_, month) => new Date(2000, month, 1))
  const series = years.map((year) => ({ name: String(year), data: values.get(year)!.map((monthValues) => aggregate(monthValues, config.aggregation)) }))
  return { categories, series: config.missingMode === 'zero' ? series.map((item) => ({ ...item, data: item.data.map((value) => value ?? 0) })) : series }
}

export function indexSeriesToBase(prepared: PreparedChartData, baseKey: string): PreparedChartData {
  const baseIndex = prepared.categories.map(chartDataValueKey).indexOf(baseKey)
  return {
    categories: [...prepared.categories],
    series: prepared.series.map((item) => {
      const base = item.data[baseIndex]
      return { ...item, data: typeof base === 'number' && Number.isFinite(base) && base !== 0
        ? item.data.map((value) => typeof value === 'number' && Number.isFinite(value) ? value / base * 100 : null)
        : item.data.map(() => null) }
    }),
  }
}

const preparedDataCache = new WeakMap<DataTable['rows'], Map<string, PreparedChartData>>()

export function prepareChartData(table: DataTable, config: ChartConfig): PreparedChartData {
  const key = JSON.stringify([config.kind === 'seasonal-line' || config.kind === 'indexed-line' ? config.kind : 'regular', config.xField, config.yField, config.yFields, config.seriesField, config.aggregation, config.valueMode, config.missingMode, config.indexBaseXValue, config.facetSharedX])
  let cache = preparedDataCache.get(table.rows)
  if (!cache) { cache = new Map(); preparedDataCache.set(table.rows, cache) }
  let prepared = cache.get(key)
  if (!prepared) {
    prepared = computeChartData(table, config)
    if (cache.size >= 4) cache.delete(cache.keys().next().value!)
    cache.set(key, prepared)
  }
  // Downstream normalization edits values in place; keep the cached data untouched.
  return { categories: [...prepared.categories], series: prepared.series.map((series) => ({ ...series, data: [...series.data] })) }
}

const chartCategoryCache = new WeakMap<DataTable['rows'], Map<string, DataValue[]>>()

function chartCategories(table: DataTable, field: string) {
  let fields = chartCategoryCache.get(table.rows)
  if (!fields) { fields = new Map(); chartCategoryCache.set(table.rows, fields) }
  const cached = fields.get(field)
  if (cached) return cached
  const values = new Map<string, DataValue>()
  for (const row of table.rows) values.set(chartDataValueKey(row[field]), row[field])
  const categories = [...values.values()].sort((left, right) => {
    if (left instanceof Date && right instanceof Date) return left.getTime() - right.getTime()
    return typeof left === 'number' && typeof right === 'number' ? left - right : 0
  })
  if (fields.size >= 4) fields.delete(fields.keys().next().value!)
  fields.set(field, categories)
  return categories
}

function computeChartData(table: DataTable, config: ChartConfig): PreparedChartData {
  if (config.kind === 'seasonal-line') return prepareSeasonalChartData(table, config)
  const source = config.facetSharedX ? facetViews.get(table)?.source ?? table : table
  const categories = chartCategories(source, config.xField)
  const categoryKeys = categories.map(chartDataValueKey)
  const fields = [...new Set(config.yFields.length ? config.yFields : [config.yField])]
  const definitions = config.seriesField
    ? [...new Set(table.rows.map((row) => String(row[config.seriesField] ?? 'Без категории')))].map((name) => ({ name, field: config.yFields[0] ?? config.yField, seriesValue: name }))
    : fields.map((field) => ({ name: field, field, seriesValue: '' }))
  const valuesBySeries = new Map(definitions.map((definition) => [definition.name, new Map<string, number[]>()]))
  const definitionsByValue = config.seriesField ? new Map(definitions.map((definition) => [definition.seriesValue, definition])) : null
  table.rows.forEach((row) => {
    const categoryKey = chartDataValueKey(row[config.xField])
    const targets = definitionsByValue ? [definitionsByValue.get(String(row[config.seriesField] ?? 'Без категории'))].filter((item): item is (typeof definitions)[number] => Boolean(item)) : definitions
    targets.forEach((definition) => {
      const value = row[definition.field]
      if (typeof value !== 'number' || !Number.isFinite(value)) return
      const buckets = valuesBySeries.get(definition.name)!
      const values = buckets.get(categoryKey)
      if (values) values.push(value)
      else buckets.set(categoryKey, [value])
    })
  })
  const series = definitions.map((definition) => {
    const buckets = valuesBySeries.get(definition.name)!
    return { name: definition.name, data: categoryKeys.map((categoryKey) => aggregate(buckets.get(categoryKey) ?? [], config.aggregation)) }
  })
  if (config.valueMode === 'percent') {
    categoryKeys.forEach((_, index) => {
      const total = series.reduce((sum, item) => sum + (item.data[index] ?? 0), 0)
      series.forEach((item) => { item.data[index] = total ? (item.data[index] ?? 0) / total * 100 : null })
    })
  }
  if (config.missingMode === 'zero') series.forEach((item) => { item.data = item.data.map((value) => value ?? 0) })
  const prepared = { categories, series }
  return config.kind === 'indexed-line' ? indexSeriesToBase(prepared, config.indexBaseXValue ?? '') : prepared
}
