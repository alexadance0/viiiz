import { addPeriod, removeRows } from './dataQuality'
import type { DataRow, DataTable, TimeFrequency } from './types'

export type UnitTransform = 'level' | 'change' | 'change-year' | 'percent-change' | 'percent-year' | 'annual-rate' | 'continuous-rate' | 'continuous-annual-rate' | 'log' | 'index'
export type FrequencyAggregation = 'average' | 'sum' | 'end' | 'start' | 'min' | 'max'
export interface EconomicTransformOptions {
  timeColumn: string
  valueColumn: string
  start?: string
  end?: string
  frequency: 'original' | Exclude<TimeFrequency, 'irregular'>
  aggregation: FrequencyAggregation
  units: UnitTransform
  indexDate?: string
  groupColumns?: string[]
  aggregations?: Record<string, FrequencyAggregation>
  outputColumn?: string
}

const periodsPerYear: Record<Exclude<TimeFrequency, 'irregular'>, number> = { daily: 365, weekly: 52, monthly: 12, quarterly: 4, semiannual: 2, annual: 1 }
const labels: Record<Exclude<TimeFrequency, 'irregular'>, string> = { daily: 'Дневные', weekly: 'Недельные', monthly: 'Месячные', quarterly: 'Квартальные', semiannual: 'Полугодовые', annual: 'Годовые' }
const parseInputDate = (text?: string, end = false) => {
  if (!text) return undefined
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(text)) throw new Error('Укажите корректную дату')
  const [year, month, inputDay] = text.split('-').map(Number)
  const day = inputDay ?? (end ? new Date(year, month, 0).getDate() : 1)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) throw new Error('Укажите корректную дату')
  if (end) date.setHours(23, 59, 59, 999)
  return date.getTime()
}
export function filterTimeRange(table: DataTable, timeColumn: string, start?: string, end?: string): DataTable {
  const from = parseInputDate(start), to = parseInputDate(end, true)
  if (from != null && to != null && from > to) throw new Error('Начало диапазона должно быть раньше окончания')
  const removed = table.rows.flatMap((row, index) => {
    const date = row[timeColumn]
    return !(date instanceof Date) || !Number.isFinite(date.getTime()) || (from != null && date.getTime() < from) || (to != null && date.getTime() > to) ? [index] : []
  })
  if (removed.length === table.rows.length) throw new Error('В выбранном периоде нет наблюдений')
  return removeRows(table, removed)
}
export const bucketDate = (date: Date, frequency: Exclude<TimeFrequency, 'irregular'>) => {
  const year = date.getFullYear(), month = date.getMonth()
  if (frequency === 'annual') return new Date(year, 0, 1)
  if (frequency === 'semiannual') return new Date(year, Math.floor(month / 6) * 6, 1)
  if (frequency === 'quarterly') return new Date(year, Math.floor(month / 3) * 3, 1)
  if (frequency === 'monthly') return new Date(year, month, 1)
  if (frequency === 'weekly') { const result = new Date(year, month, date.getDate()); result.setDate(result.getDate() - (result.getDay() + 6) % 7); result.setHours(0, 0, 0, 0); return result }
  return new Date(year, month, date.getDate())
}
const aggregate = (values: number[], method: FrequencyAggregation) => {
  if (!values.length) return null
  if (method === 'sum') return values.reduce((sum, value) => sum + value, 0)
  if (method === 'average') return values.reduce((sum, value) => sum + value, 0) / values.length
  if (method === 'min') return values.reduce((result, value) => value < result ? value : result, Number.POSITIVE_INFINITY)
  if (method === 'max') return values.reduce((result, value) => value > result ? value : result, Number.NEGATIVE_INFINITY)
  return method === 'start' ? values[0] : values.at(-1)!
}
const groupKey = (row: DataRow, fields: string[]) => JSON.stringify(fields.map((field) => [typeof row[field], row[field]]))

