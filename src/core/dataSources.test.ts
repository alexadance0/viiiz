import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { createDataSource, metricMapping, resolveDataSources, setSourcePeriod, sourceCatalog, sourceGroups, scopeSourceMetric, sourceAlignment } from './dataSources'
import { chartTableForConfig, prepareChartData } from './chartData'
import { getChartPlugin } from './chartRegistry'
import type { DataTable } from './types'

const primary: DataTable = { name: 'Факт.csv', columns: ['day', 'revenue'], rows: [{ day: 'A', revenue: 10 }, { day: 'B', revenue: 20 }] }
const extra: DataTable = { name: 'План.xlsx · План', columns: ['month', 'revenue'], rows: [{ month: 'B', revenue: 200 }, { month: 'C', revenue: 300 }, { month: 'A', revenue: 100 }] }
const source = createDataSource(extra, { month: 'text', revenue: 'number' }, primary, 'plan')
const table: DataTable = { ...primary, sources: [source] }
const config = { ...createDefaultChartConfig(), kind: 'line' as const, xField: 'day', yField: 'revenue', yFields: ['revenue', source.fields.revenue], sourceMappings: { plan: { xField: 'month' } } }
it('changes a source period for all its metrics and preserves aggregation and other source periods', () => {
  const actual = { name: 'Actual', columns: ['day', 'alternate', 'revenue', 'profit'], rows: [
    { day: 'A', alternate: 'B', revenue: 10, profit: 1 }, { day: 'B', alternate: 'C', revenue: 20, profit: 2 },
  ] }
  const plan = createDataSource({ name: 'Plan', columns: ['day', 'alternate', 'plan'], rows: [{ day: 'A', alternate: 'D', plan: 100 }] }, { day: 'text', alternate: 'text', plan: 'number' }, actual)
  const data = { ...actual, sources: [plan] }
  const [main, secondary] = sourceGroups(data)
  const legacy = { ...config, sourceMappings: undefined, yFields: ['revenue', 'profit', plan.fields.plan],
    seriesMappings: { revenue: { xField: 'day', aggregation: 'sum' as const }, profit: { xField: 'day' } },
  }
  const updated = setSourcePeriod(data, legacy, main, 'alternate')
  expect(updated.xField).toBe('alternate')
  expect(updated.seriesMappings).toEqual({ revenue: { xField: 'alternate', aggregation: 'sum' } })
  expect(metricMapping(data, updated, main, 'profit').xField).toBe('alternate')
  expect(metricMapping(data, updated, secondary, plan.fields.plan).xField).toBe('day')
  expect(resolveDataSources(data, updated).rows.map((row) => [row.alternate, row.revenue, row.profit, row[plan.fields.plan]])).toEqual([
    ['B', 10, 1, null], ['C', 20, 2, null], ['A', null, null, 100],
  ])
})
it('aligns sources by keys, includes new periods and keeps source tables untouched', () => {
  const prepared = prepareChartData(sourceCatalog(table), config)
  expect(prepared.categories).toEqual(['A', 'B', 'C'])
  expect(prepared.series.map((series) => series.data)).toEqual([[10, 20, null], [100, 200, 300]])
  expect(table.rows).toBe(primary.rows)
  expect(source.table.rows[0]).toEqual({ month: 'B', revenue: 200 })
  expect(resolveDataSources(table, config)).toBe(resolveDataSources(table, config))
})
it('uses the same resolved data for validation and rendering, in different panels and orientations', () => {
  for (const kind of ['line', 'stacked-area', 'bar', 'horizontal-bar'] as const) {
    const local = { ...config, kind }
    const plugin = getChartPlugin(kind)
    expect(plugin.validate(table, local).ok).toBe(true)
    const scene = plugin.compile(table, local)
    expect('categories' in scene.plot && scene.plot.categories.map((category) => category.value)).toEqual(['A', 'B', 'C'])
  }
  const local = { ...config, xField: source.fields.month, sourceMappings: { primary: { xField: 'day' } } }
  expect(prepareChartData(table, local).series.map((series) => series.data)).toEqual([[10, 20, null], [100, 200, 300]])
})
it('retains the original table when only its fields are used and keeps unmatched cells empty', () => {
  expect(resolveDataSources(table, { ...config, yFields: ['revenue'] }).rows).toBe(primary.rows)
  const result = resolveDataSources(table, config)
  expect(result.rows.find((row) => row.day === 'C')!.revenue).toBeNull()
})
it('never pairs duplicate keys by row position or multiplies rows across sources', () => {
  const duplicate = { ...table, sources: [{ ...source, table: { ...extra, rows: [...extra.rows, { month: 'A', revenue: 50 }] } }] }
  const unresolved = prepareChartData(duplicate, { ...config, aggregation: 'none' })
  expect(unresolved.series[1].data[0]).toBeNull()
  const grouped = { ...config, sourceMappings: { plan: { xField: 'month', aggregation: 'sum' as const } } }
  expect(prepareChartData(duplicate, grouped).series[1].data).toEqual([150, 200, 300])
  expect(resolveDataSources(duplicate, grouped).rows).toHaveLength(3)
})
it('preserves dates, matches exact periods and respects each source’s selected rows', () => {
  const one = { ...primary, rows: [{ day: new Date(2025, 0, 1), revenue: 10 }] }
  const two = createDataSource({ ...extra, rows: [{ month: new Date(2025, 0, 1), revenue: 100 }, { month: new Date(2025, 1, 1), revenue: 200 }] }, { month: 'date', revenue: 'number' }, one, 'dates')
  const data = { ...one, sources: [{ ...two, selection: { rows: [1], columns: [] } }] }
  const local = { ...config, yFields: ['revenue', two.fields.revenue], sourceMappings: { dates: { xField: 'month' } } }
  const prepared = prepareChartData(data, local)
  expect(prepared.categories.every((value) => value instanceof Date)).toBe(true)
  expect(prepared.series.map((series) => series.data)).toEqual([[10, null], [null, 200]])
})
it('assigns collision-free readable field names and source names', () => {
  const next = createDataSource(extra, source.types, table, 'second')
  expect(next.name).not.toBe(source.name)
  expect(next.fields.revenue).not.toBe(source.fields.revenue)
  expect(sourceGroups({ ...table, sources: [source, next] }).map((group) => group.name)).toHaveLength(3)
})
it('keeps facet filters local to their source while a benchmark remains available', () => {
  const data = { ...primary, columns: [...primary.columns, 'region'], rows: [{ day: 'A', revenue: 10, region: 'North' }, { day: 'A', revenue: 99, region: 'South' }, { day: 'B', revenue: 20, region: 'North' }], sources: [source] }
  const north = { ...config, facetFilters: [{ field: 'region', key: 'string:North' }] }
  const south = { ...config, facetFilters: [{ field: 'region', key: 'string:South' }] }
  expect(prepareChartData(data, north).series.map((series) => series.data)).toEqual([[10, 20, null], [100, 200, 300]])
  expect(prepareChartData(data, south).series.map((series) => series.data)).toEqual([[99, null, null], [100, 200, 300]])
})
it('pairs scatter coordinates through a separate shared key without overwriting X', () => {
  const original: DataTable = { name: 'Рост', columns: ['id', 'height'], rows: [{ id: 'A', height: 170 }, { id: 'B', height: 180 }] }
  const weights = createDataSource({ name: 'Вес', columns: ['person', 'weight'], rows: [{ person: 'B', weight: 80 }, { person: 'A', weight: 60 }] }, { person: 'text', weight: 'number' }, original, 'weights')
  const data = { ...original, sources: [weights] }
  const local = { ...createDefaultChartConfig(), kind: 'scatter' as const, xField: 'height', yField: weights.fields.weight, yFields: [weights.fields.weight], sourceMappings: { primary: { xField: 'id' }, weights: { xField: 'person' } } }
  const resolved = resolveDataSources(data, local)
  expect(resolved.rows.map((row) => [row.height, row[weights.fields.weight]])).toEqual([[170, 60], [180, 80]])
  const plugin = getChartPlugin('scatter')
  expect(plugin.validate(data, local).ok).toBe(true)
})
it('keeps distribution observations separate instead of aggregating repeated keys', () => {
  const duplicate = { ...table, sources: [{ ...source, table: { ...extra, rows: [...extra.rows, { month: 'A', revenue: 50 }] } }] }
  const local = { ...config, kind: 'boxplot' as const }
  const data = resolveDataSources(duplicate, local)
  expect(data.rows.flatMap((row) => typeof row[source.fields.revenue] === 'number' ? [row[source.fields.revenue]] : []).sort()).toEqual([100, 200, 300, 50].sort())
})
it('matches calendar dates read as UTC Excel cells with local CSV dates without changing the source values', () => {
  const original: DataTable = { name: 'CSV', columns: ['day', 'value'], rows: [{ day: new Date(2025, 0, 1), value: 10 }, { day: new Date(2025, 1, 1), value: 20 }] }
  const excel = createDataSource({ name: 'Excel', columns: ['date', 'plan'], rows: [{ date: new Date(Date.UTC(2025, 0, 1)), plan: 100 }, { date: new Date(Date.UTC(2025, 1, 1)), plan: 200 }], normalizations: { date: { kind: 'date', format: 'Дата Excel/ISO', confidence: 1, converted: 2, ambiguous: 0 } } }, { date: 'date', plan: 'number' }, original, 'excel')
  const local = { ...config, xField: 'day', yField: 'value', yFields: ['value', excel.fields.plan], sourceMappings: { excel: { xField: 'date' } } }
  const data = { ...original, sources: [excel] }
  expect(prepareChartData(data, local).series.map((series) => series.data)).toEqual([[10, 20], [100, 200]])
  expect(+excel.table.rows[0].date!).toBe(Date.UTC(2025, 0, 1))
})
it('retains a shared category domain across facets with additional sources', () => {
  const benchmark = { ...source, table: { ...source.table, rows: [{ month: 'A', revenue: 100 }] } }
  const data = { ...primary, columns: ['day', 'revenue', 'region'], rows: [{ day: 'A', revenue: 10, region: 'North' }, { day: 'B', revenue: 99, region: 'South' }], sources: [benchmark] }
  const local = { ...config, facetSharedX: true, facetFilters: [{ field: 'region', key: 'string:North' }] }
  expect(prepareChartData(data, local).categories).toEqual(['A', 'B'])
  expect(prepareChartData(data, local).series.map((series) => series.data)).toEqual([[10, null], [100, null]])
})

