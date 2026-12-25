import { it,expect } from 'vitest'
import { pickTypes } from './fixtures/typePicker'
import { prepareChart } from './fixtures/prepare'
import { tableInput } from './roles'
import { createKinds } from './settings'
import { parseProject } from '../features/projects/project'
import { getChartPlugin } from '../core/chartRegistry'

type Input=Parameters<typeof pickTypes>[0]
const data=(names:string[],rows:(string|number|null)[][])=>tableInput.parse({columns:names.map(name=>({name})),rows})
const list=(input:Input)=>pickTypes(input).structuredContent.choices.map(o=>o.kind)
const energy:Input={sourceMode:'research',sources:['Example'],context:'prices',goal:'trend',
  table:data(['Год','Газ','Нефть'],[[2024,4,80],[2022,2,100],[2023,3,90]]),units:{Газ:'USD/MMBtu',Нефть:'USD/bbl'}}
it('compares unlike prices only as indices or independent panels regardless of provenance',()=>{
  for(const sourceMode of ['research','user'] as const){
    const result=pickTypes({...energy,sourceMode,recommend:'normalized-stacked-area'}).structuredContent
    expect(result.choices.map(c=>c.kind)).toEqual(['indexed-line','composition'])
    expect(result.choices[0].detail).toContain('2022 = 100')
    expect(result.choices[0].accents[0].detail).toContain('С 100 до 200')
    expect(result.choices[1].accents).toEqual([])
    expect(result.independent).toBe(true)
    expect(result.sources).toEqual(['Example'])
  }
  expect(list({...energy,units:undefined})).toContain('line')
  const zero={...energy,goal:'trend' as const,table:data(['Год','Газ','Нефть'],[[2022,0,100],[2023,3,90]])}
  expect(list(zero)).toEqual(['composition'])
  expect(prepareChart(zero).create.composition?.sharedValueScale).toBe(false)
})
it('avoids shares for unrelated categories and accepts a single sample column',()=>{
  expect(list({table:data(['x','v'],[['a',10],['b',90]]),recommend:'pie'})).not.toContain('pie')
  expect(list({table:data(['v'],[[1],[2],[3],[4]])})).toContain('histogram')
})
const dates=data(['Год','a'],Array.from({length:24},(_,i)=>[2000+i,1+i]))
const multi=data(['Год','a','b','c'],[[2021,1,3,6],[2022,2,3,5],[2023,1,2,7]])
const cats=data(['x','a','b','w'],[['abc',1,3,3],['def',3,4,2],['ghi',2,1,4]])
const cat={table:cats,y:['a']}
const fixtures: [string,Input][]=[
  ['line bar moving-average-line moving-average-scatter spline',{table:dates,context:'continuous'}],
  ['area',{table:dates,context:'volume'}],['step-line',{table:dates,context:'steps'}],
  ['indexed-line bump',{table:multi,context:'ranking'}],
  ['dumbbell slope arrow-plot',{table:multi,goal:'endpoints'}],
  ['normalized-stacked-bar normalized-stacked-area stacked-bar stacked-area stream-graph',{table:multi,parts:true}],
  ['horizontal-bar dot-plot lollipop',{...cat}],
  ['horizontal-lollipop',{table:data(['x','a'],[['long long label',3],['b',4],['c',6]])}],
  ['pie donut waffle treemap',{...cat,context:'categoryShares'}],
  ['waterfall',{...cat,context:'contributions'}],
  ['heatmap',{table:cats,context:'matrix'}],
  ['butterfly',{table:cats,y:['a','b'],context:'pairedGroups'}],
  ['horizontal-stacked-bar horizontal-normalized-stacked-bar marimekko marimekko-absolute',{table:cats,parts:true,fields:{width:'w'}}],
  ['dual-axis',{table:multi,y:['a','b'],context:'dualScale'}],
  ['range-line step-range-line',{table:multi,fields:{lower:'a',upper:'c'},context:'steps'}],
  ['confidence-line',{table:multi,fields:{intervals:[{main:'b',lower:'a',upper:'c'}]}}],
  ['scatter connected-scatter bubble',{table:data(['x','y','size','order'],[[1,4,1,3],[2,5,4,2],[5,7,3,1]]),fields:{order:'order',size:'size'}}],
  ['sankey',{table:data(['x','target','v'],[['a','c',10],['b','c',5]]),fields:{target:'target'}}],
  ['seasonal-line',{table:data(['t','y'],Array.from({length:24},(_,i)=>[new Date(2020,i,10).toISOString().slice(0,10),i]))}],
  ['calendar-heatmap',{table:data(['t','y'],Array.from({length:14},(_,i)=>['2024-01-'+String(i+1).padStart(2,'0'),i]))}],
  ['histogram boxplot violinplot raincloud kde-plot ridgeline strip-plot beeswarm counts-plot jitter-plot barcode-plot',
    {table:data(['id','group','v'],Array.from({length:50},(_,i)=>['row'+i,i%2?'A':'B',i%11])),fields:{group:'group'},goal:'distribution'}],
  ...Object.entries({russia:['Москва','Татарстан'],usa:['Texas','California'],europe:['France','Germany'],world:['Brazil','Japan']})
    .map(([region,places]):[string,Input]=>['map-'+region+' tilemap-'+region,{table:data(['region','v'],places.map((v,i)=>[v,i+1]))}]),
]
it('rejects reversed bounds and avoids treating flows as samples',()=>{
  expect(()=>pickTypes({table:multi,fields:{lower:'c',upper:'a'}})).toThrow(/bounds/)
  expect(list({table:data(['from','to','amount'],[['a','b',3],['a','c',2],['a','d',4]]),fields:{target:'to'}})).toEqual(['sankey'])
})
it.each(createKinds.options)('can shortlist and prepare a valid example for %s',kind=>{
  const input=fixtures.find(([names])=>names.split(' ').includes(kind))?.[1]
  if(!input)throw Error('Missing fixture')
  const result=pickTypes({...input,recommend:kind})
  expect(result.structuredContent.choices[0].kind).toBe(kind)
  expect(result.structuredContent.choices.length).toBeLessThanOrEqual(4)
  const file=result._meta.preview.native[kind]
  if(file){
    const {table,config}=parseProject(file)
    expect(getChartPlugin(kind).validate(table,config).ok).toBe(true)
    expect(getChartPlugin(kind).compile(table,config)).toBeDefined()
  }
})
