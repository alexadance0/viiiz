import { expect,it } from 'vitest'
import { createDraft,type ChartInput } from './chart'
import { applyChanges } from './edit'
import { parseProject } from '../features/projects/project'
import { topicCases } from './principles'

const trend:ChartInput={title:'Посещаемость',kind:'line',xLabel:'Год',yLabel:'Число посетителей',
  rows:[10,11,12,80,11,13,12,13,11].map((y,i)=>({x:2016+i,y}))}
const draft=(input:ChartInput)=>parseProject(createDraft(input).file).config
const bars:ChartInput={title:'Баланс',kind:'horizontal-bar',xLabel:'Город',yLabel:'Сальдо',
  rows:[{x:'Тула',y:-1},{x:'Омск',y:2},{x:'Пермь',y:4}]}

it('uses only explicitly chosen treatments, even on signed data or an isolated peak',()=>{
  expect(draft(bars).colorEncoding?.mode).not.toBe('bins')
  expect(draft({...bars,settings:{showZeroLine:true},emphasis:{mode:'bins',thresholds:[0],colors:['#C55324','#0072A8']}}))
    .toMatchObject({showZeroLine:true,colorEncoding:{field:'Сальдо',mode:'bins',thresholds:[0]}})
  expect(draft(trend).annotations).toHaveLength(0)
  expect(draft(trend).showSubtitle).toBe(false)
  const missing=applyChanges(trend,{cells:[{row:4,column:'Число посетителей',value:null}]})
  expect(createDraft(missing).period).toBeUndefined()
  const period={mode:'gap' as const,from:'2018',to:'2020',label:'Нет данных за 2019 год'}
  expect(createDraft({...missing,period}).period).toEqual(period)
})
it('links a named category to its title and clears stale rich text on edits',()=>{
  const chart:ChartInput={...bars,title:'Пермь лидирует',rows:bars.rows!.slice(1),
    elements:[{row:2,color:'#006B99'}],titleHighlights:[{text:'Пермь',color:'#006B99'}],settings:{subtitle:'На 100 жителей',note:'Без округления'},subtitleHighlights:[{text:'100',bold:true}],noteHighlights:[{text:'Без',bold:true}]}
  const c=draft(chart)
  expect(c.titleHtml).toContain('#006B99')
  expect(Object.values(c.elementStyles)[0].color).toBe('#006B99')
  expect(c.noteHtml).toContain('font-weight:700')
  expect(c.subtitleHtml).toContain('font-weight:700')
  expect(draft(applyChanges(chart,{settings:{note:'Уточнено'}})).noteHtml).toBeUndefined()
  expect(topicCases('editorial',{kind:'line'})).toHaveLength(5)
})

it('does not silently rewrite text when a color is assigned to a series',()=>{
  const input:ChartInput={title:'Север обгоняет Юг',kind:'line',xLabel:'Год',yLabels:['Север','Юг'],
    rows:[{x:2020,values:[1,3]},{x:2021,values:[6,5]}],
    emphasis:{mode:'focus',series:'Север',accent:'#006699'}}
  expect(draft(input).titleHtml).toBeFalsy()
  expect(draft({...input,titleHighlights:[{text:'Север',color:'#006699'}]}).titleHtml).toContain('#006699')
})

it('rebinds explicit phrase colors on updates and drops stale source styling',()=>{
  const input:ChartInput={...trend,colors:['#006699'],source:'Опрос',sourceHighlights:[{text:'Опрос',bold:true}],
    titleHighlights:[{text:trend.title,paletteIndex:1}],
    callouts:[{type:'text',x:10,y:15,text:'Пик',highlights:[{text:'Пик',paletteIndex:1}]}]}
  expect(draft(input).sourceHtml).toContain('font-weight:700')
  const result=draft(applyChanges(input,{colors:['#884422'],source:'Оценка'}))
  expect(result.sourceHtml).toBeFalsy()
  expect(result.titleHtml).toContain('#884422')
  expect(result.annotations[0].html).toContain('#884422')
  expect(()=>draft({...input,colors:undefined})).toThrow('paletteIndex')
  expect(()=>draft({...input,titleHighlights:[{text:trend.title,paletteIndex:1,color:'#112233'}]})).toThrow('paletteIndex')
})

it('inherits or overrides panel colors and honors explicit neutral and benchmark styles',()=>{
  const fields=['Север','Юг','Среднее']
  const input:ChartInput={title:'Регионы',kind:'line',xLabel:'Год',yLabels:fields,colors:['#006699'],
    rows:[{x:2020,values:[1,3,2]},{x:2021,values:[6,4,5]}],
    settings:{seriesStyles:{Среднее:{color:'#559988'}}},
    emphasis:{mode:'focus',series:'Север',accent:'#006699',neutral:'#8899AA'}}
  expect(draft(input).seriesStyles).toMatchObject({Юг:{color:'#8899AA'},Среднее:{color:'#559988'}})
  const panels=fields.slice(0,2).map((title,i)=>({kind:'line' as const,title,roles:{x:'Год',y:[title]},
    colors:i?['#BB5522']:undefined,titleHighlights:[{text:title,paletteIndex:1}]}))
  const grid=draft({...input,composition:{columns:2,panels}}).multiples!
  expect(grid.panels[0]?.config.titleHtml).toContain('#006699')
  expect(grid.panels[1]?.config.titleHtml).toContain('#BB5522')
})
