import { expect, it } from 'vitest'
import { checkBoxes, crosses } from './quality'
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
