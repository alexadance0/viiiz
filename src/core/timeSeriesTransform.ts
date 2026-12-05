import { addPeriod, groupingColumns } from './dataQuality'
import { bucketDate } from './economicTransform'
import type { ColumnType, DataRow, DataTable, TimeFrequency } from './types'

export type GapFillMethod = 'empty' | 'linear' | 'forward' | 'seasonal'
export interface GapFillOptions { timeColumn: string; valueColumn: string; method: GapFillMethod; groupColumns?: string[]; insertPeriods?: boolean; fillExisting?: boolean }
const MAX_INSERTED_PERIODS_PER_GAP = 10_000

const seasonLength = (frequency: TimeFrequency): number | null => ({ daily: 7, weekly: 52, monthly: 12, quarterly: 4, semiannual: 2, annual: 1, irregular: 0 }[frequency] || null)
const keyFor = (row: DataRow, columns: string[]) => JSON.stringify(columns.map((column) => [typeof row[column], row[column]]))

export function fillTimeGaps(table: DataTable, types: Record<string, ColumnType>, options: GapFillOptions): { table: DataTable; inserted: number; filled: number } {
  const profile = table.timeProfiles?.[options.timeColumn]
  if (!profile || profile.frequency === 'irregular') throw new Error('Для столбца не определена регулярная периодичность')
  if (types[options.valueColumn] !== 'number') throw new Error('Заполнять можно только числовой столбец')
  const groupsBy = options.groupColumns ?? groupingColumns(table, types, options.timeColumn)
  type RecordEntry = { row: DataRow; raw: DataRow; oldIndex?: number; generated?: boolean; filled?: boolean }
  const groups = new Map<string, RecordEntry[]>()
  const undated: RecordEntry[] = []
  table.rows.forEach((row, index) => {
    const record = { row: { ...row }, raw: { ...(table.rawRows?.[index] ?? row) }, oldIndex: index }
    if (!(row[options.timeColumn] instanceof Date) || !Number.isFinite((row[options.timeColumn] as Date).getTime())) { undated.push(record); return }
    const key = keyFor(row, groupsBy)
    const list = groups.get(key) ?? []
    list.push(record); groups.set(key, list)
  })
  const output: RecordEntry[] = []
  let inserted = 0, filled = 0
  const isKnown = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
  for (const records of groups.values()) {
    records.sort((a, b) => (a.row[options.timeColumn] as Date).getTime() - (b.row[options.timeColumn] as Date).getTime())
    const knownByTime = new Map<number, RecordEntry>()
    records.forEach((record) => {
      const timestamp = bucketDate(record.row[options.timeColumn] as Date, profile.frequency as Exclude<TimeFrequency, 'irregular'>).getTime()
      if (knownByTime.has(timestamp)) throw new Error('В одном временном ряду есть повторяющиеся периоды — уточните группировку или устраните дубликаты')
      knownByTime.set(timestamp, record)
    })
    const businessDays = profile.frequency === 'daily' && records.every(({ row }) => ![0, 6].includes((row[options.timeColumn] as Date).getDay()))
    const timeline: RecordEntry[] = []
    records.forEach((current, index) => {
      timeline.push(current)
      const next = records[index + 1]
      if (!next || options.insertPeriods === false) return
      let expected = addPeriod(current.row[options.timeColumn] as Date, profile.frequency, businessDays)
      let guard = 0
      while (expected.getTime() < (next.row[options.timeColumn] as Date).getTime()) {
        if (++guard > MAX_INSERTED_PERIODS_PER_GAP || inserted >= 100_000) throw new Error('Слишком много отсутствующих периодов — сузьте диапазон данных')
        const row: DataRow = Object.fromEntries(table.columns.map((column) => [column, null]))
        groupsBy.forEach((column) => { row[column] = current.row[column] })
        row[options.timeColumn] = expected
        timeline.push({ row, raw: { ...row }, generated: true }); inserted++
        expected = addPeriod(expected, profile.frequency, businessDays)
      }
    })
    // Use only observed values as anchors; estimates must not become new observations.
    const values = timeline.map((record) => record.row[options.valueColumn])
    const before: number[] = [], after: number[] = []
    let anchor = -1
    values.forEach((value, index) => { before[index] = anchor; if (isKnown(value)) anchor = index })
    anchor = -1
    for (let index = values.length - 1; index >= 0; index--) { after[index] = anchor; if (isKnown(values[index])) anchor = index }
    timeline.forEach((record, index) => {
      const original = values[index]
      if (isKnown(original) || (!record.generated && (!options.fillExisting || (original != null && original !== '')))) return
      let value: number | null = null
      const previous = before[index], following = after[index]
      if (options.method === 'forward' && previous >= 0) value = values[previous] as number
      if (options.method === 'linear' && previous >= 0 && following >= 0) {
        const time = (record.row[options.timeColumn] as Date).getTime()
        const from = timeline[previous].row[options.timeColumn] as Date, to = timeline[following].row[options.timeColumn] as Date
        const months = (date: Date) => date.getFullYear() * 12 + date.getMonth()
        const weight = profile.frequency === 'daily' || profile.frequency === 'weekly' ? (time - from.getTime()) / (to.getTime() - from.getTime()) : (months(record.row[options.timeColumn] as Date) - months(from)) / (months(to) - months(from))
        value = (values[previous] as number) + ((values[following] as number) - (values[previous] as number)) * weight
      }
      if (options.method === 'seasonal') {
        const periods = seasonLength(profile.frequency)
        if (periods) {
          let date = bucketDate(record.row[options.timeColumn] as Date, profile.frequency as Exclude<TimeFrequency, 'irregular'>)
          for (let step = 0; step < periods; step++) date = addPeriod(date, profile.frequency, false, -1)
          const seasonal = knownByTime.get(date.getTime())?.row[options.valueColumn]
          if (isKnown(seasonal)) value = seasonal
        }
      }
      if (value != null && Number.isFinite(value)) { record.row[options.valueColumn] = value; record.raw[options.valueColumn] = value; record.filled = true; filled++ }
    })
    output.push(...timeline)
  }
  output.push(...undated)
  const observationFlags: DataTable['observationFlags'] = {}
  const imputedCells: NonNullable<DataTable['imputedCells']> = {}
  const cellEdits: NonNullable<DataTable['cellEdits']> = {}
  output.forEach((record, newIndex) => {
    if (record.oldIndex != null) for (const [column, cells] of Object.entries(table.cellEdits ?? {})) {
      if (cells[record.oldIndex]) (cellEdits[column] ??= {})[newIndex] = cells[record.oldIndex]
    }
    if (record.oldIndex != null) for (const [column, flags] of Object.entries(table.observationFlags ?? {})) {
      if (flags[record.oldIndex]) (observationFlags[column] ??= {})[newIndex] = flags[record.oldIndex]
    }
    if (record.oldIndex != null) for (const [column, cells] of Object.entries(table.imputedCells ?? {})) {
      if (cells[record.oldIndex]) (imputedCells[column] ??= {})[newIndex] = cells[record.oldIndex]
    }
    if (record.filled || record.generated) (imputedCells[options.valueColumn] ??= {})[newIndex] = { method: options.method, generatedPeriod: !!record.generated }
  })
  return { table: { ...table, rows: output.map((item) => item.row), rawRows: output.map((item) => item.raw), observationFlags, imputedCells, cellEdits }, inserted, filled }
}

