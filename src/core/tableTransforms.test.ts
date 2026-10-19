import { describe, expect, it } from 'vitest'
import { addFormulaColumn, compileFormula, filterTable, filterValueKey, formulaReference, type FilterRule } from './tableTransforms'
import type { DataTable } from './types'

const types = { region: 'text', revenue: 'number', costs: 'number', active: 'boolean' } as const
const source = (): DataTable => ({
  name: 'sales', columns: Object.keys(types),
  rows: [
    { region: 'Север', revenue: 100, costs: 40, active: true },
    { region: 'Юг', revenue: 200, costs: 50, active: false },
    { region: 'Север', revenue: 0, costs: 20, active: true },
    { region: null, revenue: null, costs: 10, active: false },
  ],
  rawRows: [
    { region: 'Север', revenue: '100', costs: '40', active: 'да' },
    { region: 'Юг', revenue: '200', costs: '50', active: 'нет' },
    { region: 'Север', revenue: '0', costs: '20', active: 'да' },
    { region: null, revenue: null, costs: '10', active: 'нет' },
  ],
  observationFlags: { costs: { 1: ['estimate'] } },
  imputedCells: { costs: { 1: { method: 'linear', generatedPeriod: false } } },
})
const rule = (options: Partial<FilterRule>): FilterRule => ({ column: 'revenue', operator: 'gte', value: '100', upper: '', values: [], ...options })

describe('table filters', () => {
  it('combines conditions with all or any logic', () => {
    const rules = [rule({ column: 'region', operator: 'in', values: [filterValueKey('Север')] }), rule({ value: '100' })]
    expect(filterTable(source(), types, rules, 'all').rows.map((row) => row.revenue)).toEqual([100])
    expect(filterTable(source(), types, rules, 'any').rows.map((row) => row.revenue)).toEqual([100, 200, 0])
  })
  it('includes numeric range boundaries and excludes missing or invalid values', () => {
    const table = source(); table.rows.push({ region: 'A', revenue: 'bad', costs: 20, active: true })
    expect(filterTable(table, types, [rule({ operator: 'between', value: '0', upper: '100' })], 'all').rows.map((row) => row.revenue)).toEqual([100, 0])
    expect(filterTable(table, types, [rule({ operator: 'ne', value: '100' })], 'all').rows.map((row) => row.revenue)).toEqual([200, 0])
  })
  it('uses decimal separators without inferring thousands', () => {
    const table = source(); table.rows[0].revenue = 1.234
    expect(filterTable(table, types, [rule({ operator: 'eq', value: '1,234' })], 'all').rows[0].revenue).toBe(1.234)
    expect(filterTable(table, types, [rule({ operator: 'eq', value: '1.234' })], 'all').rows[0].revenue).toBe(1.234)
  })
  it('searches text without case sensitivity', () => {
    expect(filterTable(source(), types, [rule({ column: 'region', operator: 'contains', value: 'сЕВ' })], 'all').rows).toHaveLength(2)
  })
  it('keeps booleans, missing categories and literal missing labels distinct', () => {
    expect(filterTable(source(), types, [rule({ column: 'active', operator: 'in', values: [filterValueKey(false)] })], 'all').rows).toHaveLength(2)
    expect(filterTable(source(), types, [rule({ column: 'region', operator: 'in', values: [filterValueKey(null)] })], 'all').rows).toHaveLength(1)
    expect(filterValueKey(null)).not.toBe(filterValueKey('Пропуск'))
  })
  it('excludes selected categories and supports empty/nonempty conditions', () => {
    expect(filterTable(source(), types, [rule({ column: 'region', operator: 'not-in', values: [filterValueKey('Север')] })], 'all').rows).toHaveLength(2)
    expect(filterTable(source(), types, [rule({ operator: 'empty' })], 'all').rows[0].revenue).toBeNull()
    expect(filterTable(source(), types, [rule({ operator: 'not-empty' })], 'all').rows).toHaveLength(3)
  })
  it('reindexes source values and cell metadata without mutating the source', () => {
    const table = source()
    const filtered = filterTable(table, types, [rule({ value: '150' })], 'all')
    expect(filtered.rawRows?.[0].costs).toBe('50')
    expect(filtered.observationFlags?.costs[0]).toEqual(['estimate'])
    expect(filtered.imputedCells?.costs[0].method).toBe('linear')
    expect(table.rows).toHaveLength(4)
    expect(table.observationFlags?.costs[1]).toEqual(['estimate'])
  })
  it('rejects incomplete, invalid and empty-result filters', () => {
    expect(() => filterTable(source(), types, [], 'all')).toThrow('Добавьте')
    expect(() => filterTable(source(), types, [rule({ column: 'nope' })], 'all')).toThrow('Выберите столбец')
    expect(() => filterTable(source(), types, [rule({ operator: 'in', values: [] })], 'all')).toThrow('Выберите хотя бы')
    expect(() => filterTable(source(), types, [rule({ value: '' })], 'all')).toThrow('числовое значение')
    expect(() => filterTable(source(), types, [rule({ operator: 'between', value: '200', upper: '100' })], 'all')).toThrow('Нижняя граница')
    expect(() => filterTable(source(), types, [rule({ value: '1000' })], 'all')).toThrow('Ни одна строка')
  })
  it('returns the existing table when all rows match', () => {
    const table = source()
    expect(filterTable(table, types, [rule({ column: 'active', operator: 'not-empty' })], 'all')).toBe(table)
  })
})

