import { expect, it } from 'vitest'
import { parseProject } from '../features/projects/project'
import { compileNativeLineScene } from '../features/chart-types/line/compiler'
import { compileNativeBarScene } from '../features/chart-types/bar/compiler'
import { createChartFile, type ChartInput } from './chart'
import { applyChanges } from './edit'

const input: ChartInput = { title: 'Рост', kind: 'line', xLabel: 'Год', yLabel: 'Сумма',
  rows: [{x:2020,y:10},{x:2021,y:18}], source: 'Источник: ФРС',
  elements: [{ row: 2, color: '#990000', showLabel: true, labelColor: '#441100' }],
  callouts: [{type:'text',x:20,y:30,text:'Пик',to:{row:2}}, {type:'area', x:30,y:20,x2:45,y2:70}] }

it('retains a point, label and attached arrow after a data edit', () => {
  const file = createChartFile(applyChanges(input,{cells:[{row:2,column:'Сумма',value:25}]}))
  const { table, config } = parseProject(file)
  const point = compileNativeLineScene(table,config).plot.series[0].points[1]
  expect(config.source).toBe('Источник: ФРС')
  expect(point.marker).toMatchObject({visible:true,fill:'#990000'})
  expect(point.label).toMatchObject({visible:true,text:'25',style:{color:'#441100'}})
  expect(config.decorations?.[0].endAnchor?.elementKey).toBe(point.legacyKey)
  expect(config.decorations?.[1].type).toBe('area')
  expect(config.annotations[0].fragments[0].text).toBe('Пик')
  expect(() => createChartFile({...input,elements:[{row:3}]})).toThrow('row')
})
it('colors and labels just one bar', () => {
  const { table,config } = parseProject(createChartFile({...input,kind:'bar',settings:{showValues:false}}))
  const marks = compileNativeBarScene(table,config).plot.series[0].marks
  expect(marks.map(m=>m.label.visible)).toEqual([false,true])
  expect(marks[1].style.color).toBe('#990000')
})
it('retains independent panels and supports switching back to a single chart', () => {
  const roles = { x:'Год',y:['Сумма'] }
  const multi = applyChanges(input,{elements:[],callouts:[],composition:{columns:2,panels:[
    {kind:'bar',title:'А',roles},{kind:'line',title:'Б',roles}]}})
  const p = parseProject(createChartFile(multi))
  expect(p.multiplesMode).toBe(true)
  expect(p.config.multiples?.panels.map(panel=>panel?.config.kind)).toEqual(['bar','line'])
  expect(parseProject(createChartFile(applyChanges(multi,{composition:null}))).multiplesMode).toBe(false)
})

it('reranks after edits and restores default appearance on reset', () => {
  const ranked: ChartInput = {...input,kind:'bar',elements:[],callouts:[],emphasis:{mode:'top',count:1}}
  const marked = (data: ChartInput) => {
    const {table,config}=parseProject(createChartFile(data))
    return compileNativeBarScene(table,config).plot.series[0].marks.map(m=>m.label.visible)
  }
  expect(marked(ranked)).toEqual([false,true])
  expect(marked(applyChanges(ranked,{cells:[{row:1,column:'Сумма',value:45}]}))).toEqual([true,false])
  expect(marked(applyChanges(ranked,{emphasis:null}))).toEqual([true,true])
})
it('uses native intervals independently of numeric scale',()=>{
  const config=(mode:'bins'|'scale')=>parseProject(createChartFile({...input,kind:'bar',elements:[],callouts:[],emphasis:{mode,thresholds:[12],colors:['#cccccc','#005599']}})).config
  expect(config('scale').colorEncoding?.numericScale?.mode).toBe('linear')
  expect(config('bins').colorEncoding?.numericScale).toBeUndefined()
  expect(config('bins').colorEncoding?.thresholds).toEqual([12])
})

it('respects explicit legend visibility for color intervals', () => {
  for (const showLegend of [false, true]) {
    const file = createChartFile({ ...input, kind: 'bar', elements: [], callouts: [], settings: { showLegend },
      emphasis: { mode: 'bins', thresholds: [12], colors: ['#cccccc', '#005599'] } })
    expect(parseProject(file).config.showLegend).toBe(showLegend)
  }
})