function centeredMovingAverage(values: Array<number | null>, window: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null)
  const average = (items: Array<number | null>) => items.every((value) => typeof value === 'number') ? items.reduce<number>((sum, value) => sum + (value as number), 0) / items.length : null
  if (window % 2 === 1) {
    const half = Math.floor(window / 2)
    for (let index = half; index < values.length - half; index++) result[index] = average(values.slice(index - half, index + half + 1))
  } else {
    const half = window / 2
    for (let index = half; index < values.length - half; index++) {
      const left = average(values.slice(index - half, index + half))
      const right = average(values.slice(index - half + 1, index + half + 1))
      result[index] = left != null && right != null ? (left + right) / 2 : null
    }
  }
  return result
}

export interface DerivedOptions { timeColumn: string; valueColumn: string; name: string; method: 'moving-average' | 'seasonal-additive' | 'seasonal-multiplicative'; window?: number; alignment?: 'centered' | 'trailing'; groupColumns?: string[]; replace?: boolean }

export function addDerivedTimeSeries(table: DataTable, types: Record<string, ColumnType>, options: DerivedOptions): DataTable {
  if (types[options.valueColumn] !== 'number') throw new Error('Выберите числовой показатель')
  if (options.replace && options.name !== options.valueColumn) throw new Error('Можно заменить только выбранный показатель')
  if (!options.name.trim()) throw new Error('Укажите название столбца')
  if (table.columns.includes(options.name) && !(options.replace && options.name === options.valueColumn)) throw new Error('Столбец с таким названием уже существует')
  const profile = table.timeProfiles?.[options.timeColumn]
  if (!profile || profile.frequency === 'irregular') throw new Error('Периодичность временного столбца не определена')
  const groupsBy = options.groupColumns ?? groupingColumns(table, types, options.timeColumn)
  const groups = new Map<string, number[]>()
  table.rows.forEach((row, index) => { const key = keyFor(row, groupsBy); const list = groups.get(key) ?? []; list.push(index); groups.set(key, list) })
  const derived: Array<number | null> = Array(table.rows.length).fill(null)
  for (const indices of groups.values()) {
    indices.sort((a, b) => ((table.rows[a][options.timeColumn] as Date)?.getTime?.() ?? 0) - ((table.rows[b][options.timeColumn] as Date)?.getTime?.() ?? 0))
    const frequency = profile.frequency as Exclude<TimeFrequency, 'irregular'>
    const dates = indices.map((index) => table.rows[index][options.timeColumn])
    if (dates.some((date) => !(date instanceof Date) || !Number.isFinite(date.getTime()))) throw new Error('Исправьте пустые или нераспознанные даты перед сглаживанием')
    const businessDays = frequency === 'daily' && dates.every((date) => ![0, 6].includes((date as Date).getDay()))
    for (let position = 1; position < dates.length; position++) {
      const previous = bucketDate(dates[position - 1] as Date, frequency), current = bucketDate(dates[position] as Date, frequency)
      if (addPeriod(previous, frequency, businessDays).getTime() !== current.getTime()) throw new Error('Для сглаживания нужны последовательные периоды без повторов. Сначала заполните пропуски или уточните группировку')
    }
    const values = indices.map((index) => typeof table.rows[index][options.valueColumn] === 'number' && Number.isFinite(table.rows[index][options.valueColumn]) ? table.rows[index][options.valueColumn] as number : null)
    if (options.method === 'moving-average') {
      const window = options.window ?? 3
      if (!Number.isInteger(window) || window < 2 || window > 99) throw new Error('Размер окна должен быть целым числом от 2 до 99')
      const smoothed = options.alignment === 'trailing' ? values.map((_, index) => {
        const slice = values.slice(Math.max(0, index - window + 1), index + 1)
        return slice.length === window && slice.every((value) => value != null) ? slice.reduce<number>((sum, value) => sum + value!, 0) / window : null
      }) : centeredMovingAverage(values, window)
      indices.forEach((rowIndex, position) => { derived[rowIndex] = smoothed[position] })
      continue
    }
    const period = seasonLength(profile.frequency)
    if (!period) throw new Error('Для этой периодичности сезонная корректировка недоступна')
    if (values.length < period * 2) throw new Error(`Для сезонной корректировки нужно минимум ${period * 2} наблюдений в каждом ряду`)
    if (options.method === 'seasonal-multiplicative' && values.some((value) => value != null && value <= 0)) throw new Error('Мультипликативная модель требует положительных значений')
    const trend = centeredMovingAverage(values, period)
    const seasonalBuckets: number[][] = Array.from({ length: period }, () => [])
    values.forEach((value, index) => {
      if (value == null || trend[index] == null || (options.method === 'seasonal-multiplicative' && trend[index] === 0)) return
      seasonalBuckets[index % period].push(options.method === 'seasonal-additive' ? value - trend[index]! : value / trend[index]!)
    })
    if (seasonalBuckets.some((bucket) => !bucket.length)) throw new Error('Недостаточно данных для оценки всех сезонных периодов')
    let seasonal = seasonalBuckets.map((bucket) => bucket.reduce((sum, value) => sum + value, 0) / bucket.length)
    if (options.method === 'seasonal-additive') { const mean = seasonal.reduce((a, b) => a + b, 0) / period; seasonal = seasonal.map((value) => value - mean) }
    else { const mean = seasonal.reduce((a, b) => a + b, 0) / period; seasonal = seasonal.map((value) => value / mean) }
    indices.forEach((rowIndex, position) => { const value = values[position]; derived[rowIndex] = value == null ? null : options.method === 'seasonal-additive' ? value - seasonal[position % period] : value / seasonal[position % period] })
  }
  return {
    ...table,
    columns: options.replace ? table.columns : [...table.columns, options.name],
    rows: table.rows.map((row, index) => ({ ...row, [options.name]: derived[index] })),
    rawRows: (table.rawRows ?? table.rows).map((row, index) => ({ ...row, [options.name]: derived[index] })),
    normalizations: Object.fromEntries(Object.entries(table.normalizations ?? {}).filter(([field]) => field !== options.name)),
    observationFlags: Object.fromEntries(Object.entries(table.observationFlags ?? {}).filter(([field]) => field !== options.name)),
    imputedCells: Object.fromEntries(Object.entries(table.imputedCells ?? {}).filter(([field]) => field !== options.name)),
  }
}
