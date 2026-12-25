// Legacy regression fixture only. Never import into the MCP server.
import { z } from 'zod'
import { readTable } from '../formats'
import { tableInput } from '../roles'

export const analysisInput = {
  table: tableInput.describe('Original wide table with one row per observation. Preserve missing values as null. Use year for years and date for periods.'),
  x: z.string().optional().describe('Time, category or numeric coordinate. Defaults to first column.'),
  y: z.array(z.string()).min(1).max(20).optional().describe('Comparable numeric measures, excluding identifiers. Defaults to numeric columns except X.'),
  unit: z.string().trim().max(24).optional().describe('Common unit, e.g. % for percentages in 0–100 units. Never rescale.'),
  units:z.record(z.string(),z.string().trim().min(1).max(40)).optional().describe('Unit per Y column, including denominators, e.g. Oil: USD/barrel, Gas: USD/MMBtu. Always supply when units differ.'),
  parts: z.boolean().optional().describe('True only for mutually exclusive, exhaustive parts of the same total, never for independent percentages.'),
}
type Input = z.infer<z.ZodObject<typeof analysisInput>>
const round = (n: number) => Number(n.toPrecision(12))
export function analyzeData(input: Input, excluded: string[] = []) {
  const x = input.x ?? input.table.columns[0].name
  const { table, types, units } = readTable('Анализ', input.table, x)
  if (!table.columns.includes(x)) throw Error('Unknown X column')
  const y = input.y ?? table.columns.filter(k => k !== x && !excluded.includes(k) && types[k] === 'number')
  if (!y.length || y.length > 20 || new Set(y).size !== y.length || y.some(k => k === x || !table.columns.includes(k) || types[k] !== 'number'))
    throw Error('Choose 1–20 distinct numeric measures other than X. Exclude IDs and empty columns.')
  const measureUnits=y.map(k=>{
    const stated=input.units?.[k]
    const parsed=units.get(k) || (k.includes('%')?'%':'')
    if(stated && parsed==='%' && stated!=='%')throw Error('Conflicting unit for '+k)
    return stated || parsed || input.unit || ''
  })
  const mixed=new Set(measureUnits).size>1
  if(input.unit && (mixed || measureUnits[0]!==input.unit))throw Error('Use individual units instead of a common unit.')
  const unit=mixed?'':measureUnits[0]
  const percent = unit === '%'
  const temporal = types[x] === 'date'
  const numeric = types[x] === 'number'
  const rows = table.rows.map((row,i) => ({ row, index:i+1, label:String(input.table.rows[i][table.columns.indexOf(x)]),
    key:row[x] instanceof Date ? row[x].getTime() : row[x] }))
  const missingX = rows.filter(r => r.key == null || r.key === '').length
  const duplicateX = new Set(rows.map(r => r.key)).size !== rows.length
  const timeline = temporal && !missingX && !duplicateX && rows.length > 1
  if (timeline) rows.sort((a,b) => Number(a.key)-Number(b.key))
  const warnings: string[] = []
  if(mixed)warnings.push('Единицы измерения различаются. Для исходных значений нужны отдельные шкалы.')
  if (missingX) warnings.push('Пропуски в столбце «' + x + '» — ' + missingX + '. Уточните их перед сравнением.')
  if (duplicateX && !numeric) warnings.push('Значения «' + x + '» повторяются. Проверьте группировку перед сравнением.')
  if (timeline && rows.some((r,i) => r.index !== i+1)) warnings.push('Для анализа даты отсортированы. При построении сохраните хронологию.')
  if (timeline && rows.every(r=>/^\d{4}$/.test(r.label)) && rows.some((r,i)=>i>0 && Number(r.label)>Number(rows[i-1].label)+1))
    warnings.push('В ряду есть пропущенные годы. Изменения рассчитаны между наблюдениями.')
  const series = y.map(name => {
    const points = rows.flatMap(({row,index,label},i) => {
      const v = row[name]
      return typeof v === 'number' ? [{value:v, at:label, row:index, i}] : []
    })
    if (!points.length) throw Error('No observations for ' + name)
    const min = points.reduce((a,b) => a.value <= b.value ? a : b)
    const max = points.reduce((a,b) => a.value >= b.value ? a : b)
    const first = points[0], last = points[points.length-1]
    const intervals = points.slice(1).flatMap((point,j) => point.i === points[j].i+1
      ? [{ from:points[j].at, to:point.at, delta:round(point.value-points[j].value) }] : [])
    const largestMove = intervals.reduce<typeof intervals[number] | undefined>((a,b) => !a || Math.abs(b.delta)>Math.abs(a.delta) ? b : a, undefined)
    return { name, missing:rows.length-points.length, min, max, count:points.length,
      ...(timeline && points.length>1 ? { first,last,delta:round(last.value-first.value),largestMove } : {}) }
  })
  const missing = series.reduce((n,s)=>n+s.missing,0)
  if (missing) warnings.push('Пропущено значений — ' + missing + '. Пропуски не заменены нулями.')
  const many = y.length > 1
  const checkTotal = !mixed && many && (percent || input.parts)
  const totals = checkTotal ? rows.flatMap(({row,label}) => y.every(k=>typeof row[k]==='number')
    ? [{at:label,total:round(y.reduce((n,k)=>n+Number(row[k]),0))}] : []) : []
  const invalid = totals.filter(t => percent ? Math.abs(t.total-100)>0.000001 : t.total<=0)
  const negative = series.some(s => s.min.value<0)
  const whole = Boolean(!mixed && input.parts && many && !negative && !missing && !invalid.length && !missingX && !duplicateX)
  if (invalid.length && percent) {
    warnings.push('Сумма долей отличается от 100% в ' + invalid.length + ' строках из ' + totals.length + '.')
  }
  if (input.parts && (negative || (!percent && invalid.length))) warnings.push('Проверьте отрицательные значения и неположительные суммы перед расчётом долей.')
  const yearly=timeline && rows.every(r=>/^\d{4}$/.test(r.label))
  const labelsX=rows.map(r=>r.label)
  const preview = { x: rows.map((r,i)=>typeof r.key==='number' ? r.key : i),
    series: y.map(name=>({name,values:rows.map(({row})=>typeof row[name]==='number'?row[name]:null)})), timeline }
  return {preview,x,y,unit,mixed,measureUnits,yearly,observations:rows.length*y.length-missing,rows:rows.length,timeline,series,warnings,whole,invalidTotals:invalid.slice(0,5),numeric,missingX,duplicateX,labelsX}
}
