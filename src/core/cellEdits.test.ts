import { expect, it } from 'vitest'
import { editCell, renameColumn } from './dataProfile'
import { normalizeImportedTable } from './normalization'
import { removeReviewRows, removeRows, transposeTable } from './dataQuality'
import { tableForSelection } from './dataSelection'

const imported = () => normalizeImportedTable({ name: 'data', columns: ['x', 'a'], rows: [{ x: 'Первый', a: '10,5' }, { x: 'Второй', a: '20,5' }] })
it('records the first value, keeps it through further edits and clears a reverted edit', () => {
  const source = imported()
  const changed = editCell(editCell(source, 0, 'a', '30', 'number'), 0, 'a', '40', 'number')
  expect(changed.cellEdits?.a[0]).toEqual({ value: 10.5, raw: '10,5' })
  expect(source.cellEdits).toBeUndefined()
  expect(editCell(changed, 0, 'a', '10,5', 'number').cellEdits?.a).toBeUndefined()
})
it('tracks edits through row deletion, renaming, selection and transpose', () => {
  const changed = editCell(imported(), 1, 'a', '40', 'number')
  const renamed = renameColumn(removeRows(changed, [0]), 'a', 'value')
  expect(renamed.cellEdits?.value[0].value).toBe(20.5)
  expect(tableForSelection(changed, { rows: [1], columns: [1] }).cellEdits?.a[0].value).toBe(20.5)
  const transposed = transposeTable(changed)
  expect(transposed.cellEdits?.['Второй'][0].value).toBe(20.5)
})
it('preserves the remaining edits when the next row is promoted to headers', () => {
  const changed = editCell(imported(), 1, 'a', '40', 'number')
  const promoted = removeReviewRows(changed, [0])
  expect(promoted.cellEdits?.[promoted.columns[1]][0].value).toBe(20.5)
})
it('keeps a blank imported header as the original value when renaming it', () => {
  const table = { ...imported(), headerRow: { x: null, a: 'a' } }
  expect(renameColumn(table, 'x', 'Месяц').headerEdits?.['Месяц']).toBeNull()
})