it('keeps catalogs and source groups stable after repeated resolution and facet filtering', () => {
  const catalog = sourceCatalog(table)
  expect(sourceCatalog(catalog)).toBe(catalog)
  expect(new Set(catalog.columns).size).toBe(catalog.columns.length)
  const data = { ...table, columns: [...table.columns, 'region'], rows: primary.rows.map((row) => ({ ...row, region: 'North' })) }
  const view = chartTableForConfig(sourceCatalog(data), { ...config, facetFilters: [{ field: 'region', key: 'string:North' }] })
  expect(sourceGroups(view).map((source) => Object.values(source.fields))).toEqual([['day', 'revenue', 'region'], Object.values(source.fields)])
})
it('preserves timestamp precision instead of joining different hours as one day', () => {
  const original: DataTable = { ...primary, rows: [{ day: new Date(2025, 0, 1, 12), revenue: 10 }] }
  const timed = { ...source, table: { ...extra, rows: [{ month: new Date(2025, 0, 1, 13), revenue: 100 }] } }
  const prepared = prepareChartData({ ...original, sources: [timed] }, config)
  expect(prepared.categories).toHaveLength(2)
  expect(prepared.series.map((series) => series.data)).toEqual([[10, null], [null, 100]])
})

it('keeps grouping and date roles with a metric selected from another long source', () => {
  const original = { ...primary, columns: ['day', 'revenue', 'country'], rows: [{ day: 'A', revenue: 10, country: 'North' }, { day: 'A', revenue: 20, country: 'South' }] }
  const grouped = createDataSource({ name: 'Другие данные', columns: ['period', 'amount', 'country'], rows: [{ period: 'A', amount: 100, country: 'North' }, { period: 'A', amount: 200, country: 'South' }] }, { period: 'text', amount: 'number', country: 'text' }, original, 'long')
  const data = { ...original, sources: [grouped] }
  const before = { ...config, yField: 'revenue', yFields: ['revenue'], seriesField: 'country' }
  const next = scopeSourceMetric(sourceCatalog(data), before, { ...before, yField: grouped.fields.amount, yFields: [grouped.fields.amount] })
  expect(next.seriesField).toBe(grouped.fields.country)
  expect(next.xField).toBe(grouped.fields.period)
  expect(prepareChartData(data, next).series.map((series) => ({ name: series.name, data: series.data }))).toEqual([{ name: 'North', data: [100] }, { name: 'South', data: [200] }])
})
it('reports ambiguous labels instead of silently taking the first category', () => {
  const original = { ...primary, columns: ['day', 'revenue', 'country'], rows: [{ day: 'A', revenue: 10, country: 'North' }, { day: 'A', revenue: 20, country: 'South' }] }
  const data = { ...original, sources: [source] }
  const local = { ...config, seriesField: 'country', yField: source.fields.revenue, yFields: [source.fields.revenue] }
  expect(sourceAlignment(data, local, sourceGroups(data)[0]).ambiguousFields).toEqual(['country'])
  expect(resolveDataSources(data, local).rows[0].country).toBeNull()
  expect(sourceAlignment(data, { ...local, facetFilters: [{ field: 'country', key: 'string:North' }] }, sourceGroups(data)[0]).ambiguousFields).toEqual([])
})
it('keeps annotation positioning tied to the correct tables when source columns are renamed', async () => {
  const { canvasObjectFrame, reflowCanvasObjects, remapCanvasObjects } = await import('../features/editor/model/canvasObjectLayout')
  const before = { ...config, xAxisTitle: 'day', annotations: [{ id: 'note', x: 300, y: 220, width: 140, fontSize: 18, fontFamily: config.titleText.fontFamily, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: 'left' as const, fragments: [{ id: 'text', text: 'Примечание', bold: false, italic: false, color: '#202027' }] }] }
  const renamed = { ...table, columns: ['period', 'revenue'], rows: table.rows.map((row) => ({ period: row.day, revenue: row.revenue })) }
  const after = { ...before, xField: 'period', xAxisTitle: 'period' }
  const expected = remapCanvasObjects(before.annotations, before.decorations, canvasObjectFrame(table, before), canvasObjectFrame(renamed, after))
  expect(reflowCanvasObjects(renamed, before, after, table).annotations).toEqual(expected.annotations)
})
