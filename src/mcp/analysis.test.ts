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
  expect(result.choices.map(c=>c.series)).toEqual(['Доллар США','Евро','Другие',undefined])
  expect(result.choices[1].detail).toContain('2004 — 28,1%, 2024 — 16,3% (-11,8 п. п.)')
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
  expect(result.choices[0].title).not.toContain('Лидер')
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
