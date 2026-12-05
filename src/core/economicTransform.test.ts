import { describe, expect, it } from 'vitest'
import { filterTimeRange, transformEconomicSeries } from './economicTransform'
import { normalizeImportedTable } from './normalization'

const monthly = () => normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows: Array.from({ length: 15 }, (_, index) => ({
  period: `${2023 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`,
  value: 100 + index * 10,
})) })

describe('FRED-like economic transformations', () => {
  it('limits the selected date period', () => {
    const result = transformEconomicSeries(monthly(), { timeColumn: 'period', valueColumn: 'value', start: '2023-03-01', end: '2023-05-31', frequency: 'original', aggregation: 'average', units: 'level' })
    expect(result.rows.map((row) => row.value)).toEqual([120, 130, 140])
  })

  it('calculates percent change from year ago using the detected frequency', () => {
    const result = transformEconomicSeries(monthly(), { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'percent-year' })
    expect(result.rows.slice(0, 12).every((row) => row.value == null)).toBe(true)
    expect(result.rows[12].value).toBeCloseTo(120)
  })

  it('changes monthly frequency to quarterly and aggregates observations', () => {
    const result = transformEconomicSeries(monthly(), { timeColumn: 'period', valueColumn: 'value', start: '2023-01-01', end: '2023-06-30', frequency: 'quarterly', aggregation: 'average', units: 'level' })
    expect(result.rows.map((row) => row.value)).toEqual([110, 140])
    expect(result.timeProfiles?.period.frequency).toBe('quarterly')
  })

  it('indexes the series to 100 on the chosen date', () => {
    const result = transformEconomicSeries(monthly(), { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'index', indexDate: '2023-03-01' })
    expect(result.rows[2].value).toBe(100)
    expect(result.rows[0].value).toBeCloseTo(100 / 120 * 100)
  })

  it('keeps independent categorical series independent', () => {
    const table = normalizeImportedTable({ name: 'groups', columns: ['period', 'country', 'value'], rows: [
      { period: '2024-01', country: 'A', value: 10 }, { period: '2024-02', country: 'A', value: 15 },
      { period: '2024-01', country: 'B', value: 100 }, { period: '2024-02', country: 'B', value: 120 },
    ] })
    const result = transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change' })
    expect(result.rows.map((row) => row.value)).toEqual([null, 5, null, 20])
  })
})

describe('calendar-safe transformations and aggregation', () => {
  it('compares the same month last year even when intervening months are missing', () => {
    const table = normalizeImportedTable({ name: 'gaps', columns: ['period', 'value'], rows: [
      { period: '2023-01', value: 100 }, { period: '2023-03', value: 200 },
      { period: '2024-01', value: 150 }, { period: '2024-03', value: 300 },
    ] })
    const result = transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'percent-year' })
    expect(result.rows.map((row) => row.value)).toEqual([null, null, 50, 50])
  })

  it('does not treat the previous observation across a gap as the previous period', () => {
    const table = normalizeImportedTable({ name: 'gaps', columns: ['period', 'value'], rows: [{ period: '2024-01', value: 10 }, { period: '2024-03', value: 30 }] })
    const result = transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change', outputColumn: 'change' })
    expect(result.rows.map((row) => row.change)).toEqual([null, null])
    expect(result.rows.map((row) => row.value)).toEqual([10, 30])
    expect(result.rawRows?.map((row) => row.value)).toEqual(table.rawRows?.map((row) => row.value))
  })

  it('aggregates all selected measures independently and removes unselected columns', () => {
    const table = normalizeImportedTable({ name: 'weather', columns: ['period', 'rain', 'temp', 'unused'], rows: [
      { period: '2024-03', rain: 30, temp: 20, unused: 900 },
      { period: '2024-01', rain: 10, temp: 10, unused: 800 },
      { period: '2024-02', rain: null, temp: 15, unused: 700 },
    ] })
    const result = transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'rain', frequency: 'quarterly', aggregation: 'average', aggregations: { rain: 'sum', temp: 'average' }, units: 'level', groupColumns: [] })
    expect(result.columns).toEqual(['period', 'rain', 'temp'])
    expect(result.rows[0]).toMatchObject({ rain: 40, temp: 15 })
    expect(table.rows[0].rain).toBe(30)
  })

  it('uses chronological first and last observations regardless of input order', () => {
    const table = normalizeImportedTable({ name: 'order', columns: ['period', 'value'], rows: [{ period: '2024-03', value: 30 }, { period: '2024-01', value: 10 }, { period: '2024-02', value: 20 }] })
    const options = { timeColumn: 'period', valueColumn: 'value', frequency: 'quarterly', units: 'level' } as const
    expect(transformEconomicSeries(table, { ...options, aggregation: 'start' }).rows[0].value).toBe(10)
    expect(transformEconomicSeries(table, { ...options, aggregation: 'end' }).rows[0].value).toBe(30)
  })

  it('does not silently use a later observation for the index base', () => {
    const options = { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'index', indexDate: '2022-12-01' } as const
    expect(() => transformEconomicSeries(monthly(), options)).toThrow('базовую дату')
  })

  it('requires explicit grouping for duplicate periods', () => {
    const table = normalizeImportedTable({ name: 'groups', columns: ['period', 'region', 'value'], rows: [
      { period: '2024-01', region: 'A', value: 10 }, { period: '2024-01', region: 'B', value: 20 },
      { period: '2024-02', region: 'A', value: 20 }, { period: '2024-02', region: 'B', value: 25 },
    ] })
    const options = { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change' } as const
    expect(() => transformEconomicSeries(table, { ...options, groupColumns: [] })).toThrow('повторяющиеся')
    expect(transformEconomicSeries(table, { ...options, groupColumns: ['region'] }).rows.map((row) => row.value)).toEqual([null, null, 10, 5])
  })

  it('keeps unrelated observation metadata when creating a calculated column', () => {
    const table = monthly()
    table.observationFlags = { value: { 0: ['estimate'] } }
    const result = transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change', outputColumn: 'delta' })
    expect(result.observationFlags?.value[0]).toEqual(['estimate'])
    expect(result.columns).toContain('delta')
    expect(result.rows[1].delta).toBe(10)
  })
})


describe('date range filtering', () => {
  it('includes both boundaries and reindexes observation metadata', () => {
    const table = monthly(); table.observationFlags = { value: { 2: ['estimate'] } }
    const result = filterTimeRange(table, 'period', '2023-03-01', '2023-05-01')
    expect(result.rows.map((row) => row.value)).toEqual([120, 130, 140])
    expect(result.observationFlags?.value[0]).toEqual(['estimate'])
  })
  it('rejects reversed and impossible dates', () => {
    expect(() => filterTimeRange(monthly(), 'period', '2024-02-30')).toThrow('корректную дату')
    expect(() => filterTimeRange(monthly(), 'period', '2024-01-01', '2023-01-01')).toThrow('раньше окончания')
  })
})

describe('transformation validation', () => {
  it('does not silently discard rows with invalid dates', () => {
    const table = monthly(); table.rows[0].period = null
    expect(() => transformEconomicSeries(table, { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change', outputColumn: 'delta' })).toThrow('Исправьте пустые')
  })
  it('rejects an empty output name and upsampling', () => {
    const options = { timeColumn: 'period', valueColumn: 'value', frequency: 'original', aggregation: 'average', units: 'change' } as const
    expect(() => transformEconomicSeries(monthly(), { ...options, outputColumn: '' })).toThrow('уникальное название')
    expect(() => transformEconomicSeries(monthly(), { ...options, frequency: 'daily', units: 'level' })).toThrow('более крупный период')
  })
})