it('keeps styled text and two independent editable curves on one note after an edit', () => {
  const titleHighlights = [{ text:'Рост', color:'#0044aa' }]
  const next = applyChanges(input,{ titleHighlights, callouts:[{
    type:'text', text:'Рост & <рост>\nРост', align:'center',
    highlights:[{ text:'Рост', occurrence:2, bold:true, color:'#0055aa', italic:true }],
    arrows:[
      {to:{row:1},side:'left',at:.25,curve:-.4,head:'open',color:'#112233'},
      {to:{row:2},side:'right',at:.75,controls:{first:{x:30,y:0},second:{x:0,y:-30}},endGap:12},
    ],
  }] })
  const { config } = parseProject(createChartFile(applyChanges(next,{cells:[{row:2,column:'Сумма',value:42}]})))
  expect(config.titleHtml).toContain('#0044aa')
  expect(config.annotations[0].html).toBe('Рост &amp; &lt;рост&gt;<br><span style="color:#0055aa;font-weight:700;font-style:italic">Рост</span>')
  const [a,b] = config.decorations!
  expect(a).toMatchObject({type:'curved-line',curvature:-.4,arrowHead:'open',color:'#112233',startAnchor:{annotationId:config.annotations[0].id,position:{x:0,y:.25}}})
  expect(b).toMatchObject({type:'curved-line',endGap:12,controlPoints:{second:{x:0,y:-30}},startAnchor:{annotationId:config.annotations[0].id,position:{x:1,y:.75}}})
  expect(a.endAnchor).not.toEqual(b.endAnchor)
  expect(applyChanges(next,{title:'Новый заголовок'}).titleHighlights).toBeUndefined()
})

it('rejects ambiguous rich text and honors explicit band opacity and straight arrows', () => {
  expect(()=>applyChanges(input,{titleHighlights:[{text:'Рост',color:'red;position:absolute'}]})).toThrow()
  expect(()=>createChartFile({...input,titleHighlights:[{text:'Рост'},{text:'ост'}]})).toThrow('Overlapping')
  expect(()=>createChartFile({...input,titleHighlights:[{text:'Спад'}]})).toThrow('not found')
  const {config}=parseProject(createChartFile({...input,callouts:[
    {type:'area',x:10,y:15,x2:45,fitToPlot:true,opacity:.08},
    {type:'arrow',head:'open',x:45,y:25,x2:30,y2:35,curve:0},
  ]}))
  expect(config.decorations?.[0]).toMatchObject({fitToPlot:true,opacity:.08,lineWidth:0})
  expect(config.decorations?.[1]).toMatchObject({type:'arrow',arrowHead:'open'})
})

it('projects aligned leaders onto the facing edge and keeps offset connections curved', async()=>{
  const {smoothLeader}=await import('./leaders')
  const {resolveDecoration}=await import('../components/decorationGeometry')
  const {annotations:[note],decorations}=parseProject(createChartFile(input)).config
  const arrow=decorations![0]
  const target={x:note.x+note.width+80,y:note.y+18,key:arrow.endAnchor!.elementKey!,label:''}
  const straight=smoothLeader(arrow,note,40,[],target)
  expect(straight.type).toBe('arrow')
  expect(resolveDecoration(straight,[note],[target],{[note.id]:40}).height).toBeCloseTo(0)
  const arc=smoothLeader(arrow,note,40,[],{...target,y:note.y+120})
  expect(arc.type).toBe('curved-line')
  expect(arc.controlPoints?.first.y).toBe(0)
  expect(arc.controlPoints?.second.x).toBe(0)
  expect(arc.controlPoints?.second.y).toBeLessThan(0)
  expect(smoothLeader(arc,note,40,[],target)).toBe(arc)
})

it('distinguishes a hooked tip from a smooth quarter turn', async()=>{
  const {tipRadius}=await import('./leaders')
  const arrow=parseProject(createChartFile(input)).config.decorations![0]
  const arc={...arrow,type:'curved-line' as const,x:0,y:0,width:116,height:23,
    controlPoints:{first:{x:54,y:0},second:{x:0,y:-16}}}
  expect(tipRadius(arc)).toBeLessThan(14)
  expect(tipRadius({...arc,width:72,height:83,controlPoints:{first:{x:40,y:0},second:{x:0,y:-46}}})).toBeGreaterThan(30)
})
