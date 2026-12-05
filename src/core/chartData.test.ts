import { describe, expect, it, vi } from 'vitest'
import { prepareVisibleChartData } from './chartScale'
import { firstSourceRowIndex, indexSeriesToBase, prepareChartData, prepareSeasonalChartData, repeatedChartCategories } from './chartData'
import type { ChartConfig, DataTable } from './types'

const table: DataTable = { name: 'sales', columns: ['month', 'country', 'sales', 'cost'], rows: [
  { month: 'Янв', country: 'A', sales: 10, cost: 4 },
  { month: 'Янв', country: 'A', sales: 5, cost: 2 },
  { month: 'Янв', country: 'B', sales: 15, cost: 8 },
  { month: 'Фев', country: 'A', sales: 20, cost: 9 },
] }
const config = (overrides: Partial<ChartConfig> = {}): ChartConfig => ({
  kind: 'bar', xField: 'month', yField: 'sales', yFields: ['sales'], seriesField: '', aggregation: 'sum',
  valueMode: 'absolute', missingMode: 'gap', title: '', subtitle: '', note: '', source: '',
  titleText: style(22), subtitleText: style(14), axisTitleText: style(12), axisLabelText: style(11), legendText: style(11), valueText: style(11), noteText: style(11), sourceText: style(9), showValues: false, elementStyles: {}, seriesStyles: {}, annotations: [],
  xAxisTitle: 'month', yAxisTitle: 'sales', xAxisTitleGap: 10, yAxisTitleGap: 10, xAxisPosition: 'bottom', yAxisPosition: 'left', showXAxisTitle: true, showYAxisTitle: true, showXAxisLine: true, showYAxisLine: true, axisLineColor: '#555', axisLineWidth: 1, axisLineType: 'solid', showXTicks: true, showYTicks: true, tickLength: 5,
  color: '#000', showLegend: true, showHorizontalGrid: true, showVerticalGrid: false, gridColor: '#ddd', gridWidth: 1, gridType: 'solid', ...overrides,
})
function style(size: number) { return { fontFamily: 'Arial', size, color: '#000', weight: 400, italic: false, lineHeight: 120, align: 'left' as const } }

