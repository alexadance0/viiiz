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

it('splits signed bars without overwriting user colors, axes or neutrality',()=>{
  expect(draft(bars)).toMatchObject({showZeroLine:true,colorEncoding:{field:'Сальдо',mode:'bins',thresholds:[0]}})
  expect(draft({...bars,autoAccents:false}).showZeroLine).toBe(false)
  const manual=draft({...bars,colors:['#444444'],settings:{showZeroLine:false}})
  expect(manual.showZeroLine).toBe(false)
  expect(manual.colorEncoding?.mode).not.toBe('bins')
})
it('uses one factual annotation and recomputes it after edits',()=>{
  const c=draft(trend)
  expect(c.annotations[0].fragments[0].text).toBe('В 2019 году значение выросло\nс 12 до 80')
  expect(c.annotations[0].html).toContain('80')
  expect(c.annotations[0].html).toContain('font-weight:700')
  expect(c.subtitle).toContain('2016–2024')
  expect(draft(applyChanges(trend,{cells:[{row:4,column:'Число посетителей',value:12}]})).annotations).toHaveLength(0)
  expect(draft({...trend,callouts:[]}).annotations).toHaveLength(0)
  expect(draft({...trend,autoAccents:false}).showSubtitle).toBe(false)
  expect(draft({...trend,rows:trend.rows!.map(({x},i)=>({x,y:i}))}).annotations).toHaveLength(0)
})
it('distinguishes actual missing cells from sparse dates and verified events',()=>{
  const missing=applyChanges(trend,{cells:[{row:4,column:'Число посетителей',value:null}]})
  expect(createDraft(missing).period).toMatchObject({gap:true,label:'Нет данных за 2019 год'})
  expect(createDraft({...trend,rows:trend.rows!.filter(r=>r.x!==2019)}).period).toBeUndefined()
  expect(createDraft({...missing,period:{from:'2018',to:'2018',mode:'line',label:'Новый учёт'}}).period?.mode).toBe('line')
})
it('links a named category to its title and clears stale rich text on edits',()=>{
  const chart:ChartInput={...bars,title:'Пермь лидирует',rows:bars.rows!.slice(1),
    settings:{subtitle:'На 100 жителей',note:'Без округления'},subtitleHighlights:[{text:'100',bold:true}],noteHighlights:[{text:'Без',bold:true}]}
  const c=draft(chart)
  expect(c.titleHtml).toContain('#006B99')
  expect(Object.values(c.elementStyles)[0].color).toBe('#006B99')
  expect(c.noteHtml).toContain('font-weight:700')
  expect(c.subtitleHtml).toContain('font-weight:700')
  expect(draft(applyChanges(chart,{settings:{note:'Уточнено'}})).noteHtml).toBeUndefined()
  expect(topicCases('editorial',{kind:'line'})).toHaveLength(5)
})

it('repeats an explicit focus color in text but avoids light type on white',()=>{
  const input:ChartInput={title:'Север обгоняет Юг',kind:'line',xLabel:'Год',yLabels:['Север','Юг'],
    rows:[{x:2020,values:[1,3]},{x:2021,values:[6,5]}],
    callouts:[{type:'text',text:'Север вышел вперёд',x:10,y:15}],
    emphasis:{mode:'focus',series:'Север',accent:'#006699'}}
  expect(draft(input).annotations[0].html).toContain('#006699')
  expect(draft(input).titleHtml).toContain('#006699')
  expect(draft({...input,emphasis:{...input.emphasis!,accent:'#FFFFAA'}}).titleHtml).not.toContain('#FFFFAA')
  expect(draft({...input,kind:'indexed-line',emphasis:undefined,callouts:undefined}).subtitle).toContain('2020 = 100')
})
