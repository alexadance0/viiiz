import { z } from 'zod'
import { readTable } from './formats'
import { tableInput } from './roles'

export const analysisInput = {
  table: tableInput.describe('Original wide table with one row per observation. Preserve missing values as null. Use year for years and date for periods.'),
  x: z.string().optional().describe('Time, category or numeric coordinate. Defaults to first column.'),
  y: z.array(z.string()).min(1).max(20).optional().describe('Comparable numeric measures, excluding identifiers. Defaults to numeric columns except X.'),
  unit: z.string().trim().max(24).optional().describe('Common unit, e.g. % for percentages in 0–100 units. Never rescale.'),
  parts: z.boolean().optional().describe('True only for mutually exclusive, exhaustive parts of the same total, never for independent percentages.'),
}
type Input = z.infer<z.ZodObject<typeof analysisInput>>
const round = (n: number) => Number(n.toPrecision(12))
const fmt = (n: number) => round(n).toLocaleString('ru-RU', { maximumSignificantDigits: 12 })
const kinds = {
  line: 'Линии', bar: 'Столбцы', 'horizontal-bar': 'Горизонтальные столбцы',
  'dot-plot': 'Точки по категориям', scatter: 'Диаграмма рассеяния', histogram: 'Гистограмма',
  boxplot: 'Ящик с усами', 'normalized-stacked-area': 'Области до 100%',
  'normalized-stacked-bar': 'Столбцы до 100%', composition: 'Отдельные панели',
}

export function analyzeData(input: Input) {
  const x = input.x ?? input.table.columns[0].name
  const { table, types, units } = readTable('Анализ', input.table, x)
  if (!table.columns.includes(x)) throw Error('Unknown X column')
  const y = input.y ?? table.columns.filter(k => k !== x && types[k] === 'number')
  if (!y.length || y.length > 20 || new Set(y).size !== y.length || y.some(k => k === x || !table.columns.includes(k) || types[k] !== 'number'))
    throw Error('Choose 1–20 distinct numeric measures other than X. Exclude IDs and empty columns.')
  const labels = new Set(y.map(k => units.get(k) || (k.includes('%') ? '%' : input.unit || '')))
  if (labels.size > 1 || (input.unit && !labels.has(input.unit))) throw Error('Select comparable measures in the same unit or analyze separately.')
  const unit = [...labels][0]
  const percent = unit === '%'
  const value = (n: number) => fmt(n) + (unit && !percent ? ' ' : '') + unit
  const temporal = types[x] === 'date'
  const numeric = types[x] === 'number'
  const rows = table.rows.map((row,i) => ({ row, index:i+1, label:String(input.table.rows[i][table.columns.indexOf(x)]),
    key:row[x] instanceof Date ? row[x].getTime() : row[x] }))
  const missingX = rows.filter(r => r.key == null || r.key === '').length
  const duplicateX = new Set(rows.map(r => r.key)).size !== rows.length
  const timeline = temporal && !missingX && !duplicateX && rows.length > 1
  if (timeline) rows.sort((a,b) => Number(a.key)-Number(b.key))
  const warnings: string[] = []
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
  const checkTotal = many && (percent || input.parts)
  const totals = checkTotal ? rows.flatMap(({row,label}) => y.every(k=>typeof row[k]==='number')
    ? [{at:label,total:round(y.reduce((n,k)=>n+Number(row[k]),0))}] : []) : []
  const invalid = totals.filter(t => percent ? Math.abs(t.total-100)>0.000001 : t.total<=0)
  const negative = series.some(s => s.min.value<0)
  const whole = Boolean(input.parts && many && !negative && !missing && !invalid.length && !missingX && !duplicateX)
  if (invalid.length && percent) {
    const worst = invalid.reduce((a,b)=>Math.abs(a.total-100)>Math.abs(b.total-100)?a:b)
    warnings.push('Сумма отличается от 100% в ' + invalid.length + ' строках из ' + totals.length + '. Например, ' + worst.at + ' — ' + value(worst.total) + '. Не нормировать без проверки состава.')
  }
  if (input.parts && (negative || (!percent && invalid.length))) warnings.push('Проверьте отрицательные значения и неположительные суммы перед расчётом долей.')
  const choices: {title:string; detail:string; series?:string; charts:{kind:string;label:string}[]}[] = []
  const add = (title:string,detail:string,options:(keyof typeof kinds)[],focus?:string) =>
    choices.push({title,detail,series:focus,charts:options.filter(kind=>kind!=='composition'||y.length<=12).map(kind=>({kind,label:kinds[kind]}))})
  const main = series[0]
  if (timeline) {
    const leader = many && !missing ? series.find(s=>rows.every(({row})=>y.every(k=>k===s.name || Number(row[s.name])>Number(row[k])))) : undefined
    const distance = (s:typeof main) => s.last ? Math.max(s.max.value-s.last.value,s.last.value-s.min.value) : 0
    const movement = series.filter(s=>distance(s)>0).sort((a,b)=>distance(b)-distance(a))
    const peak = leader || movement[0] || main
    if (leader) add('Лидер за весь период — ' + leader.name, 'Первое место во всех наблюдениях. Максимум — ' + value(leader.max.value) + ' (' + leader.max.at + ').',['line','composition'],leader.name)
    const change = movement.find(s=>s!==leader)
    if (change) {
      const falling = change.max.value-change.last!.value > change.last!.value-change.min.value
      const start = falling ? change.max : change.min
      const end = change.last!
      const diff = end.value-start.value
      add(change.name + (falling?' · снижение от максимума':' · рост от минимума'),
        start.at + ' — ' + value(start.value) + ', ' + end.at + ' — ' + value(end.value) +
        (percent ? ' (' + (diff>0?'+':'') + fmt(diff) + ' п. п.)' : ''),many?['line','composition']:['line','bar'],change.name)
    }
    const record = series.find(s=>s!==leader && s!==change && !s.missing && s.max.i===rows.length-1)
    if (record) add('Новый максимум · '+record.name, record.max.at+' — '+value(record.max.value),['line','composition'],record.name)
    if (!leader && peak!==change && peak.count>1 && peak.max.value!==peak.min.value && peak.max.i!==peak.first?.i && peak.max.i!==peak.last?.i)
      add('Максимум · '+peak.name, peak.max.at+' — '+value(peak.max.value),many?['line','composition']:['line','bar'],peak.name)
    add(many?'Динамика всех рядов':'Весь период', rows[0].label+'–'+rows[rows.length-1].label+' · без выделения отдельных значений',
      many ? (y.length>5?['composition','line']:['line','composition']):['line','bar'])
  } else if (numeric || missingX || duplicateX) {
    if (numeric && !missingX) add('Связь показателей', x+' и '+main.name+' · одна точка на наблюдение',['scatter'],main.name)
    add('Распределение · '+main.name,'Диапазон от '+value(main.min.value)+' до '+value(main.max.value),['histogram','boxplot'],main.name)
  } else {
    add('Сравнить категории',x+' · '+y.join(', '),many?['horizontal-bar','composition']:['horizontal-bar','dot-plot'])
    if(main.max.value!==main.min.value) add('Выделить максимум · '+main.name,main.max.at+' — '+value(main.max.value),['horizontal-bar','bar'],main.name)
  }
  if (whole && !numeric) add('Состав целого','Сравнить доли всех компонентов',timeline?['normalized-stacked-area','normalized-stacked-bar']:['normalized-stacked-bar'])
  return {x,y,unit,rows:rows.length,timeline,series,warnings,whole,invalidTotals:invalid.slice(0,5),choices}
}