describe('chart data preparation', () => {
  it('excludes stale category and calendar fields from value series', () => {
    const source: DataTable = { name: 'periods', columns: ['year', 'date', 'value'], rows: [{ year: 2024, date: new Date(2024, 0, 1), value: 12 }] }
    const prepared = prepareChartData(source, config({ kind: 'line', xField: 'year', yField: 'year', yFields: ['year', 'date', 'value'] }))
    expect(prepared.series.map((series) => series.name)).toEqual(['value'])
    expect(prepared.series[0].data).toEqual([12])
  })
  it('looks up the first source row by typed category and group', () => {
    const date = new Date(2025, 0, 1)
    const source: DataTable = { name: 'source', columns: ['x', 'group'], rows: [
      { x: date, group: 'A:B' },
      { x: new Date(+date), group: 'A:B' },
      { x: date, group: null },
      { x: 12, group: 'A:B' },
      { x: '12', group: 'A:B' },
      { x: NaN, group: 'A:B' },
    ] }
    const find = firstSourceRowIndex(source, 'x', 'group')
    expect(find(new Date(+date), 'A:B')).toBe(0)
    expect(find(date, '')).toBe(2)
    expect(find(12, 'A:B')).toBe(3)
    expect(find('12', 'A:B')).toBe(4)
    expect(find(NaN, 'A:B')).toBeUndefined()
    expect(find(date, 'A')).toBeUndefined()
    expect(firstSourceRowIndex(source, 'x')(date, 'anything')).toBe(0)
  })

  it('reuses aggregation across styling changes and invalidates it when inputs change', () => {
    const source = { ...table, rows: [...table.rows] }
    const passes = vi.spyOn(source.rows, 'forEach')
    const first = prepareChartData(source, config())
    const count = passes.mock.calls.length
    first.series[0].data[0] = -999
    const styled = prepareChartData(source, config({ color: '#1677a6', title: 'New title', annotations: [] }))
    expect(passes.mock.calls.length).toBe(count)
    expect(styled.series[0].data).toEqual([30, 20])
    expect(prepareChartData(source, config({ aggregation: 'average' })).series[0].data[0]).toBe(10)
    expect(passes.mock.calls.length).toBeGreaterThan(count)
    expect(prepareChartData({ ...source, rows: [...source.rows, { month: 'Фев', country: 'A', sales: 5, cost: 1 }] }, config()).series[0].data).toEqual([30, 25])
    passes.mockRestore()
  })

  it('keeps cached absolute values intact after normalized stacking', () => {
    const settings = config({ kind: 'normalized-stacked-bar', yFields: ['sales', 'cost'] })
    expect(prepareVisibleChartData(table, settings)).toEqual(prepareVisibleChartData(table, settings))
    expect(prepareChartData(table, settings).series[0].data).toEqual([30, 20])
  })
  it('aggregates repeated categories', () => {
    expect(prepareChartData(table, config()).series[0].data).toEqual([30, 20])
  })

  it('finds repeated X values only for charts that aggregate observations', () => {
    expect(repeatedChartCategories(table, config({ aggregation: 'none' }))).toEqual(['Янв'])
    expect(repeatedChartCategories(table, config({ kind: 'scatter', aggregation: 'none' }))).toEqual([])
  })

  it('creates multiple metric series', () => {
    const result = prepareChartData(table, config({ yFields: ['sales', 'cost'] }))
    expect(result.series.map((series) => series.name)).toEqual(['sales', 'cost'])
    expect(result.series[1].data).toEqual([14, 9])
  })

  it('deduplicates repeated metric fields', () => {
    const result = prepareChartData(table, config({ yFields: ['sales', 'sales'] }))
    expect(result.series.map((series) => series.name)).toEqual(['sales'])
    expect(result.series[0].data).toEqual([30, 20])
  })

  it('splits one metric by a category', () => {
    const result = prepareChartData(table, config({ seriesField: 'country' }))
    expect(result.series.map((series) => series.name)).toEqual(['A', 'B'])
    expect(result.series[0].data).toEqual([15, 20])
    expect(result.series[1].data).toEqual([15, null])
  })

  it('converts series to percentages and can replace gaps with zero', () => {
    const result = prepareChartData(table, config({ seriesField: 'country', valueMode: 'percent', missingMode: 'zero' }))
    expect(result.series[0].data[0]).toBe(50)
    expect(result.series[1].data).toEqual([50, 0])
  })

  it('sorts numeric categories for every chart kind', () => {
    const numeric: DataTable = { name: 'numeric', columns: ['x', 'sales'], rows: [{ x: 21, sales: 3 }, { x: 12, sales: 1 }, { x: 18, sales: 2 }] }
    for (const kind of ['range-line', 'dumbbell', 'horizontal-bar'] as const) {
      const result = prepareChartData(numeric, config({ kind, xField: 'x' }))
      expect(result.categories).toEqual([12, 18, 21])
      expect(result.series[0].data).toEqual([1, 2, 3])
    }
  })

  it('indexes every line to 100 at the selected position', () => {
    const result = prepareChartData(table, config({ kind: 'indexed-line', indexBaseXValue: 'string:Янв', yFields: ['sales', 'cost'] }))
    expect(result.series[0].data).toEqual([100, 20 / 30 * 100])
    expect(result.series[1].data).toEqual([100, 9 / 14 * 100])
  })

  it('indexes purely while preserving order, missing values, and negative-base semantics', () => {
    const source = { categories: ['before', 'base', 'after'], series: [
      { name: 'negative', data: [-5, -10, null] },
      { name: 'zero', data: [4, 0, 8] },
      { name: 'missing', data: [4, null, 8] },
    ] }
    const snapshot = structuredClone(source)
    const result = indexSeriesToBase(source, 'string:base')
    expect(result.categories).toEqual(source.categories)
    expect(result.series.map((item) => item.name)).toEqual(['negative', 'zero', 'missing'])
    expect(result.series.map((item) => item.data)).toEqual([[50, 100, null], [null, null, null], [null, null, null]])
    expect(source).toEqual(snapshot)
  })

  it('preserves the existing percent-then-index transform order', () => {
    const percentTable: DataTable = { name: 'percent indexed', columns: ['period', 'a', 'b'], rows: [{ period: 'base', a: 10, b: 30 }, { period: 'after', a: 20, b: 20 }] }
    const result = prepareChartData(percentTable, config({ kind: 'indexed-line', xField: 'period', yField: 'a', yFields: ['a', 'b'], valueMode: 'percent', indexBaseXValue: 'string:base' }))
    expect(result.series[0].data).toEqual([100, 200])
    expect(result.series[1].data).toEqual([100, 50 / 75 * 100])
  })

  it('splits one dated metric into January–December lines by year', () => {
    const dated: DataTable = { name: 'years', columns: ['date', 'value'], rows: [
      { date: new Date(2023, 0, 1), value: 10 }, { date: new Date(2023, 1, 1), value: 20 },
      { date: new Date(2024, 0, 1), value: 15 }, { date: new Date(2024, 1, 1), value: 30 },
    ] }
    const result = prepareChartData(dated, config({ kind: 'seasonal-line', xField: 'date', yField: 'value', yFields: ['value'], aggregation: 'none' }))
    expect(result.categories).toHaveLength(12)
    expect(result.series.map((series) => series.name)).toEqual(['2023', '2024'])
    expect(result.series.map((series) => series.data.slice(0, 2))).toEqual([[10, 20], [15, 30]])
  })

  it.each([
    ['none', 10], ['sum', 30], ['average', 15], ['min', 10], ['max', 20], ['count', 2],
  ] as const)('preserves seasonal %s aggregation', (aggregation, expected) => {
    const dated: DataTable = { name: 'seasonal aggregation', columns: ['date', 'value'], rows: [
      { date: new Date(2023, 0, 1), value: 10 }, { date: new Date(2023, 0, 2), value: 20 }, { date: new Date(2024, 0, 1), value: 40 },
    ] }
    const result = prepareSeasonalChartData(dated, config({ kind: 'seasonal-line', xField: 'date', yField: 'value', yFields: ['value'], aggregation }))
    expect(result.series[0].data[0]).toBe(expected)
    expect(result.series[0].data[1]).toBeNull()
  })

  it('keeps seasonal gaps distinct from zero and connect rendering policy', () => {
    const dated: DataTable = { name: 'seasonal gaps', columns: ['date', 'value'], rows: [{ date: new Date(2023, 1, 1), value: 2 }, { date: new Date(2024, 1, 1), value: 4 }] }
    const gap = prepareSeasonalChartData(dated, config({ kind: 'seasonal-line', xField: 'date', yField: 'value', yFields: ['value'], missingMode: 'gap' }))
    const connect = prepareSeasonalChartData(dated, config({ kind: 'seasonal-line', xField: 'date', yField: 'value', yFields: ['value'], missingMode: 'connect' }))
    const zero = prepareSeasonalChartData(dated, config({ kind: 'seasonal-line', xField: 'date', yField: 'value', yFields: ['value'], missingMode: 'zero' }))
    expect(gap.series[0].data[0]).toBeNull()
    expect(connect.series[0].data[0]).toBeNull()
    expect(zero.series[0].data[0]).toBe(0)
  })
})
