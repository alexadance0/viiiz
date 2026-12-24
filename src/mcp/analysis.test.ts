import { expect, it } from 'vitest'
import { analyzeData } from './analysis'
import { currencyData } from './currencyData.fixture'
import { tableInput } from './roles'

const table = (names:string[], rows:(string|number|null)[][]) =>
  tableInput.parse({ columns:names.map(name=>({name})), rows })

it('finds different currency stories without normalizing the source figures', () => {
  const data = table(['Год','Доллар США','Евро','Фунт','Иена','Другие'],currencyData)
  const result = analyzeData({table:data,unit:'%',parts:true})
  expect(result.timeline).toBe(true)
  expect(result.choices.map(c=>c.intent)).toEqual(['leader','trend','change','latest'])
  expect(result.choices[2].detail).toContain('28,1% → 16,3% · 2004–2024')
  expect(result.series[0].max).toMatchObject({at:'2016',value:63.7})
  expect(result.series[1].largestMove).toMatchObject({from:'2013',to:'2014',delta:-4.2})
  expect(result.whole).toBe(false)
  expect(result.warnings[0]).toContain('26 строках')
  expect(JSON.stringify(result.choices)).not.toContain('normalized')
})

it('preserves gaps, orders dates without mutating input and avoids false leadership', () => {
  const data=table(['Год','A','B'],[[2024,12,2],[2022,10,5],[2023,null,1]])
  const result=analyzeData({table:data})
  expect(data.rows[0][0]).toBe(2024)
  expect(result.series[0]).toMatchObject({missing:1,delta:2,largestMove:undefined,first:{row:2}})
  expect(result.choices.some(c=>c.intent==='leader')).toBe(false)
  expect(result.warnings).toHaveLength(2)
})

it('requires explicit parts and checks totals, dates and units', () => {
  const data=table(['Год','А','Б'],[[2020,'40%','60%'],[2021,'55%','45%']])
  expect(analyzeData({table:data}).whole).toBe(false)
  expect(analyzeData({table:data,parts:true}).whole).toBe(true)
  expect(analyzeData({table:table(['Год','А'],[[2020,1],[2020,2]])}).timeline).toBe(false)
  expect(()=>analyzeData({table:table(['Год','А','Б'],[[2020,'40%','60₽']])})).toThrow()
})

it('distinguishes categories from numeric coordinates', () => {
  expect(analyzeData({table:table(['Отдел','Заказы'],[['А',1],['Б',3]])}).choices[0].charts[0].kind).toBe('horizontal-bar')
  expect(analyzeData({table:table(['Цена','Заказы'],[[100,1],[200,3]])}).choices[0].charts[0].kind).toBe('scatter')
})

it('recommends one valid story and calculates endpoint differences in percentage points',()=>{
  const data=table(['Год','А','Б'],[[2024,35,65],[2020,20,80]])
  const result=analyzeData({table:data,unit:'%',parts:true},[{intent:'delta'}])
  expect(result.choices.filter(c=>c.reason)).toHaveLength(1)
  expect(result.choices[0]).toMatchObject({intent:'delta',transform:'delta',detail:'А · +15 п. п.'})
  expect(result.choices.map(c=>c.intent)).toContain('parts')
  expect(result.choices.length).toBeLessThanOrEqual(4)
  expect(result.observations).toBe(4)
})
it('avoids invalid recommendations and distinguishes a tie from a leader',()=>{
  const incomplete=table(['Год','А','Б'],[[2020,10,4],[2021,null,9]])
  const {choices}=analyzeData({table:incomplete},[{intent:'latest'}])
  expect(choices.map(c=>c.intent)).not.toContain('latest')
  expect(choices[0].reason).toBeTruthy()
  const data=table(['Год','А','Б'],[[2020,10,4],[2021,9,9]])
  const result=analyzeData({table:data},[{intent:'latest'}])
  expect(result.choices[0].reason).toContain('делят')
  expect(result.choices.some(c=>c.intent==='leader'||c.intent==='parts')).toBe(false)
})
