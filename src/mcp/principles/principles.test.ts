import { expect,it } from 'vitest'
import { principles } from './catalog'
import { hints,lookupPrinciples,topicCases,topics } from './index'
import { tableInput } from '../roles'
import { pickTypes } from '../fixtures/typePicker'
import { designSkills } from '../skills'
import { createChartFile,type ChartInput } from '../chart'
import { parseProject } from '../../features/projects/project'
import generated from '../catalog.generated.json' with {type:'json'}

it('covers every article and verifies references against the editor catalog',()=>{
  const rules=principles.filter(r=>r.id.startsWith('addtwo-'))
  expect(rules.map(p=>p.id)).toEqual(Array.from({length:41},(_,i)=>'addtwo-'+(i+1)))
  expect(new Set(principles.map(p=>p.id)).size).toBe(principles.length)
  expect(new Set(rules.map(p=>p.source)).size).toBe(41)
  const reachable=new Set(Object.values(topics).flat())
  for(const p of rules){
    expect(reachable.has(Number(p.id.slice(7))),p.id).toBe(true)
    expect(new URL(p.source).hostname).toBe('www.addtwodigital.com')
    expect(p.source.split('/').pop()).toMatch(new RegExp('^rule-?'+p.id.slice(7)+'(-|$)'))
    for(const text of [p.advice,p.why,p.exception,p.example])expect(text.length).toBeGreaterThan(15)
    for(const key of p.settings)expect(generated.catalog).toHaveProperty(key)
    for(const kind of p.alternatives)expect(generated.charts).toHaveProperty(kind)
  }
  expect(()=>lookupPrinciples(['constructor'])).toThrow('Unknown principle')
})
it('sends bounded guidance, with full cases only on demand',()=>{
  expect(hints({kind:'scatter',goal:'trend'})).toEqual([])
  expect(hints({kind:'line',series:10,rows:100},2).map(p=>p.id)).toEqual(['addtwo-31','addtwo-35'])
  expect(topicCases('scale',{kind:'bar'}).map(p=>p.id)).toEqual(['addtwo-25','addtwo-26'])
  expect(designSkills('trend',undefined,{rows:400}).trend).toContain('addtwo-39')
  expect(designSkills('ranking').comparison).toContain('addtwo-19')
})
const table=tableInput.parse({columns:[{name:'Сеть'},{name:'Доля'}],rows:[['А',34],['Б',33],['В',33]]})
it('ranks the same close shares differently for parity and for precision',()=>{
  const input={table,context:'categoryShares' as const,goal:'parts' as const,unit:'%'}
  const diff=pickTypes({...input,comparison:'differences',recommend:'pie'}).structuredContent
  const parity=pickTypes({...input,comparison:'similarity'}).structuredContent
  expect(diff.choices[0].kind).toBe('horizontal-bar')
  expect(parity.choices[0].kind).toBe('pie')
  expect(parity.guidance[0].rules.map(r=>r.id)).toContain('addtwo-2')
  expect(pickTypes({...input,comparison:'similarity',table:{...table,rows:table.rows.slice(1)}}).structuredContent.choices.map(c=>c.kind)).not.toContain('pie')
})
it('preserves the option to see many lines in context when the user has a focus',()=>{
  const wide=tableInput.parse({columns:['Год','A','B','C','D','E','F'].map(name=>({name})),
    rows:[[2020,2,4,5,7,9,10],[2021,3,7,8,2,4,6],[2022,4,3,6,9,5,1]]})
  expect(pickTypes({table:wide}).structuredContent.choices[0].kind).toBe('composition')
  expect(pickTypes({table:wide,focus:'Сравнить A с остальными'}).structuredContent.choices[0].kind).toBe('line')
})
const config=(input:ChartInput)=>parseProject(createChartFile(input)).config
it('uses direct names for simple pies and retains explicit formatting',()=>{
  const pie={table,kind:'pie' as const,title:'Доли',roles:{x:'Сеть',y:['Доля']}}
  expect(config(pie)).toMatchObject({showLegend:false,pieShowNames:true,showValues:true,pieLabelPosition:'outside'})
  expect(config({...pie,settings:{showLegend:true,pieStartAngle:45,showValues:false}})).toMatchObject({showLegend:true,pieStartAngle:45,showValues:false})
})
it('checks line endpoints before removing the legend and honors overrides',()=>{
  const pair={kind:'line' as const,title:'Цены',xLabel:'Год',yLabels:['А','Б'],rows:[{x:2023,values:[1,20]},{x:2024,values:[15,15]}]}
  expect(config(pair)).toMatchObject({showLegend:true})
  expect(config({...pair,settings:{showLegend:false,showDirectLabels:true}})).toMatchObject({showLegend:false,showDirectLabels:true})
})
it('grounds positive filled areas at zero and honors manual scales',()=>{
  const area={kind:'area' as const,title:'Объём',xLabel:'Год',yLabel:'Тонны',rows:[{x:2020,y:95},{x:2021,y:100}]}
  expect(config(area).yAxisMin).toBe(0)
  expect(config({...area,settings:{yAxisMin:50}}).yAxisMin).toBe(50)
})
it('covers every article image in order without shipping the full review in hints',()=>{
  const counts=[4,8,11,8,8,12,13,20,10,12,18,11,14,10,20,19,28,37,23,9,4,23,10,48,20,18,27,20,29,24,22,21,13,18,12,11,10,13,11,4,34]
  counts.forEach((count,i)=>{
    const [rule]=lookupPrinciples(['addtwo-'+(i+1)])
    let last=0
    for(const [end,text] of rule.visual!.groups){
      expect(end,rule.id).toBeGreaterThan(last)
      expect(text.length).toBeGreaterThan(15)
      last=end
    }
    expect(last,rule.id).toBe(count)
  })
  const [hint]=hints({kind:'area'})
  expect(hint.apply).toBeTruthy()
  expect(hint).not.toHaveProperty('visual')
})
it('keeps a small share visible without blocking an explicit pie',()=>{
  const input={table:{...table,rows:[['А',79],['Б',20],['В',1]]},goal:'parts' as const,context:'categoryShares' as const,unit:'%'}
  expect(pickTypes({...input,recommend:'pie'}).structuredContent.choices[0].kind).toBe('horizontal-bar')
  expect(pickTypes({...input,accentFor:'pie'}).structuredContent.choices[0].kind).toBe('pie')
})
it('uses vertical space for horizontal values',()=>{
  const input={kind:'horizontal-bar' as const,title:'Рейтинг',xLabel:'Имя',yLabel:'Баллы',rows:Array.from({length:14},(_,i)=>({x:'А'+i,y:i+2}))}
  expect(config({...input,settings:{canvasHeight:850}}).showValues).toBe(true)
  expect(config({...input,settings:{canvasHeight:350}}).showValues).toBe(false)
  expect(config({...input,settings:{canvasHeight:850,showValues:false}}).showValues).toBe(false)
})
it('uses line weight for focus without overriding manual strokes or markers',()=>{
  const input={kind:'line' as const,title:'Продажи',xLabel:'Год',yLabels:['А','Б'],rows:[{x:2023,values:[1,20]},{x:2024,values:[15,15]}],emphasis:{mode:'focus' as const,series:'А'}}
  expect(config(input).seriesStyles).toMatchObject({А:{lineWidth:4},Б:{lineWidth:2,showMarker:false}})
  expect(config({...input,settings:{seriesStyles:{Б:{lineWidth:3,showMarker:true}}}}).seriesStyles.Б).toMatchObject({lineWidth:3,showMarker:true})
})
