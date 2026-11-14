import type { DateLabelFormat, TimeFrequency } from './types'

const years: Array<[DateLabelFormat, string]> = [['year-full', 'Только годы: 2015, 2016'], ['year-first-full', "Только годы: 2015, '16"], ['year-short', "Только годы: '15, '16"]]
const halves: Array<[DateLabelFormat, string]> = [['half-only-ru', 'П1, П2'], ['half-year-ru', 'П1 2015'], ['year-half-ru', '2015 · П1'], ['half-only', 'H1, H2'], ['half-year-en', 'H1 2015'], ['year-half-en', '2015 H1']]
const quarters: Array<[DateLabelFormat, string]> = [['quarter-context-ru', 'Кварталы, год под первым'], ['quarter-only-ru', 'К1, К2'], ['quarter-year', 'К1 2015'], ['year-quarter', '2015 · К1'], ['quarter-context-en', 'Q1–Q4, год под первым'], ['quarter-only', 'Q1, Q2'], ['quarter-year-en', 'Q1 2015'], ['year-quarter-en', '2015 Q1']]
const months: Array<[DateLabelFormat, string]> = [['month-context-ru', 'Месяцы, год под первым'], ['month-full-ru', 'январь, февраль'], ['month-only-ru', 'янв., февр.'], ['month-year', 'январь 2015'], ['month-short-year', "янв. '15"], ['year-month-ru', '2015 янв.'], ['month-number', '01, 02'], ['month-number-year', '01.2015'], ['year-month', '2015-01'], ['month-context-en', 'Months, year under first'], ['month-only-en', 'Jan, Feb'], ['month-en-year', 'Jan 2015'], ['year-month-en', '2015 Jan']]
const weeks: Array<[DateLabelFormat, string]> = [['week-context-ru', 'Недели, год под первой'], ['week-only-ru', 'Нед. 1, Нед. 2'], ['week-year', 'Нед. 1 · 2015'], ['year-week-ru', '2015 · нед. 1'], ['week-context-en', 'W01–W53, год под первой'], ['week-only', 'W01, W02'], ['week-year-en', 'W01 2015'], ['year-week-en', '2015-W01']]
const days: Array<[DateLabelFormat, string]> = [['day-context-month-ru', 'Дни, месяц под первой датой'], ['day-month-year', '01.01.2015'], ['date-dmy-ru', '01 апр. 2015'], ['day-month', '01.04'], ['day-context-month-en', 'Days, month under first date'], ['date-dmy-slash', '01/04/2015'], ['date-mdy-slash', '04/01/2015'], ['iso', '2015-04-01'], ['date-dmy-en', '01 Apr 2015'], ['date-mdy-en', 'Apr 01, 2015']]
export const axisDateFormatsByFrequency: Record<TimeFrequency, Array<[DateLabelFormat, string]>> = {
  annual: years,
  semiannual: [...halves, ...years],
  quarterly: [...quarters, ...halves, ...years],
  monthly: [...months, ...quarters, ...halves, ...years],
  weekly: [...days, ...weeks, ...months, ...quarters, ...halves, ...years],
  daily: [...days, ...weeks, ...months, ...quarters, ...halves, ...years],
  irregular: [...days, ...weeks, ...months, ...quarters, ...halves, ...years],
}
export const axisDateFormats = [...new Map(Object.values(axisDateFormatsByFrequency).flat().map(([value, label]) => [value, [value, label] as const])).values()]
