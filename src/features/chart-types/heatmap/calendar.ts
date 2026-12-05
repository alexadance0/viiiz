import { aggregate, type PreparedChartData } from '../../../core/chartData'
import { parseDateValue } from '../../../core/normalization'
import type { ChartConfig, DataTable, DataValue } from '../../../core/types'

export const calendarDayMs = 86_400_000
const dayLabel = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' })
const monthYearLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function calendarDateLabel(time: number, layout: ChartConfig['calendarHeatmapLayout']) {
  const format = layout === 'month-years' ? monthYearLabel : dayLabel
  return format.format(time)
}

export const calendarYearStart = (year: number) => {
  const date = new Date(0)
  date.setUTCFullYear(year, 0, 1)
  return date.getTime()
}
export const calendarWeekday = (time: number) => (new Date(time).getUTCDay() + 6) % 7

export function calendarDay(value: DataValue, layout?: ChartConfig['calendarHeatmapLayout']): number | undefined {
  const parsed = parseDateValue(value)
  if (!parsed) return
  const isDay = value instanceof Date || /DD|\bD\b|ISO 8601/.test(parsed.format)
  const isMonth = ['YYYY-MM', 'YYYY-MNN', 'MM.YYYY'].includes(parsed.format)
  if (!isDay && !(layout === 'month-years' && isMonth)) return
  const date = parsed.value
  // Imported dates use the local calendar. Use UTC for day arithmetic across DST.
  const day = new Date(0)
  day.setUTCFullYear(date.getFullYear(), date.getMonth(), layout === 'month-years' ? 1 : date.getDate())
  return day.getTime()
}

export function resolveCalendarLayout(table: DataTable, dateField: string, valueField: string, layout: NonNullable<ChartConfig['calendarHeatmapLayout']> = 'weeks') {
  if (layout === 'month-years') return layout
  const rows = table.rows.filter((row) => typeof row[valueField] === 'number' && Number.isFinite(row[valueField]))
  return !rows.some((row) => calendarDay(row[dateField]) != null) && rows.some((row) => calendarDay(row[dateField], 'month-years') != null)
    ? 'month-years'
    : layout
}

export function prepareCalendarData(table: DataTable, config: ChartConfig): PreparedChartData {
  const field = config.yFields[0] ?? config.yField
  const values = new Map<number, number[]>()
  const years = new Set<number>()
  for (const row of table.rows) {
    const day = calendarDay(row[config.xField], config.calendarHeatmapLayout)
    if (day == null) continue
    years.add(new Date(day).getUTCFullYear())
    const value = row[field]
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    const bucket = values.get(day)
    if (bucket) bucket.push(value)
    else values.set(day, [value])
  }
  const categories: number[] = []
  for (const year of [...years].sort((a, b) => a - b)) {
    const start = calendarYearStart(year)
    if (config.calendarHeatmapLayout === 'month-years') {
      const date = new Date(start)
      for (let month = 0; month < 12; month++) categories.push(date.setUTCMonth(month))
    } else {
      const end = calendarYearStart(year + 1)
      for (let day = start; day < end; day += calendarDayMs) categories.push(day)
    }
  }
  return { categories, series: [{ name: field, data: categories.map((day) => aggregate(values.get(day) ?? [], config.aggregation === 'none' ? 'average' : config.aggregation)) }] }
}
