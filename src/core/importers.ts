import Papa from 'papaparse'
import { tableFromMatrix } from './tableHeaders'
import type { SheetData } from 'read-excel-file/browser'
import type { DataTable, DataValue } from './types'

export { categoricalDemoTable, demoTable, distributionDemoTable, dumbbellDemoTable } from './demoData'

const normalize = (value: unknown): DataValue => {
  if (value == null) return null
  if (value instanceof Date) return value
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'bigint') return value >= Number.MIN_SAFE_INTEGER && value <= Number.MAX_SAFE_INTEGER ? Number(value) : value.toString()
  try { return JSON.stringify(value) ?? String(value) } catch { return String(value) }
}

function makeTable(name: string, input: Record<string, unknown>[], importWarnings: string[] = []): DataTable {
  const columns = Array.from(new Set(input.flatMap(Object.keys)))
  const rows = input.map((row) => Object.fromEntries(columns.map((column) => [column, normalize(row[column])])))
  return { name, columns, rows, importWarnings }
}

function sheetToTable(fileName: string, sheetName: string, data: SheetData): DataTable {
  return tableFromMatrix(`${fileName} · ${sheetName}`, data)
}

export async function importExcelSheets(file: File): Promise<Array<{ name: string; table: DataTable }>> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension !== 'xlsx') throw new Error('Для выбора листов нужен файл XLSX')
  const { default: readWorkbook } = await import('read-excel-file/browser')
  // Empty string/formula cells can have no cached value; the reader's trim assumes a string.
  const sheets = await readWorkbook(file, { trim: false })
  return sheets.map(({ sheet, data }) => ({ name: sheet, table: sheetToTable(file.name, sheet, data) }))
}

function parseTextTable(text: string, name: string): DataTable {
  const delimiter = ['\t', ';', ',', '|'].find((candidate) => {
    let width = 0
    Papa.parse<string[]>(text, { delimiter: candidate, skipEmptyLines: 'greedy', step: ({ data }, parser) => { width = data.length; parser.abort() } })
    return width > 1
  }) ?? '\t'
  const parsed = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false })
  if (parsed.errors.some((error) => error.type === 'Quotes')) throw new Error('Проверьте кавычки во вставленной таблице.')
  while (parsed.data.length && parsed.data.at(-1)!.every((value) => !value.trim())) parsed.data.pop()
  return { ...tableFromMatrix(name, parsed.data), importWarnings: parsed.errors.map((error) => `Строка ${(error.row ?? 0) + 1}: ${error.message}`).slice(0, 20) }
}

export function importPastedTable(text: string): DataTable {
  const table = parseTextTable(text, 'Вставленная таблица')
  if (!table.columns.length || !table.rows.length) throw new Error('Вставьте строку с названиями столбцов и хотя бы одну строку данных.')
  return table
}

export async function importFile(file: File): Promise<DataTable> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'csv') {
    const text = await file.text()
    return parseTextTable(text, file.name)
  }
  if (extension === 'xlsx' || extension === 'xls') {
    if (extension === 'xls') throw new Error('Старый формат XLS пока не поддерживается — сохраните файл как XLSX')
    const sheets = await importExcelSheets(file)
    if (!sheets.length) throw new Error('В книге Excel нет доступных листов')
    return sheets[0].table
  }
  if (extension === 'parquet') {
    const [{ parquetReadObjects }, { compressors }] = await Promise.all([
      import('hyparquet'),
      import('hyparquet-compressors'),
    ])
    const rows = await parquetReadObjects({
      file: { byteLength: file.size, slice: (start, end) => file.slice(start, end).arrayBuffer() },
      rowFormat: 'object',
      compressors,
    })
    return makeTable(file.name, rows)
  }
  throw new Error('Поддерживаются CSV, XLSX, XLS и Parquet')
}

export async function importGoogleSheet(url: string): Promise<DataTable> {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
  if (!match) throw new Error('Не удалось распознать ссылку Google Sheets')
  const source = new URL(url)
  const gid = source.searchParams.get('gid') ?? new URLSearchParams(source.hash.replace(/^#/, '')).get('gid')
  const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${match[1]}/export`)
  exportUrl.searchParams.set('format', 'csv')
  if (gid) exportUrl.searchParams.set('gid', gid)
  const response = await fetch(exportUrl.toString())
  if (!response.ok) throw new Error('Таблица должна быть доступна по ссылке')
  return parseTextTable(await response.text(), 'Google Sheets')
}

export async function importGoogleSheets(url: string): Promise<Array<{ name: string; table: DataTable }>> {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
  if (!match) throw new Error('Не удалось распознать ссылку Google Sheets')
  const response = await fetch(`https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`)
  if (!response.ok) throw new Error('Таблица должна быть доступна по ссылке')
  const file = new File([await response.blob()], 'Google Sheets.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  return importExcelSheets(file)
}
