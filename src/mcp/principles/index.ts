import { isAreaChart, isLineLikeChart } from '../../core/chartKinds'
import type { ChartKind, ChartConfig, DataTable } from '../../core/types'
import { principles, type Family } from './catalog'

export type Situation = {
  kind?: ChartKind | 'composition'
  goal?: string
  rows?: number
  series?: number
  focus?: boolean
  tinyShares?:boolean
  closeShares?: boolean
  longLabels?: boolean
  reference?: boolean
  comparison?: 'similarity'|'differences'
  panels?: boolean
  log?: boolean
}

export function familyOf({kind,goal}:Situation):Family|undefined {
  if(kind==='composition')return goal==='comparison'?'bars':'lines'
  if(kind==='pie'||kind==='donut')return 'circle'
  if(kind && isAreaChart(kind))return 'areas'
  if(kind && isLineLikeChart(kind))return 'lines'
  if(kind)return ['bar','horizontal-bar','stacked-bar','horizontal-stacked-bar','normalized-stacked-bar','horizontal-normalized-stacked-bar'].includes(kind)?'bars':undefined
  if(goal==='parts')return 'circle'
  if(goal==='ranking'||goal==='comparison'||goal==='change')return 'bars'
  if(goal==='trend')return 'lines'
}

// Additional collections may use their own namespace. Numeric shorthand is
// reserved for the AddTwo source, e.g. 19 and 'addtwo-19' are equivalent.
type Ref=number|string
const resolve=(id:Ref)=>typeof id==='number'?'addtwo-'+id:id
const byId=new Map(principles.map(p=>[p.id,p]))
export function lookupPrinciples(ids:string[]){
  return [...new Set(ids)].map(id=>{
    const rule=byId.get(id)
    if(!rule)throw Error('Unknown principle. Use an ID returned by plan_chart, e.g. addtwo-2.')
    return rule
  })
}

// Priorities are local to each task. Keep the complete cases out of routine replies.
export function relevant(s:Situation,limit=3){
  const family=familyOf(s)
  const {kind,rows=0,series=1,focus,panels,reference}=s
  const many=series>5
  const dense=rows>12
  const ids:(Ref|false|undefined)[]=[]
  switch(family){
    case 'circle':
      ids.push(4,s.tinyShares && 3,s.closeShares && 2,panels && 10,rows>5 && 3,reference && 12,kind==='donut' && 15,focus && 7,9,8,1)
      break
    case 'bars':
      ids.push(s.goal==='ranking' && 19,s.longLabels && 24,dense && 17,focus && 18,
        series>1 && kind!=='composition' && !kind?.includes('stacked') && 28,
        reference && 23,25,series===1 && 21,27,20)
      break
    case 'areas':
      ids.push(41,dense && 39,series>1 && 32,38)
      break
    case 'lines':
      ids.push(s.log && 29,(many||panels||kind==='composition') && 31,focus && 32,focus && series>1 && 36,
        reference && 40,dense && 35,dense && 39,series>1 && 37,34,30,38)
      break
  }
  return lookupPrinciples(ids.filter((id):id is Ref=>!!id).slice(0,limit).map(resolve))
}

export function hints(s:Situation,limit=3){
  return relevant(s,limit).map(({id,advice,exception,visual})=>({id,advice,exception,apply:visual?.apply}))
}

// A local editorial heuristic for close parts, not a validation tolerance.
// Ignore rounding noise and keep the original input unchanged.
export function closeShares(values:(number|null)[]){
  if(values.length<2 || values.some(v=>v==null||v<=0))return false
  const total=values.reduce<number>((sum,v)=>sum+Number(v),0)
  return total>0 && (Math.max(...values.map(Number))-Math.min(...values.map(Number)))/total<=0.05
}

// A small slice can disappear even in a short list. This only ranks
// suggestions, never aggregates or filters data or blocks explicit types.
export function tinyShares(values:(number|null)[]){
  if(values.length<3 || values.some(v=>v==null || v<0))return false
  const sum=values.reduce<number>((total,v)=>total+Number(v),0)
  return sum>0 && values.some(v=>Number(v)/sum<0.03)
}

export function choiceWeight(s:Situation){
  const {kind,closeShares:close,comparison,series=1,focus}=s
  if(s.tinyShares){
    if(kind==='horizontal-bar'||kind==='dot-plot')return 40
    if(kind==='pie'||kind==='donut')return -40
  }
  if(close){
    if(kind==='horizontal-bar'||kind==='dot-plot')return comparison==='similarity'?0:30
    if(kind==='pie'||kind==='donut')return comparison==='similarity'?20:-30
  }
  if(kind==='composition' && series>5 && !focus)return 12
  if(kind==='line' && series>5 && focus)return 12
  return 0
}

export function lineDetails(rows:number,series:number,width:number){
  const sparse=rows<=Math.min(12,Math.floor(width/65)) && series<=4
  return {showMarker:sparse,markerSize:8,lineWidth:series>4?3:4}
}

// Full cases are opt-in. The topic route also covers exceptions that are
// inappropriate as automatic defaults (e.g. dimensional illustrations).
export const topics={
  editorial:['dw-sign','bogachev-title','bogachev-gap','bogachev-note','dw-repeat','dw-text','dw-focus'],
  choice:[1,2,3,10,11,14,15,16,28,30,31,41],
  scale:[4,25,26,29,34,41],
  order:[5,6,19,30,39],
  labels:[9,17,21,24,35,37,39],
  emphasis:[7,8,18,32,36],
  geometry:[12,13,20,22,23,27,38,40],
  detail:[17,31,33,35,39],
}
export function topicCases(topic:keyof typeof topics,s:Situation){
  const family=familyOf(s)
  if(s.kind && !family)return []
  const rules=lookupPrinciples(topics[topic].map(resolve))
  const matching=rules.filter(p=>!family||p.family===family||(family==='areas'&&p.family==='lines'))
  if(s.kind==='donut' && topic==='choice')matching.sort((a,b)=>Number(b.id==='addtwo-15')-Number(a.id==='addtwo-15'))
  return matching.slice(0,5)
}

// Compare endpoint separation in estimated display pixels before suppressing
// the legend. The render pass still owns precise placement and collision checks.
export function separatedEnds(table:DataTable, x:string, fields:string[],
  config:Partial<ChartConfig>){
  if(config.yAxisScaleType==='log')return false
  let end=table.rows.at(-1)
  if(!end)return false
  if(table.rows.every(r=>r[x] instanceof Date)){
    end=table.rows.reduce((a,b)=>Number(a[x])>Number(b[x])?a:b)
  }
  const ends=fields.map(k=>Number(end[k])).sort((a,b)=>a-b)
  const values=table.rows.flatMap(r=>fields.map(k=>Number(r[k])))
  const span=(config.yAxisMax??Math.max(...values))-(config.yAxisMin??Math.min(...values))
  const height=Math.max(1,(config.canvasHeight??600)-180)
  return span>0 && ends.every((v,i)=>!i || (v-ends[i-1])*height/span >= (config.directLabelText?.size??16)*1.25)
}
