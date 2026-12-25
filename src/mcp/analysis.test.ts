import {pickTypes} from './fixtures/typePicker'
import { expect, it } from 'vitest'
import { analyzeData } from './fixtures/analysis'
import { currencyData } from './currencyData.fixture'
import { tableInput } from './roles'

const table = (names:string[], rows:(string|number|null)[][]) =>
  tableInput.parse({ columns:names.map(name=>({name})), rows })

it('finds different currency stories without normalizing the source figures', () => {
  const data = table(['Год','Доллар США','Евро','Фунт','Иена','Другие'],currencyData)
  const result = analyzeData({table:data,unit:'%',parts:true})
  expect(result.timeline).toBe(true)
  const {choices}=pickTypes({table:data,unit:'%',parts:true}).structuredContent
  expect(choices.map(c=>c.kind)).toEqual(['line','composition','dumbbell','horizontal-bar'])
  expect(choices[0].accents[1].detail).toContain('С 28,1% до 16,3% за период 2004–2024')
  expect(result.series[0].max).toMatchObject({at:'2016',value:63.7})
  expect(result.series[1].largestMove).toMatchObject({from:'2013',to:'2014',delta:-4.2})
  expect(result.whole).toBe(false)
  expect(result.warnings[0]).toContain('26 строках')
  expect(JSON.stringify(choices)).not.toContain('normalized')
})

it('preserves gaps, orders dates without mutating input and avoids false leadership', () => {
  const data=table(['Год','A','B'],[[2024,12,2],[2022,10,5],[2023,null,1]])
  const result=analyzeData({table:data})
  expect(data.rows[0][0]).toBe(2024)
  expect(result.series[0]).toMatchObject({missing:1,delta:2,largestMove:undefined,first:{row:2}})
  expect(pickTypes({table:data}).structuredContent.choices[0].accents.some(a=>a.title.includes('лидирует'))).toBe(false)
  expect(result.warnings).toHaveLength(2)
})

it('requires explicit parts and checks totals, dates and units', () => {
  const data=table(['Год','А','Б'],[[2020,'40%','60%'],[2021,'55%','45%']])
  expect(analyzeData({table:data}).whole).toBe(false)
  expect(analyzeData({table:data,parts:true}).whole).toBe(true)
  expect(analyzeData({table:table(['Год','А'],[[2020,1],[2020,2]])}).timeline).toBe(false)
  expect(analyzeData({table:table(['Год','А','Б'],[[2020,'40%','60₽']])}).mixed).toBe(true)
})

it('offers relevant chart families without repeating a chart for each accent',()=>{
  const pick=(data:ReturnType<typeof table>)=>pickTypes({table:data}).structuredContent.choices
  expect(pick(table(['Отдел','Заказы'],[['А',1],['Б',3]]))[0].kind).toBe('horizontal-bar')
  expect(pick(table(['Цена','Заказы'],[[100,1],[200,3]]))[0].kind).toBe('scatter')
  const data=table(['Год','А','Б'],[[2020,20,80],[2021,30,120],[2022,40,360]])
  const choices=pickTypes({table:data,parts:true}).structuredContent.choices
  expect(choices.map(c=>c.kind)).toEqual(['line','normalized-stacked-bar','normalized-stacked-area','composition'])
  expect(choices[0].accents.some(a=>a.title==='Рост в ряду «А»')).toBe(true)
  expect(choices[1].accents.find(a=>a.series==='А')?.detail).toContain('С 20% до 10%')
  expect(choices.filter(c=>c.reason)).toHaveLength(1)
})
it('skips redundant accents for ties, flat data, missing endpoints and explicit focus',()=>{
  const flat=table(['Год','А'],[[2020,5],[2021,5],[2022,5]])
  expect(pickTypes({table:flat}).structuredContent.choices.every(c=>!c.accents.length)).toBe(true)
  const data=table(['Год','А','Б'],[[2020,10,4],[2021,9,9]])
  expect(pickTypes({table:data,goal:'latest'}).structuredContent.choices[0].accents).toEqual([])
  expect(pickTypes({table:data,focus:'Выдели А'}).structuredContent.choices.every(c=>!c.accents.length)).toBe(true)
  const incomplete=table(['Год','А','Б'],[[2020,10,4],[2021,null,9]])
  expect(pickTypes({table:incomplete}).structuredContent.choices.some(c=>c.transform)).toBe(false)
})
