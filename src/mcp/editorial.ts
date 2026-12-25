import type { ChartInput } from './chart'

export const calendarDay = (d:Date) =>
  [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')

export type DraftPeriod = ChartInput['period']
