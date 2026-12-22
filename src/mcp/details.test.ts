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
