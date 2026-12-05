import type { DataTable, DataValue } from './types'

export function uniqueHeaders(headers: unknown[]): string[] {
  const used = new Set<string>()
  return headers.map((header, index) => {
    const base = String(header ?? '').trim() || `column_${index + 1}`
    let name = base, suffix = 2
    while (used.has(name)) name = `${base}_${suffix++}`
    used.add(name)
    return name
  })
}

export function tableFromMatrix(name: string, matrix: unknown[][]): DataTable {
  const data = matrix
  const width = data.reduce((maximum, row) => Math.max(maximum, row.length), 0)
  const header = Array.from({ length: width }, (_, index) => {
    const value = data[0]?.[index]
    return (value instanceof Date ? value.toLocaleDateString('ru-RU') : String(value ?? '').trim()) || null
  })
  const columns = uniqueHeaders(header)
  const rows = data.slice(1).map((row) => Object.fromEntries(columns.map((column, index) => {
    const value = row[index]
    return [column, typeof value === 'string' ? value.trim() || null : value as DataValue ?? null]
  })))
  return { name, columns, headerRow: Object.fromEntries(columns.map((column, index) => [column, header[index]])), rows }
}
