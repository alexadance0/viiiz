import { expect, it } from 'vitest'
import { tableFromMatrix } from './tableHeaders'
import { normalizeImportedTable } from './normalization'
import { removeColumns, removeReviewRows } from './dataQuality'
import { renameColumn } from './dataProfile'

it('promotes the first remaining raw row and infers the data again after removing leading rows', () => {
  const source = normalizeImportedTable(tableFromMatrix('Blank rows', [[], [], ['Год', 'Сумма', 'Сумма'], ['2024', '1,5', '2,5'], ['2025', '3,5', '4,5']]))
  const result = removeReviewRows(source, [0, 1])
  expect(result.columns).toEqual(['Год', 'Сумма', 'Сумма_2'])
  expect(result.headerRow).toEqual({ Год: 'Год', Сумма: 'Сумма', Сумма_2: 'Сумма' })
  expect(result.rows.map((row) => [row.Сумма, row.Сумма_2])).toEqual([[1.5, 2.5], [3.5, 4.5]])
  expect(result.rawRows?.[0].Сумма).toBe('1,5')
  expect(source.columns).toEqual(['column_1', 'column_2', 'column_3'])
  expect(source.rows).toHaveLength(4)
})

it('deletes ordinary rows without changing the header and allows the header alone to remain', () => {
  const source = normalizeImportedTable(tableFromMatrix('Table', [['x', 'y'], ['A', 1], ['B', 2]]))
  expect(removeReviewRows(source, [1]).rows).toEqual([{ x: 'B', y: 2 }])
  const empty = removeReviewRows(source, [1, 2])
  expect(empty.columns).toEqual(['x', 'y'])
  expect(empty.rows).toEqual([])
  expect(() => removeReviewRows(source, [0, 1, 2])).toThrow('все строки')
})

it('promotes a new header when it is deleted together with other selected rows', () => {
  const source = tableFromMatrix('Table', [['old x', 'old y'], ['skip', 'skip'], ['Город', 'Продажи'], ['Тула', '15']])
  const result = removeReviewRows(source, [0, 1])
  expect(result.columns).toEqual(['Город', 'Продажи'])
  expect(result.rows).toEqual([{ Город: 'Тула', Продажи: 15 }])
})

it('keeps blank header cells editable and carries their source values through column operations', () => {
  const source = tableFromMatrix('Table', [['', 'value'], ['A', '12']])
  const renamed = renameColumn(source, 'value', 'Продажи')
  expect(renamed.headerRow).toEqual({ column_1: null, Продажи: 'Продажи' })
  expect(removeColumns(renamed, ['column_1']).headerRow).toEqual({ Продажи: 'Продажи' })
  const derived = { ...source, columns: [...source.columns, 'computed'], rows: source.rows.map((row) => ({ ...row, computed: 24 })) }
  expect(renameColumn(derived, 'value', 'Продажи').headerRow).not.toHaveProperty('computed')
  expect(removeColumns(derived, ['column_1']).headerRow).not.toHaveProperty('computed')
  expect(removeReviewRows(tableFromMatrix('Table', [['old'], [null]]), [0])).toMatchObject({ columns: ['column_1'], headerRow: { column_1: null }, rows: [] })
})
