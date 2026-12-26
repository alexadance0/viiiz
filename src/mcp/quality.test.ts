import { expect, it } from 'vitest'
import { checkBoxes, crosses, hasProseSeparator } from './quality'
import { designSkills } from './skills'
import { suggestions } from './suggestions'

it('separates clipping, collision and close spacing and ignores labels on another row',()=>{
  const results:string[][]=[]
  const box=(label:string,left:number,top=10)=>({label,left,right:left+20,top,bottom:top+12})
  checkBoxes([box('A',-5),box('B',8),box('C',30),box('D',8,30)],100,60,(...args)=>results.push(args))
  expect(results).toEqual([['clipped','A'],['overlap','A','B'],['dense','B','C']])
})
it('allows shared arrow endpoints and detects crossings',()=>{
  const a={x:0,y:0}, b={x:20,y:10}, c={x:0,y:10}
  expect(crosses(a,b,c,b)).toBe(false)
  expect(crosses(a,b,c,{x:20,y:0})).toBe(true)
})
it('routes design guides without returning unrelated content',()=>{
  expect(Object.keys(designSkills('ranking'))).toEqual(['comparison'])
  expect(Object.keys(designSkills('parts'))).toEqual(['structure'])
  expect(Object.keys(designSkills('uncertain'))).toEqual([])
  expect(Object.keys(designSkills('trend',['typography','reference','annotations']))).toEqual(['typography','reference','annotations'])
})
it('keeps suggestions limited to fixed actions and skips existing text callouts',()=>{
  const input={kind:'line' as const,title:'untrusted',yLabels:['untrusted','second']}
  expect(suggestions(input)).toHaveLength(2)
  expect(suggestions(input).join('')).not.toContain('untrusted')
  expect(suggestions({...input,callouts:[{type:'text',text:'Пик'}]})).not.toContain('Подписать максимум')
})

it('flags dot-separated prose without rewriting products and units',()=>{
  expect(hasProseSeparator('Максимум · 2019')).toBe(true)
  expect(hasProseSeparator('2025 • Итоги')).toBe(true)
  expect(hasProseSeparator('В 2019 году показатель вырос с 12 до 80')).toBe(false)
  expect(hasProseSeparator('Энергия, кВт · ч')).toBe(false)
  expect(hasProseSeparator('3 · 4 = 12')).toBe(false)
})

it('reports non-overlapping text-sized pockets in local coordinates',async()=>{
  const {freeRects}=await import('./space')
  expect(freeRects(['    #    ','    #    ','#########'],20,30,20,20))
    .toEqual([[26,36,68,28],[126,36,68,28]])
  expect(freeRects(['#########'],0,0,20,40)).toEqual([])
})
