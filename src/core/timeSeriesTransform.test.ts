import { describe, expect, it } from 'vitest'
import { addDerivedTimeSeries, fillTimeGaps } from './timeSeriesTransform'
import { normalizeImportedTable } from './normalization'

const types = { period: 'date', value: 'number' } as const

describe('time gap filling', () => {
  const source = () => normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows: [
    { period: '2024-01', value: 10 }, { period: '2024-04', value: 40 },
  ] })

  it('creates missing periods and linearly interpolates values', () => {
    const result = fillTimeGaps(source(), types, { timeColumn: 'period', valueColumn: 'value', method: 'linear' })
    expect(result.inserted).toBe(2)
    expect(result.filled).toBe(2)
    expect(result.table.rows.map((row) => row.value)).toEqual([10, 20, 30, 40])
    expect(result.table.imputedCells?.value[1].method).toBe('linear')
    expect(result.table.rawRows?.[1].value).toBe(20)
  })

  it('supports forward fill and empty periods', () => {
    expect(fillTimeGaps(source(), types, { timeColumn: 'period', valueColumn: 'value', method: 'forward' }).table.rows.map((row) => row.value)).toEqual([10, 10, 10, 40])
    expect(fillTimeGaps(source(), types, { timeColumn: 'period', valueColumn: 'value', method: 'empty' }).table.rows.map((row) => row.value)).toEqual([10, null, null, 40])
  })

  it('uses the same season from the previous year when available', () => {
    const table = normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows: [
      { period: '2023-01', value: 100 }, { period: '2023-12', value: 120 }, { period: '2024-02', value: 140 },
    ] })
    const result = fillTimeGaps(table, types, { timeColumn: 'period', valueColumn: 'value', method: 'seasonal' })
    const january2024 = result.table.rows.find((row) => (row.period as Date).getFullYear() === 2024 && (row.period as Date).getMonth() === 0)
    expect(january2024?.value).toBe(100)
  })
})

describe('derived smoothing columns', () => {
  it('creates a centered moving average without overwriting source values', () => {
    const table = normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows: [1, 2, 3, 4, 5].map((value, index) => ({ period: `2024-0${index + 1}`, value })) })
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'value_ma', method: 'moving-average', window: 3 })
    expect(result.rows.map((row) => row.value)).toEqual([1, 2, 3, 4, 5])
    expect(result.rows.map((row) => row.value_ma)).toEqual([null, 2, 3, 4, null])
  })

  it('performs additive classical seasonal adjustment on two annual cycles', () => {
    const rows = Array.from({ length: 24 }, (_, index) => ({ period: `${2023 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`, value: 100 + index + (index % 12) * 2 }))
    const table = normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows })
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'value_sa', method: 'seasonal-additive' })
    expect(result.columns).toContain('value_sa')
    expect(result.rows.every((row) => typeof row.value_sa === 'number')).toBe(true)
  })

  it('rejects non-positive values for multiplicative adjustment', () => {
    const rows = Array.from({ length: 24 }, (_, index) => ({ period: `${2023 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`, value: index === 5 ? 0 : index + 1 }))
    const table = normalizeImportedTable({ name: 'series', columns: ['period', 'value'], rows })
    expect(() => addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'value_sa', method: 'seasonal-multiplicative' })).toThrow('положительных')
  })
})

