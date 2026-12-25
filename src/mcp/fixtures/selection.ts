// Legacy regression fixture only. Never import into the MCP server.
import { z } from 'zod'
import type { ChartKind } from '../../core/types'
import { findMapRegion, isMapChart, mapPresetForKind } from '../../features/chart-types/map/catalog'
import { readTable } from '../formats'
import { createKinds } from '../settings'
import { rolesInput, type Roles, type TableInput } from '../roles'
import type { analyzeData } from './analysis'
import { getChartPlugin } from '../../core/chartRegistry'
import { createChartFile } from '../chart'

export const selectionInput={
  sourceMode:z.enum(['user','research']).optional().describe('research for externally found data. Verify comparability and carry sources into the final project.'),
  sources:z.array(z.string().trim().min(1).max(400)).max(8).optional().describe('Verified sources, dates and units for research. Do not invent.'),
  context:z.enum(['prices','continuous','steps','volume','seasonality','ranking','contributions','categoryShares','matrix','pairedGroups','dualScale','flow','intervals','daily','trajectory','geography','hierarchy','samples']).optional()
    .describe('Only use supported semantics. prices for energy prices, steps for discrete levels, contributions for additive signed changes, categoryShares for disjoint complete nonnegative categories in ONE column, pairedGroups for mirrored groups.'),
  fields:rolesInput.optional().describe('Additional verified bindings: target for flows, size for bubbles, order for trajectories, lower/upper or intervals for bounds, group for samples, width for Marimekko, subcategory for treemap. Exclude these from y.'),
}
type Facts=ReturnType<typeof analyzeData>
type Context=z.infer<z.ZodObject<typeof selectionInput>>
type Option={kind:ChartKind;title:string;detail:string;reason:string;roles:Roles;priority:number}

// The ordinary chooser handles transforms and accents. All other families
// need a specific data shape or meaning. New editor kinds require a policy.
const standard=['bar','horizontal-bar','normalized-stacked-bar','normalized-stacked-area','line','indexed-line','dumbbell','slope','arrow-plot','dot-plot','scatter','histogram','boxplot'] as const
const special={
  'horizontal-lollipop':'Сравнить значения по категориям с длинными названиями',
  lollipop:'Сопоставить значения по положению точек',
  'stacked-bar':'Сравнить суммы и вклад компонентов',
  'horizontal-stacked-bar':'Сопоставить суммы по категориям и их состав',
  'horizontal-normalized-stacked-bar':'Сравнить доли по категориям на общей шкале',
  waterfall:'Разобрать вклад отдельных изменений в результат',
  butterfly:'Сравнить две группы по одним категориям',
  spline:'Проследить плавную динамику непрерывных измерений',
  'step-line':'Показать уровни, которые меняются скачками',
  'seasonal-line':'Сравнить одни и те же месяцы разных лет',
  bump:'Проследить смену мест в рейтинге',
  'dual-axis':'Сопоставить два показателя с разными шкалами',
  'moving-average-line':'Сопоставить исходную динамику со скользящим средним',
  'moving-average-scatter':'Показать наблюдения и сглаженную динамику',
  'range-line':'Показать коридор между нижней и верхней границами',
  'step-range-line':'Показать ступенчатые изменения диапазона',
  'confidence-line':'Сопоставить оценку с интервалом неопределённости',
  'stream-graph':'Проследить вклад компонентов в общий поток',
  area:'Показать объём по периодам от нулевой базы',
  'stacked-area':'Проследить общий объём и его состав',
  'connected-scatter':'Проследить траекторию двух показателей в заданном порядке',
  bubble:'Сопоставить два показателя с третьим по размеру точек',
  violinplot:'Сравнить форму распределений',
  raincloud:'Сопоставить плотность, медиану и отдельные наблюдения',
  'kde-plot':'Оценить плотность распределения непрерывной величины',
  ridgeline:'Сравнить плотности в нескольких группах',
  beeswarm:'Рассмотреть отдельные наблюдения без наложений',
  'strip-plot':'Показать каждое наблюдение вдоль шкалы',
  'jitter-plot':'Развести точки с повторяющимися значениями',
  'counts-plot':'Сравнить частоты повторяющихся значений',
  'barcode-plot':'Показать скопления значений на одной оси',
  'calendar-heatmap':'Выявить закономерности по дням календаря',
  heatmap:'Сравнить интенсивность по строкам и столбцам',
  pie:'Сопоставить несколько частей одного целого',
  donut:'Сравнить доли категорий в общем результате',
  waffle:'Показать доли в ячейках поля',
  treemap:'Показать структуру целого площадью прямоугольников',
  'map-russia':'Сравнить регионы России на карте','map-usa':'Сравнить штаты США на карте',
  'map-europe':'Сравнить страны Европы на карте','map-world':'Сопоставить страны мира на карте',
  'tilemap-russia':'Дать регионам России одинаковую площадь','tilemap-usa':'Сравнить штаты на равных плитках',
  'tilemap-europe':'Сравнить европейские страны на равных плитках','tilemap-world':'Сравнить страны без влияния их площади',
  sankey:'Показать направления и объёмы потоков',
  marimekko:'Сравнить доли групп с учётом их объёма',
  'marimekko-absolute':'Сопоставить значения по группам разной ширины',
} satisfies Record<Exclude<ChartKind,typeof standard[number]>,string>

