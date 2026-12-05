import { inferTimeProfile } from './timeFrequency'
import type { DataTable } from './types'

export interface DataSelection {
  rows: number[]
  columns: number[]
}

export function tableForSelection(table: DataTable, selection?: DataSelection): DataTable {
  if (!selection) return table
  const columns = selection.columns.length ? selection.columns.map((index) => table.columns[index]) : table.columns
  const pick = <T>(record: Record<string, T> | undefined) => record && Object.fromEntries(
    columns.filter((column) => Object.hasOwn(record, column)).map((column) => [column, record[column]]),
  )
  const slice = (rows: DataTable['rows']) => {
    const selected = selection.rows.length ? selection.rows.map((index) => rows[index]) : rows
    return selection.columns.length ? selected.map((row) => pick(row)!) : selected
  }
  const rows = slice(table.rows)
  const rawRows = table.rawRows && slice(table.rawRows)
  const rowPositions = new Map(selection.rows.map((index, position) => [index, position]))
  const reindex = <T>(record: Record<string, Record<number, T>> | undefined) => {
    const metadata = pick(record)
    if (!metadata || !rowPositions.size) return metadata
    return Object.fromEntries(Object.entries(metadata).map(([column, items]) => [column, Object.fromEntries(
      Object.entries(items).filter(([index]) => rowPositions.has(Number(index)))
        .map(([index, value]) => [rowPositions.get(Number(index))!, value]),
    )]))
  }
  const timeProfiles = selection.rows.length ? Object.fromEntries(Object.keys(pick(table.timeProfiles) ?? {}).flatMap((column) => {
    const profile = inferTimeProfile((rawRows ?? rows).map((row) => row[column]), rows.map((row) => row[column]))
    return profile ? [[column, profile]] : []
  })) : pick(table.timeProfiles)
  return {
    ...table, columns, rows, rawRows, timeProfiles,
    headerRow: pick(table.headerRow),
    headerEdits: pick(table.headerEdits), cellEdits: reindex(table.cellEdits),
    textColumns: table.textColumns?.filter((column) => columns.includes(column)),
    normalizations: pick(table.normalizations), dateRules: pick(table.dateRules),
    observationFlags: reindex(table.observationFlags), imputedCells: reindex(table.imputedCells),
  }
}