export function transformEconomicSeries(table: DataTable, options: EconomicTransformOptions): DataTable {
  if (!table.columns.includes(options.timeColumn) || !table.columns.includes(options.valueColumn)) throw new Error('Выберите существующие столбцы')
  if (options.outputColumn !== undefined && (!options.outputColumn.trim() || table.columns.includes(options.outputColumn))) throw new Error('Укажите уникальное название нового столбца')
  if (options.outputColumn && options.frequency !== 'original') throw new Error('Новый столбец доступен без изменения частоты')
  if (!options.start && !options.end && table.rows.some((row) => !(row[options.timeColumn] instanceof Date) || !Number.isFinite((row[options.timeColumn] as Date).getTime()))) throw new Error('Исправьте пустые или нераспознанные даты перед преобразованием')
  const filtered = filterTimeRange(table, options.timeColumn, options.start, options.end)
  const profile = table.timeProfiles?.[options.timeColumn]
  const sourceFrequency = profile?.frequency === 'irregular' || !profile ? undefined : profile.frequency
  const targetFrequency = options.frequency === 'original' ? sourceFrequency : options.frequency
  if (!targetFrequency && options.units !== 'level') throw new Error('Для расчёта нужна регулярная периодичность')
  const dimensions = options.groupColumns ?? table.columns.filter((column) => column !== options.timeColumn && column !== options.valueColumn && table.rows.some((row) => typeof row[column] === 'string' || typeof row[column] === 'boolean'))
  if (dimensions.some((field) => !table.columns.includes(field) || field === options.timeColumn || field === options.valueColumn)) throw new Error('Проверьте столбцы группировки')
  let result = filtered
  if (options.frequency !== 'original') {
    const methods = options.aggregations ?? { [options.valueColumn]: options.aggregation }
    const fields = Object.keys(methods)
    if (!fields.length || fields.some((field) => !table.columns.includes(field) || dimensions.includes(field) || field === options.timeColumn)) throw new Error('Выберите показатели для агрегации')
    if (sourceFrequency && periodsPerYear[options.frequency] > periodsPerYear[sourceFrequency]) throw new Error('Выберите более крупный период. Для добавления дат используйте заполнение пропусков')
    const columns = [options.timeColumn, ...dimensions, ...fields]
    const buckets = new Map<string, { date: Date; template: DataRow; values: Record<string, number[]> }>()
    const sorted = [...filtered.rows].sort((a, b) => (a[options.timeColumn] as Date).getTime() - (b[options.timeColumn] as Date).getTime())
    sorted.forEach((row) => {
      const date = bucketDate(row[options.timeColumn] as Date, options.frequency as Exclude<TimeFrequency, 'irregular'>)
      const key = JSON.stringify([groupKey(row, dimensions), date.getTime()])
      const entry = buckets.get(key) ?? { date, template: row, values: Object.fromEntries(fields.map((field) => [field, []])) }
      fields.forEach((field) => { const value = row[field]; if (typeof value === 'number' && Number.isFinite(value)) entry.values[field].push(value) })
      buckets.set(key, entry)
    })
    const rows = [...buckets.values()].map(({ date, template, values }) => Object.fromEntries(columns.map((field) => [field, field === options.timeColumn ? date : dimensions.includes(field) ? template[field] : aggregate(values[field], methods[field])])))
      .sort((a, b) => groupKey(a, dimensions).localeCompare(groupKey(b, dimensions)) || (a[options.timeColumn] as Date).getTime() - (b[options.timeColumn] as Date).getTime())
    result = { name: table.name, columns, rows, rawRows: rows.map((row) => ({ ...row })), timeProfiles: { [options.timeColumn]: { frequency: options.frequency, label: labels[options.frequency], confidence: 100, source: 'intervals' } } }
  }
  if (options.units === 'level') return result
  const frequency = targetFrequency!
  const outputColumn = options.outputColumn ?? options.valueColumn
  const groups = new Map<string, number[]>()
  result.rows.forEach((row, index) => { const key = groupKey(row, dimensions); const group = groups.get(key) ?? []; group.push(index); groups.set(key, group) })
  const derived: Array<number | null> = Array(result.rows.length).fill(null)
  groups.forEach((indices) => {
    const byTime = new Map<number, number | null>()
    const businessDays = frequency === 'daily' && indices.every((index) => ![0, 6].includes((result.rows[index][options.timeColumn] as Date).getDay()))
    indices.forEach((index) => {
      const date = bucketDate(result.rows[index][options.timeColumn] as Date, frequency).getTime()
      if (byTime.has(date)) throw new Error('В одном ряду есть повторяющиеся периоды. Уточните группировку или объедините наблюдения')
      const value = result.rows[index][options.valueColumn]
      byTime.set(date, typeof value === 'number' && Number.isFinite(value) ? value : null)
    })
    const indexTime = parseInputDate(options.indexDate)
    const base = indexTime == null ? undefined : byTime.get(bucketDate(new Date(indexTime), frequency).getTime())
    if (options.units === 'index' && (base == null || base === 0)) throw new Error('На базовую дату в каждом ряду нужно непустое ненулевое значение')
    indices.forEach((index) => {
      const date = bucketDate(result.rows[index][options.timeColumn] as Date, frequency)
      const value = byTime.get(date.getTime())!
      const previous = byTime.get(addPeriod(date, frequency, businessDays, -1).getTime())
      // Weekly year comparisons use the corresponding week 52 weeks earlier.
      const yearDate = frequency === 'weekly' ? new Date(date.getFullYear(), date.getMonth(), date.getDate() - 364) : new Date(date.getFullYear() - 1, date.getMonth(), Math.min(date.getDate(), new Date(date.getFullYear() - 1, date.getMonth() + 1, 0).getDate()))
      const previousYear = byTime.get(yearDate.getTime())
      const lag = periodsPerYear[frequency]
      let calculated: number | null = value
      if (value == null) calculated = null
      else if (options.units === 'change') calculated = previous == null ? null : value - previous
      else if (options.units === 'change-year') calculated = previousYear == null ? null : value - previousYear
      else if (options.units === 'percent-change') calculated = previous == null || previous === 0 ? null : (value / previous - 1) * 100
      else if (options.units === 'percent-year') calculated = previousYear == null || previousYear === 0 ? null : (value / previousYear - 1) * 100
      else if (options.units === 'annual-rate') calculated = previous == null || previous <= 0 || value <= 0 ? null : (Math.pow(value / previous, lag) - 1) * 100
      else if (options.units === 'continuous-rate') calculated = previous == null || previous <= 0 || value <= 0 ? null : Math.log(value / previous) * 100
      else if (options.units === 'continuous-annual-rate') calculated = previous == null || previous <= 0 || value <= 0 ? null : Math.log(value / previous) * lag * 100
      else if (options.units === 'log') calculated = value > 0 ? Math.log(value) : null
      else if (options.units === 'index') calculated = value / base! * 100
      derived[index] = calculated != null && Number.isFinite(calculated) ? calculated : null
    })
  })
  return {
    ...result,
    columns: options.outputColumn ? [...result.columns, outputColumn] : result.columns,
    rows: result.rows.map((row, index) => ({ ...row, [outputColumn]: derived[index] })),
    rawRows: (result.rawRows ?? result.rows).map((row, index) => ({ ...row, [outputColumn]: derived[index] })),
    normalizations: Object.fromEntries(Object.entries(result.normalizations ?? {}).filter(([field]) => field !== outputColumn)),
    observationFlags: Object.fromEntries(Object.entries(result.observationFlags ?? {}).filter(([field]) => field !== outputColumn)),
    imputedCells: Object.fromEntries(Object.entries(result.imputedCells ?? {}).filter(([field]) => field !== outputColumn)),
  }
}
