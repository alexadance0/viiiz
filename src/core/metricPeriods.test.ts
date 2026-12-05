import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { prepareChartData } from './chartData'
import { normalizeImportedTable } from './normalization'
import { createDataSource } from './dataSources'
import { getChartPlugin } from './chartRegistry'
import { parseProject, serializeProject } from '../features/projects/project'
import type { ChartConfig, DataTable } from './types'

const date = (month: number, day = 1) => new Date(2025, month - 1, day)
const table: DataTable = { name: 'data.csv', columns: ['day', 'month', 'daily', 'monthly'], rows: [
  { day: date(1, 1), month: date(1), daily: 10, monthly: 100 },
  { day: date(1, 2), month: date(2), daily: 20, monthly: null },
  { day: date(2, 1), month: date(3), daily: 30, monthly: 300 },
] }
const config: ChartConfig = { ...createDefaultChartConfig(), kind: 'line', xField: 'day', yField: 'daily', yFields: ['daily', 'monthly'], seriesMappings: { daily: { xField: 'day' }, monthly: { xField: 'month' } } }

it('uses each metric’s own dates even inside one file, separating structural absence from a missing observation', () => {
  const prepared = prepareChartData(table, config)
  expect(prepared.categories).toEqual([date(1), date(1, 2), date(2), date(3)])
  expect(prepared.series.map((series) => series.data)).toEqual([[10, 20, 30, null], [100, null, null, 300]])
  expect(prepared.series[1].absent).toEqual([false, true, false, false])
  const scene = getChartPlugin('line').compile(table, config)
  expect(scene.plot.kind).toBe('line')
  if (scene.plot.kind !== 'line') throw new Error('line expected')
  expect(scene.plot.series[1].points.map((point) => point.absent)).toEqual([false, true, false, false])
  expect(table.rows[1].month).toEqual(date(2))
})

it('aggregates to a common calendar period using an independent operation per metric, without expanding sparse series', () => {
  const grouped = { ...config, timeAlignment: 'monthly' as const, seriesMappings: { ...config.seriesMappings, daily: { xField: 'day', aggregation: 'sum' as const } } }
  const prepared = prepareChartData(table, grouped)
  expect(prepared.categories).toEqual([date(1), date(2), date(3)])
  expect(prepared.series.map((series) => series.data)).toEqual([[30, 30, null], [100, null, 300]])
  expect(prepareChartData(table, { ...grouped, seriesMappings: { ...grouped.seriesMappings, daily: { xField: 'day', aggregation: 'average' } } }).series[0].data).toEqual([15, 30, null])
  expect(prepareChartData(table, config).categories).toHaveLength(4)
})

it('renders a sparse line through other metrics’ dates while retaining its own missing observation', () => {
  type LineOption = { series: Array<{ name: string; data: Array<{ value: [number, number | null] }> }> }
  const option = getChartPlugin('line').buildOption(table, config) as LineOption
  const monthly = option.series.find((series) => series.name === 'monthly')!
  expect(monthly.data.map((datum) => datum.value)).toEqual([[+date(1), 100], [+date(2), null], [+date(3), 300]])
  const disconnected = getChartPlugin('line').buildOption(table, { ...config, connectIrregularPoints: false }) as typeof option
  const withGaps = disconnected.series.find((series) => series.name === 'monthly')!
  expect(withGaps.data.map((datum) => datum.value)).toContainEqual([+date(1, 2), null])
  const overridden = getChartPlugin('line').buildOption(table, { ...config, connectIrregularPoints: false, seriesStyles: { monthly: { connectIrregularPoints: true } } }) as LineOption
  expect(overridden.series.find((series) => series.name === 'monthly')?.data.map((datum) => datum.value)).toEqual(monthly.data.map((datum) => datum.value))
  const zero = prepareChartData(table, { ...config, missingMode: 'zero' })
  expect(zero.series[1].data).toEqual([100, null, 0, 300])
})

it('uses the same metric mappings and aggregation for ordinary charts, double axes, panels and saved projects', () => {
  const extra = createDataSource({ name: 'other.csv', columns: ['date', 'forecast'], rows: [{ date: date(1, 15), forecast: 500 }, { date: date(3, 15), forecast: 700 }] }, { date: 'date', forecast: 'number' }, table, 'other')
  const data = { ...table, sources: [extra] }, alias = extra.fields.forecast
  const mapped = { ...config, showLegend: true, yFields: ['daily', alias], timeAlignment: 'monthly' as const, seriesMappings: { daily: { xField: 'day', aggregation: 'sum' as const }, [alias]: { xField: 'date' } } }
  for (const kind of ['line', 'bar', 'dual-axis'] as const) {
    const local = { ...mapped, kind }
    expect(getChartPlugin(kind).validate(data, local).ok).toBe(true)
    const prepared = prepareChartData(data, local)
    expect(prepared.series.map((series) => series.data)).toEqual([[30, 30, null], [500, null, 700]])
    const scene = getChartPlugin(kind).compile(data, local)
    const legend = scene.guides.find((guide) => guide.kind === 'categorical-legend')
    expect(legend?.kind === 'categorical-legend' && legend.items.some((item) => item.label === 'forecast')).toBe(true)
  }
  const project = parseProject(serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table: data, types: { day: 'date', month: 'date', daily: 'number', monthly: 'number' }, config: { ...mapped, multiples: { columns: 2, rows: 1, gap: 24, panels: [{ id: 'one', config: mapped }, { id: 'two', config: { ...mapped, kind: 'dual-axis' } }] } }, multiplesMode: true, step: 'design' }))
  expect(project.config.seriesMappings).toEqual(mapped.seriesMappings)
  expect(project.config.multiples!.panels[1]!.config.timeAlignment).toBe('monthly')
  expect(prepareChartData(project.table, project.config.multiples!.panels[1]!.config).series[1].data).toEqual([500, null, 700])
})

it('connects off-period blanks in a shared date column while retaining a marked gap', () => {
  const dates = Array.from({ length: 12 }, (_, index) => date(index + 1))
  const data = normalizeImportedTable({
    name: 'mixed periods', columns: ['day', 'daily', 'monthly'],
    rows: dates.map((day, index) => ({ day, daily: index, monthly: index === 3 ? 'NA' : index % 3 === 0 ? 100 : null })),
  })
  const settings = { ...config, seriesMappings: undefined }
  for (const connectIrregularPoints of [true, false]) {
    const scene = getChartPlugin('line').compile(data, { ...settings, connectIrregularPoints })
    if (scene.plot.kind !== 'line') throw new Error('line expected')
    const quarterly = scene.plot.series[1]
    expect(quarterly.frequency).toBe('quarterly')
    expect(quarterly.points[1].absent ?? false).toBe(connectIrregularPoints)
    expect(quarterly.points[3]).toMatchObject({ value: null })
    expect(quarterly.points[3].absent ?? false).toBe(false)
  }
})
