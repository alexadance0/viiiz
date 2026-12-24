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
  dumbbell:'Гантельная диаграмма', slope:'Диаграмма наклонов', 'arrow-plot':'Диаграмма со стрелками',
  line: 'Линии', bar: 'Столбцы', 'horizontal-bar': 'Горизонтальные столбцы',
  'dot-plot': 'Точки по категориям', scatter: 'Диаграмма рассеяния', histogram: 'Гистограмма',
  boxplot: 'Ящик с усами', 'normalized-stacked-area': 'Области до 100%',
  'normalized-stacked-bar': 'Столбцы до 100%', composition: 'Отдельные панели',
}

export const proposal=z.strictObject({
  task:z.string().trim().min(1).max(85).optional().describe('Short user-facing task in Russian, e.g. Сравнить выручку компаний за последний год. Match intent and selected columns. No numbers, claims or chart names.'),
  intent:z.enum(['trend','leader','peak','change','latest','delta','parts','relationship','distribution','comparison']),
  series:z.string().max(100).optional().describe('Exact measure name for peak or change.'),
})
export const proposalsInput=z.array(proposal).min(1).max(4).optional().describe('Propose distinct analytical tasks in priority order. First supported task is recommended. latest ranks the final date, delta compares end minus start, change highlights a rise or fall from an extreme. Omit if unclear. Never infer parts without confirmation.')
type Proposal=NonNullable<z.infer<typeof proposalsInput>>[number]
type Intent=Proposal['intent']

