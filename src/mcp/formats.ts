import { MONTHS, isPeriodColumnName, parseDateValue, parseLocalizedNumber } from '../core/normalization'
import { inferTimeProfile } from '../core/timeFrequency'
import type { ColumnType, DataTable, DataValue } from '../core/types'
import type { TableInput } from './roles'

function notation(value: DataValue) {
  const text = String(value).trim()
  const month = /^([а-яёa-z]+)\.?\s+(\d{4})$/i.exec(text)
  const number = month && MONTHS[month[1].toLowerCase()]
  if (month && typeof number === 'number') return month[2] + '-' + String(number).padStart(2, '0')
  const quarter = /^(I{1,3}|IV|[1-4])\s*кв(?:артал)?\.?\s+(\d{4})$/i.exec(text)
  if (quarter) return quarter[2] + '-Q' + (Number(quarter[1]) || ['I','II','III','IV'].indexOf(quarter[1].toUpperCase()) + 1)
  return text
}

const unitPattern = /%|‰|[₽$€£¥₸₹]|USD|EUR|GBP|RUB|руб(?:лей|ля)?\.?/i
function unitOf(value: DataValue) {
  const unit = String(value).match(unitPattern)?.[0]
  if (!unit) return ''
  return /руб|rub/i.test(unit) ? '₽' : unit.toUpperCase()
}

export function readTable(name: string, data: TableInput, x?: string) {
  const columns = data.columns.map(c => c.name)
  if (new Set(columns).size !== columns.length) throw Error('Column names must be different')
  const rawRows = data.rows.map((row, i) => {
    if (row.length !== columns.length) throw Error('Row ' + (i + 1) + ': expected ' + columns.length + ' cells')
    return Object.fromEntries(columns.map((key, j) => [key, row[j]]))
  })
  const table: DataTable = { name, columns, rows: rawRows.map(row => ({ ...row })), timeProfiles: {}, textColumns: [] }
  const types: Record<string, ColumnType> = {}
  const units = new Map<string,string>()
  for (const column of data.columns) {
    const field = column.name
    const values = rawRows.map(row => row[field])
    const present = values.filter(v => v != null)
    const strings = present.map(notation)
    const yearOnly = strings.length > 0 && strings.every(s => /^(?:YR)?[1-9]\d{3}$/i.test(s))
    const year = column.type === 'year' || yearOnly && (column.type === 'date' || isPeriodColumnName(field) || /^(дата|date|время|time)$/i.test(field)
      || x === field && /^(x|ось x|календарь|временной ряд)$/i.test(field) && strings.length >= 2 && strings.every(s => /^(?:18|19|20|21)\d\d$/.test(s)))
    if (column.type === 'year' && !yearOnly) throw Error(field + ': expected four-digit years')
    const parts = strings.map(s => /^(\d{1,2})[/-](\d{1,2})[/-]\d{4}$/.exec(s)).filter(m => m != null)
    const dmy = parts.some(m => Number(m[1]) > 12)
    const mdy = parts.some(m => Number(m[2]) > 12)
    const parse = (s: string) => {
      if (/^\d{4}-\d{2}-\d{2}T/.test(s) && !parseDateValue(s.slice(0, 10))) return null
      return parseDateValue(s, mdy && !s.includes('.') ? 'mdy' : 'dmy', 50, year)
    }
    let type = column.type
    if (type === 'auto') {
      const temporal = (x === field && !/код|артикул|^id$|code|sku/i.test(field)) || isPeriodColumnName(field) || /дата|date|месяц|квартал/i.test(field)
      const calendar = temporal && present.length && strings.every(s => !/^\d+$/.test(s) && parse(s))
      if (year || calendar) type = 'date'
      else if (temporal && strings.some(s => /^\d{4}-\d{2}(-\d{2})?$|^\d{1,2}[./]\d{1,2}[./]\d{4}$/.test(s))) throw Error(field + ': invalid or mixed dates. Use YYYY-MM-DD or explicit text for categories.')
      else if (present.length && present.every(v => typeof v === 'boolean')) type = 'boolean'
      else if (present.length && present.every(v => typeof v === 'number' || (field !== x && parseLocalizedNumber(v) && !/^0\d/.test(String(v))))) type = 'number'
      else type = 'text'
    }
    if (type === 'year') type = 'date'
    if (type === 'date' && (dmy && mdy || !dmy && !mdy && parts.some(m => m[1] !== m[2]))) throw Error(field + ': ambiguous date order. Confirm day/month with the source or user and send ISO YYYY-MM-DD.')
    if (type === 'text') table.textColumns!.push(field)
    if (type === 'number') {
      const distinct = new Set(present.map(unitOf).filter(Boolean))
      if (distinct.size > 1) throw Error(field + ': inconsistent units')
      if (distinct.size) units.set(field, [...distinct][0])
    }
    types[field] = type
    const converted = values.map((value, i) => {
      if (value == null) return null
      if (type === 'text') return String(value)
      if (type === 'boolean' && typeof value === 'boolean') return value
      if (type === 'date') {
        const date = parse(notation(value))
        if (date) return date.value
      }
      if (type === 'number') {
        if (typeof value === 'number') return value
        // Viiiz plots percentage points. Strip the unit before parsing to avoid division by 100.
        const text = String(value).trim()
        const match = unitPattern.exec(text)
        if (match && match.index !== 0 && match.index + match[0].length !== text.length) throw Error(field + ': misplaced unit')
        const clean = text.replace(unitPattern, '').trim()
        const plain = /^[−+-]?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?$/
        const grouped = /^[−+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^[−+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/
        const parsed = parseLocalizedNumber(clean.replace(/^\+/, ''))
        if ((plain.test(clean) || grouped.test(clean)) && parsed && !parsed.ambiguous) return parsed.value
      }
      throw Error(field + ', row ' + (i+1) + ': expected unambiguous ' + type)
    })
    if (type === 'date') {
      const profile = inferTimeProfile(values.map(v => v == null ? null : notation(v)), converted)
      if (profile) table.timeProfiles![field] = profile
    }
    converted.forEach((value,i) => {
      if (value !== values[i]) table.rawRows = rawRows
      table.rows[i][field] = value
    })
  }
  return { table, types, units }
}