describe('existing empty values and independent groups', () => {
  it('fills existing cells and generated periods without changing the source table', () => {
    const table = normalizeImportedTable({ name: 'missing', columns: ['period', 'value'], rows: [
      { period: '2024-01', value: 10 }, { period: '2024-02', value: null }, { period: '2024-04', value: 40 },
    ] })
    const result = fillTimeGaps(table, types, { timeColumn: 'period', valueColumn: 'value', method: 'linear', fillExisting: true })
    expect(result.table.rows.map((row) => row.value)).toEqual([10, 20, 30, 40])
    expect(result).toMatchObject({ inserted: 1, filled: 2 })
    expect(result.table.imputedCells?.value[1]).toEqual({ method: 'linear', generatedPeriod: false })
    expect(result.table.imputedCells?.value[2].generatedPeriod).toBe(true)
    expect(table.rows[1].value).toBeNull()
  })

  it('can fill existing cells without adding dates, using actual calendar distances', () => {
    const table = normalizeImportedTable({ name: 'missing', columns: ['period', 'value'], rows: [
      { period: '2024-01', value: 10 }, { period: '2024-03', value: null }, { period: '2024-06', value: 60 },
    ] })
    const result = fillTimeGaps(table, types, { timeColumn: 'period', valueColumn: 'value', method: 'linear', fillExisting: true, insertPeriods: false })
    expect(result.table.rows.map((row) => row.value)).toEqual([10, 30, 60])
    expect(result.inserted).toBe(0)
  })

  it('does not extrapolate interpolation at the edges or replace invalid text', () => {
    const table = normalizeImportedTable({ name: 'missing', columns: ['period', 'value'], rows: [
      { period: '2024-01', value: null }, { period: '2024-02', value: 20 }, { period: '2024-03', value: null },
    ] })
    const result = fillTimeGaps(table, types, { timeColumn: 'period', valueColumn: 'value', method: 'linear', fillExisting: true })
    expect(result.filled).toBe(0)
    expect(result.table.rows.map((row) => row.value)).toEqual([null, 20, null])
  })

  it('never interpolates between separate categorical series', () => {
    const table = normalizeImportedTable({ name: 'groups', columns: ['period', 'region', 'value'], rows: [
      { period: '2024-01', region: 'A', value: 10 }, { period: '2024-03', region: 'A', value: 30 },
      { period: '2024-01', region: 'B', value: 100 }, { period: '2024-03', region: 'B', value: 300 },
    ] })
    const result = fillTimeGaps(table, { ...types, region: 'text' }, { timeColumn: 'period', valueColumn: 'value', method: 'linear', groupColumns: ['region'] })
    expect(result.table.rows.map((row) => row.value)).toEqual([10, 20, 30, 100, 200, 300])
    expect(() => fillTimeGaps(table, { ...types, region: 'text' }, { timeColumn: 'period', valueColumn: 'value', method: 'linear', groupColumns: [] })).toThrow('повторяющиеся')
  })
})

describe('smoothing alignment and calendar validation', () => {
  const source = () => normalizeImportedTable({ name: 'smooth', columns: ['period', 'value'], rows: [10, 20, 30, 40, 50].map((value, index) => ({ period: `2024-0${index + 1}`, value })) })
  it('creates a trailing average using only past and present observations', () => {
    const table = source()
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'average', method: 'moving-average', window: 3, alignment: 'trailing' })
    expect(result.rows.map((row) => row.average)).toEqual([null, null, 20, 30, 40])
    expect(table.columns).not.toContain('average')
  })

  it('rejects missing calendar periods before seasonal or moving-average calculations', () => {
    const table = source(); table.rows.splice(1, 1); table.rawRows?.splice(1, 1)
    expect(() => addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'average', method: 'moving-average', window: 2 })).toThrow('последовательные периоды')
  })

  it('can replace a measure while keeping other columns intact', () => {
    const table = source()
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'value', method: 'moving-average', window: 3, alignment: 'trailing', replace: true })
    expect(result.columns).toEqual(table.columns)
    expect(result.rows[2].value).toBe(20)
    expect(table.rows[2].value).toBe(30)
  })
})

describe('seasonal zero values and centered windows', () => {
  it('supports additive seasonal adjustment with zero trend', () => {
    const table = normalizeImportedTable({ name: 'zero', columns: ['period', 'value'], rows: Array.from({ length: 36 }, (_, index) => ({ period: `${2022 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`, value: 0 })) })
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'adjusted', method: 'seasonal-additive' })
    expect(result.rows.every((row) => row.adjusted === 0)).toBe(true)
  })
  it('centers an even-sized moving average with equal weights at its two endpoints', () => {
    const table = normalizeImportedTable({ name: 'smooth', columns: ['period', 'value'], rows: [10, 20, 30, 40, 50, 60].map((value, index) => ({ period: `2024-0${index + 1}`, value })) })
    const result = addDerivedTimeSeries(table, types, { timeColumn: 'period', valueColumn: 'value', name: 'average', method: 'moving-average', window: 4, alignment: 'centered' })
    expect(result.rows.map((row) => row.average)).toEqual([null, null, 30, 40, null, null])
  })
})