export function specialists(f:Facts,table:TableInput,context:Context,goal?:string){
  const {x,y,rows,series,preview,timeline,mixed,whole,numeric,duplicateX,missingX,labelsX}=f
  const {context:meaning,fields:r={}}=context
  if(r.lower || r.upper || r.intervals){
    const bounds=r.intervals??[{main:undefined,lower:r.lower,upper:r.upper}]
    const {table:parsed}=readTable('Интервалы',table,x)
    for(const {main,lower,upper} of bounds){
      if(!lower||!upper||lower===upper||parsed.rows.some(row=>{
        const a=row[lower],b=row[upper],v=main?row[main]:a
        return typeof a!=='number'||typeof b!=='number'||typeof v!=='number'||a>v||v>b
      }))throw Error('Check numeric interval bounds and central estimates before plotting.')
    }
  }
  const one=y.length===1, categorical=!numeric&&!timeline&&!missingX&&!duplicateX
  const complete=series.every(s=>!s.missing)
  const nonnegative=series.every(s=>s.min.value>=0)
  const samples=goal==='distribution'||meaning==='samples'||(!goal && !r.size && !r.order && (numeric||duplicateX) && !r.target && !r.subcategory)
  const parts=meaning==='categoryShares' && categorical && one && complete && nonnegative &&
    series[0].max.value>0 && (f.unit!=='%' || Math.abs(preview.series[0].values.reduce<number>((sum,v)=>sum+Number(v),0)-100)<1e-6)
  const vals=(name:string)=>table.rows.map(row=>row[table.columns.findIndex(c=>c.name===name)])
  const distribution={y:[y[0]],...(r.group && {group:r.group})}
  const sizes=new Map<unknown,number>()
  if(r.group){
    for(const v of vals(r.group))sizes.set(v,(sizes.get(v)??0)+1)
  }
  const sampleSize=r.group?Math.min(...sizes.values()):series[0].count
  const distinct=new Set(preview.series[0].values.filter(v=>v!=null)).size
  const dates=timeline?preview.x.map(v=>new Date(v)): []
  const months=dates.map(d=>d.getUTCFullYear()*12+d.getUTCMonth())
  const regular=timeline && (months.every((v,i)=>!i||v-months[i-1]===months[1]-months[0] && v>months[i-1]) ||
    preview.x.every((v,i)=>!i||v-preview.x[i-1]===preview.x[1]-preview.x[0]))
  const maps=['russia','usa','europe','world'] as const
  const region=categorical && one && rows>1?maps.find(p=>{
    const matched=labelsX.map(v=>findMapRegion(p,v))
    return matched.every(Boolean)&&new Set(matched).size===rows
  }):undefined
  const result:Option[]=[]
  for(const kind of createKinds.options){
    if(!(kind in special))continue
    const detail=special[kind as keyof typeof special]
    const add=(when:unknown,priority:number,reason:string,roles:Roles={x,y})=>{
      if(when)result.push({kind,title:getChartPlugin(kind).label,detail,reason,roles,priority})
    }
    const trend=timeline && series.every(s=>s.count>=2) && (!goal||goal==='trend')
    const comparison=categorical && !goal && !mixed
    const structural=whole && (!goal||goal==='parts')
    if(isMapChart(kind)){
      add(!goal && (!meaning||meaning==='geography') && region===mapPresetForKind(kind),kind.startsWith('tile')?83:95,'Все названия сопоставлены с территориями карты.')
      continue
    }
    switch(kind){
      case 'sankey':add(!goal && r.target && r.target!==x && one && nonnegative && complete && !missingX && vals(r.target).every(Boolean),120,'Для потоков указаны источник, получатель и вес.',{x,y,target:r.target});break
      case 'treemap':add((!goal||goal==='parts') && (parts || (meaning==='hierarchy' && r.subcategory && one && nonnegative && complete)),r.subcategory?110:74,'Площади отражают положительные части целого.',{x,y,...(r.subcategory && {subcategory:r.subcategory})});break
      case 'pie':case 'donut':case 'waffle':add((!goal||goal==='parts') && parts && rows>=2 && rows<=6,kind==='pie'?85:kind==='donut'?60:70,'Категорий немного, и они составляют целое.');break
      case 'waterfall':add(comparison && one && meaning==='contributions' && complete,105,'Показатели складываются в общий итог.');break
      case 'butterfly':add(comparison && meaning==='pairedGroups' && y.length===2 && nonnegative,105,'У обеих групп совпадают категории.',{x,left:[y[0]],right:[y[1]]});break
      case 'lollipop':case 'horizontal-lollipop':add(comparison && one && rows>2 && (kind==='horizontal-lollipop'?rows>8||labelsX.some(s=>s.length>10):rows<=8 && labelsX.every(s=>s.length<=10)),40,'У каждой категории одно числовое значение.');break
      case 'horizontal-normalized-stacked-bar':add(structural && categorical,79,'Состав сопоставим при разных объёмах групп.');break
      case 'horizontal-stacked-bar':case 'stacked-bar':add(structural && f.unit!=='%' && (kind==='stacked-bar'||categorical),63,'Компоненты можно суммировать в исходных единицах.');break
      case 'stacked-area':case 'stream-graph':add(structural && timeline && rows>2 && f.unit!=='%' && (kind==='stacked-area'||y.length>=3),kind==='stacked-area'?76:42,'Компоненты одного целого наблюдаются во времени.');break
      case 'marimekko':case 'marimekko-absolute':add(structural && categorical && r.width && vals(r.width).every(v=>Number(v)>0),91,'Есть отдельная мера ширины групп.',{x,y,width:r.width});break
      case 'step-line':add(trend && !mixed && meaning==='steps',115,'Каждый уровень действует до следующего изменения.');break
      case 'spline':add(trend && !mixed && meaning==='continuous' && rows>=5 && complete,65,'Для непрерывных измерений есть последовательные наблюдения.');break
      case 'area':add(trend && meaning==='volume' && one && nonnegative,90,'Нулевая база отражает размер объёма.');break
      case 'moving-average-line':case 'moving-average-scatter':add(trend && one && complete && regular && rows>=10 && meaning!=='steps',kind==='moving-average-line'?74:48,'Регулярных наблюдений достаточно для сглаживания.');break
      case 'seasonal-line':add(trend && one && !f.yearly && months.length>=12 && months.at(-1)!-months[0]>=12 && new Set(months.map(m=>m%12)).size>=4 && months.some(m=>months.includes(m+12)),meaning==='seasonality'?110:68,'В разные годы есть наблюдения за одинаковые месяцы.');break
      case 'calendar-heatmap':add(trend && one && !f.yearly && rows>=7 && preview.x.some((v,i)=>i && v-preview.x[i-1]===86400000),meaning==='daily'?110:69,'Есть наблюдения за соседние дни.');break
      case 'bump':add(trend && !mixed && meaning==='ranking' && !one && complete,110,'Места участников можно сопоставить по датам.');break
      case 'dual-axis':add(trend && meaning==='dualScale' && y.length===2,87,'Две меры относятся к одним датам.',{x,left:[y[0]],right:[y[1]]});break
      case 'range-line':case 'step-range-line':add(trend && r.lower && r.upper && (kind==='range-line'||meaning==='steps'),110,'Для каждой даты заданы границы диапазона.',{x,lower:r.lower,upper:r.upper});break
      case 'confidence-line':add(trend && r.intervals,120,'Есть центральная оценка и её границы.',{x,intervals:r.intervals});break
      case 'heatmap':add(!goal && !mixed && !one && !duplicateX && !missingX && (meaning==='matrix'||y.length>=4 && !timeline),meaning==='matrix'?105:65,'Несколько сопоставимых показателей образуют матрицу.');break
      case 'bubble':add(numeric && !missingX && (!goal||goal==='relationship') && r.size && vals(r.size).every(v=>Number(v)>0),96,'Третья мера задаёт размер точки.',{x,y:[y[0]],size:r.size});break
      case 'connected-scatter':add(numeric && !missingX && (!goal||goal==='relationship') && r.order && new Set(vals(r.order)).size===rows,98,'Есть однозначный порядок наблюдений.',{x,y:[y[0]],order:r.order});break
      case 'strip-plot':case 'beeswarm':case 'barcode-plot':case 'jitter-plot':case 'counts-plot':{
        const repeated=distinct<series[0].count
        add(samples && sampleSize>=3 && (kind==='counts-plot'||kind==='jitter-plot'?repeated:kind==='barcode-plot'?rows>=30:rows<=200),kind==='counts-plot'?75:45,'Отдельные наблюдения доступны без агрегирования.',distribution)
        break
      }
      case 'violinplot':case 'raincloud':case 'kde-plot':case 'ridgeline':
        add(samples && sampleSize>=15 && distinct>=6 && (kind!=='ridgeline'||sizes.size>=2),kind==='ridgeline'?85:kind==='kde-plot'?67:60,'В выборке достаточно различных значений для оценки плотности.',distribution)
    }
  }
  return result
}

// Reuse the editor's renderer for specialized types. Only send projects for
// shortlisted candidates, outside model-visible content.
export function previewFile(table:TableInput,option:Option){
  const project=JSON.parse(createChartFile({table,kind:option.kind,title:option.title,roles:option.roles}))
  Object.assign(project.config,{canvasWidth:480,canvasHeight:228,showTitle:false,showLegend:false,showValues:false,
    showXAxisLabels:false,showYAxisLabels:false,showHorizontalGrid:false,showVerticalGrid:false})
  return JSON.stringify(project)
}