describe('calculated columns', () => {
  it('respects precedence, parentheses, unary signs and decimal comma', () => {
    expect(addFormulaColumn(source(), types, '-([revenue] - [costs]) / 2 + 1,5', 'result').table.rows.map((row) => row.result)).toEqual([-28.5, -73.5, 11.5, null])
    expect(addFormulaColumn(source(), types, '8 / 4 / 2 + 3 * 2', 'result').table.rows[0].result).toBe(7)
    expect(addFormulaColumn(source(), types, '10 − 2 × 3', 'result').table.rows[0].result).toBe(4)
  })
  it('supports names with spaces and escaped closing brackets', () => {
    const column = 'Доход [₽]', table: DataTable = { name: 'odd', columns: [column], rows: [{ [column]: 12 }] }
    expect(addFormulaColumn(table, { [column]: 'number' }, `${formulaReference(column)} * 2`, 'double').table.rows[0].double).toBe(24)
  })
  it('reports division by zero and missing inputs without producing Infinity or NaN', () => {
    const result = addFormulaColumn(source(), types, '[costs] / [revenue] * 100', 'share')
    expect(result.table.rows.map((row) => row.share)).toEqual([40, 25, null, null])
    expect(result.counts).toEqual({ missing: 1, zero: 1, overflow: 0, domain: 0 })
  })
  it('reports numeric overflow separately', () => {
    const result = addFormulaColumn(source(), types, '1e308 * 10', 'result')
    expect(result.table.rows.every((row) => row.result == null)).toBe(true)
    expect(result.counts.overflow).toBe(4)
  })
  it('keeps source values and existing cell metadata', () => {
    const table = source(), result = addFormulaColumn(table, types, '[revenue] - [costs]', 'profit')
    expect(table.columns).not.toContain('profit')
    expect(result.table.rawRows?.[0].revenue).toBe('100')
    expect(result.table.rawRows?.[0].profit).toBe(60)
    expect(result.table.imputedCells?.costs[1].method).toBe('linear')
    expect(result.table.observationFlags?.costs[1]).toEqual(['estimate'])
  })
  it('rejects duplicate names and unknown or nonnumeric references', () => {
    expect(() => addFormulaColumn(source(), types, '1', 'revenue')).toThrow('уникальное название')
    expect(() => addFormulaColumn(source(), types, '[region] * 2', 'result')).toThrow('нечисловой')
    expect(() => addFormulaColumn(source(), types, '[missing]', 'result')).toThrow('неизвестный')
  })
  it.each(['[revenue] +', '([revenue] * 2', '[revenue', '1 2', '1)', '()', '[revenue][costs]'])('rejects incomplete syntax: %s', (expression) => {
    expect(() => compileFormula(expression, ['revenue', 'costs'])).toThrow()
  })
  it.each(['globalThis', 'alert(1)', '1; window.location', '[revenue].constructor', 'Math.random()', '1 ** 2'])('does not evaluate JavaScript: %s', (expression) => {
    expect(() => compileFormula(expression, ['revenue'])).toThrow()
  })
  it('limits long expressions and deep nesting', () => {
    expect(() => compileFormula('1'.repeat(2001), [])).toThrow('слишком длинная')
    expect(() => compileFormula('('.repeat(70) + '1' + ')'.repeat(70), [])).toThrow('вложенных')
  })
})


describe('powers and square roots', () => {
  const calculate = (expression: string) => addFormulaColumn(source(), types, expression, 'result')
  it.each([
    ['2 ^ 3 ^ 2', 512], ['(2 ^ 3) ^ 2', 64], ['-2 ^ 2', -4],
    ['(-2) ^ 2', 4], ['2 ^ -2', 0.25], ['2 * 3 ^ 2', 18],
    ['9 ^ 0,5', 3], ['(-2) ^ 3', -8], ['0 ^ 0', 1],
    ['sqrt(16)', 4], ['sqrt(sqrt(256))', 4], ['sqrt(9 + 16) ^ 2', 25],
  ])('calculates %s with mathematical precedence', (expression, expected) => {
    expect(calculate(expression).table.rows[0].result).toBe(expected)
  })
  it('uses column references and preserves missing inputs', () => {
    const result = calculate('sqrt([revenue]) + [costs] ^ 2')
    expect(result.table.rows[0].result).toBe(1610)
    expect(result.table.rows[2].result).toBe(400)
    expect(result.table.rows[3].result).toBeNull()
    expect(result.counts.missing).toBe(1)
  })
  it.each(['sqrt(-1)', '(-4) ^ 0.5'])('reports invalid real-valued calculations: %s', (expression) => {
    const result = calculate(expression)
    expect(result.table.rows.every((row) => row.result == null)).toBe(true)
    expect(result.counts.domain).toBe(4)
    expect(result.counts.overflow).toBe(0)
  })
  it('distinguishes zero to a negative power from overflow', () => {
    expect(calculate('0 ^ -1').counts.zero).toBe(4)
    expect(calculate('10 ^ 1000').counts.overflow).toBe(4)
  })
  it.each(['sqrt', 'sqrt 4', 'sqrt()', 'sqrt(4', '2 ^', '^ 2', 'pow(2)', 'sqrt(4; 9)'])('rejects invalid power/root syntax: %s', (expression) => {
    expect(() => compileFormula(expression, [])).toThrow()
  })
  it('keeps names containing sqrt as literal column references', () => {
    const table: DataTable = { name: 'names', columns: ['sqrt'], rows: [{ sqrt: 9 }] }
    expect(addFormulaColumn(table, { sqrt: 'number' }, 'sqrt([sqrt])', 'result').table.rows[0].result).toBe(3)
  })
})