export function analyzeData(input: Input, proposals:Proposal[]=[]) {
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
    warnings.push('Сумма долей отличается от 100% в ' + invalid.length + ' строках из ' + totals.length + '.')
  }
  if (input.parts && (negative || (!percent && invalid.length))) warnings.push('Проверьте отрицательные значения и неположительные суммы перед расчётом долей.')
  type Choice = {
    intent: Intent; title:string; detail:string; series?:string; reason?:string
    charts:{kind:string;label:string}[]
    transform?: 'latest'|'delta'
  }
  const candidates:Choice[]=[]
  const add = (intent:Intent,title:string,detail:string,options:(keyof typeof kinds)[],reason:string,focus?:string,transform?:Choice['transform']) =>
    candidates.push({intent,title,detail,series:focus,reason:reason.replace(/\.\.$/,'.'),transform,
      charts:options.filter(kind=>kind!=='composition'||y.length<=12).map(kind=>({kind,label:kinds[kind]}))})
  const paired:(keyof typeof kinds)[]=['dumbbell','slope','bar','arrow-plot']
  const main=series[0]
  const span=rows[0].label+'–'+rows.at(-1)!.label
  const lines:(keyof typeof kinds)[]=many?['line','composition']:['line','bar']
  const requested=(intent:Intent)=>proposals.find(p=>p.intent===intent)?.series
  const gap=(n:number)=>percent?fmt(n)+' п. п.':value(n)
  const changeValue=(v:number)=>(v>0?'+':'')+gap(v)
  if (timeline && series.every(s=>s.count===1)) {
    add('comparison','Показать доступные значения',span,['bar'],'Для каждого ряда есть только одно наблюдение. Оценить динамику пока нельзя.')
  } else if (timeline) {
    const leader=many && !missing && series.find(s=>rows.every(({row})=>y.every(k=>k===s.name || Number(row[s.name])>Number(row[k]))))
    if(leader){
      const margin=Math.min(...rows.map(({row})=>Number(row[leader.name])-Math.max(...y.filter(k=>k!==leader.name).map(k=>Number(row[k])))))
      add('leader','Показать лидерство · '+leader.name,
        'Максимум за период — '+value(leader.max.value)+' ('+leader.max.at+')',lines,
        'Минимальный отрыв от второго места — '+gap(margin)+'.',leader.name)
    }
    const changes=series.flatMap(s=>{
      if(!s.last || s.last.i!==rows.length-1)return []
      const start=s.max.value-s.last.value>s.last.value-s.min.value?s.max:s.min
      const delta=round(s.last.value-start.value)
      return delta?[{s,start,end:s.last,delta}]:[]
    }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
    const focus=changes.find(c=>c.s.name===requested('change')) ?? changes.find(c=>c.s!==leader) ?? changes[0]
    if(focus && (rows.length>2 || !many || proposals.some(p=>p.intent==='change'))){
      const {s,start,end,delta}=focus
      add('change',(delta>0?'Показать рост':'Показать снижение')+' · '+s.name,
        value(start.value)+' → '+value(end.value)+' · '+start.at+'–'+end.at,lines,
        'От '+(delta>0?'минимума':'максимума')+' до конца периода изменение составило '+changeValue(delta)+'.',s.name)
    }
    const peak=series.filter(s=>s.first && s.last && s.max.i>s.first.i && s.max.i<s.last.i && s.max.value>s.first.value && s.max.value>s.last.value)
      .sort((a,b)=>(b.max.value-b.min.value)-(a.max.value-a.min.value))
    const top=peak.find(s=>s.name===requested('peak'))??peak[0]
    if(top && (top!==leader || proposals.some(p=>p.intent==='peak'))) add('peak','Выделить пик · '+top.name,
      top.max.at+' — '+value(top.max.value),lines,'После максимума значение снизилось до '+value(top.last!.value)+' ('+top.last!.at+').',top.name)
    if(many && series.every(s=>s.last?.i===rows.length-1)){
      const ranked=series.slice().sort((a,b)=>b.last!.value-a.last!.value)
      const best=ranked[0].last!, next=ranked[1].last!
      add('latest','Сравнить результаты за '+best.at,ranked[0].name+' и '+ranked[1].name+' — '+value(best.value)+' и '+value(next.value),
        ['horizontal-bar','dot-plot'],best.value===next.value?'Максимум делят несколько рядов.':'Разрыв между первым и вторым местом — '+gap(best.value-next.value)+'.',undefined,'latest')
      if(series.every(s=>s.first?.i===0) && (series.some(s=>s.delta) || proposals.some(p=>p.intent==='delta'))){
        const largest=series.slice().sort((a,b)=>Math.abs(b.delta!)-Math.abs(a.delta!))[0]
        add('delta','Сравнить изменения за '+span,largest.name+' · '+changeValue(largest.delta!),
          paired,'Разница между началом и концом показывает масштаб изменений у каждого ряда.',undefined,'delta')
      }
    }
    add('trend',many?'Сравнить динамику всех рядов':'Показать динамику · '+main.name,
      many?span:main.first?value(main.first.value)+' → '+value(main.last!.value)+' · '+main.first.at+'–'+main.last!.at:span,
      many && y.length>5?['composition','line']:lines,
      many?'На общей шкале можно сопоставить уровни и направление изменений.':'Виден весь путь между первым и последним наблюдением.')
  } else if (numeric || missingX || duplicateX) {
    if(numeric && !missingX && main.count>1) add('relationship','Проверить связь показателей',x+' и '+main.name,['scatter'],
      'Каждая точка показывает пару значений из одной строки.',main.name)
    add('distribution','Показать распределение · '+main.name,'От '+value(main.min.value)+' до '+value(main.max.value),
      ['histogram','boxplot'],'Можно увидеть, где сосредоточены наблюдения.',main.name)
  } else {
    if(y.length===2 && !missing && (y.every(name=>/^\d{4}$/.test(name)) || proposals.some(p=>p.intent==='delta'))){
      add('delta','Сравнить изменения по категориям',y.join(' → '),paired,
        'Для каждой категории есть оба значения.',undefined,'delta')
    }
    add('comparison','Сравнить категории · '+x,many?y.join(', '):main.name+' · от '+value(main.min.value)+' до '+value(main.max.value),
      many?['horizontal-bar','composition']:['horizontal-bar','dot-plot'],'Общая шкала помогает оценить разницу между категориями.')
    const s=series.find(s=>s.name===requested('peak'))??main
    if(s.max.value!==s.min.value) add('peak','Выделить максимум · '+s.name,s.max.at+' — '+value(s.max.value),
      ['horizontal-bar','bar'],'Будет видно, как максимум соотносится с остальными значениями.',s.name)
  }
  if(whole && !numeric) add('parts',timeline?'Показать динамику долей':'Сравнить состав по категориям',
    timeline?span:x,timeline?['normalized-stacked-area','normalized-stacked-bar']:['normalized-stacked-bar'],
    'Доли можно сравнить даже при разных общих объёмах.')
  const find=(intent:Intent)=>candidates.find(c=>c.intent===intent)
  // The model supplies context and order. The server owns eligibility,
  // calculations and the explanation, including when a proposal is invalid.
  const proposed:Choice[]=[]
  for(const proposal of proposals){
    const c=find(proposal.intent)
    if(!c || proposed.includes(c) || (proposal.series && proposal.series!==c.series)) continue
    if(proposal.task)c.title=proposal.task
    proposed.push(c)
  }
  const recommended=proposed[0] ?? find('parts') ?? find('leader') ??
    (timeline && !many ? find('peak') : undefined) ?? candidates[0]
  const choices=[...new Set([recommended,...proposed,find('trend'),find('parts'),percent && !whole?find('change'):find('delta'),find('latest'),...candidates]
    .filter((c):c is Choice=>!!c))].slice(0,4)
  for(const choice of choices) if(choice!==recommended) delete choice.reason
  const yearly=timeline && rows.every(r=>/^\d{4}$/.test(r.label))
  // Only the widget needs these series. Keep chronological spacing and missing cells.
  const preview = { x: rows.map((r,i)=>typeof r.key==='number' ? r.key : i),
    series: y.map(name=>({name,values:rows.map(r=>r.row[name])})), timeline }
  return {preview,x,y,unit,yearly,observations:rows.length*y.length-missing,rows:rows.length,timeline,series,warnings,whole,invalidTotals:invalid.slice(0,5),choices}
}
