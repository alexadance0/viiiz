import { expect, it } from 'vitest'
import { initialDateFormat } from './DateFormatDialog'
import type { DataTable } from '../core/types'

const table = (values: Array<string | Date>, format?: string): DataTable => ({ name: 'Dates', columns: ['date'], rows: values.map((date) => ({ date })), normalizations: format ? { date: { kind: 'date', format, confidence: 100, converted: values.length, ambiguous: 0 } } : undefined })

it('uses an existing manual date mask unchanged', () => {
  const source = table(['2024::06::28'])
  source.dateRules = { date: { format: 'YYYY::MM::DD', twoDigitYearPivot: 30, invalid: 'keep' } }
  expect(initialDateFormat(source, 'date')).toBe('YYYY::MM::DD')
})
it('suggests a working input mask instead of a descriptive normalization label', () => {
  expect(initialDateFormat(table(['2024-06-28', '2024-07-31'], 'ISO 8601'), 'date')).toBe('YYYY-MM-DD')
  expect(initialDateFormat(table([new Date(2024, 5, 28)], 'Дата Excel/ISO'), 'date')).toBe('DD.MM.YYYY')
  expect(initialDateFormat(table(['31.12.49', '01.01.50', 'bad']), 'date')).toBe('DD.MM.YY')
})
it('respects an inferred date order for otherwise ambiguous strings', () => {
  expect(initialDateFormat(table(['01/02/2024', '03/04/2024'], 'DD/MM/YYYY'), 'date')).toBe('DD/MM/YYYY')
})
