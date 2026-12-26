import { expect,it } from 'vitest'
import { reviewPrompt,reviewViews } from './visualReview'
import { chartExample } from './chartTypes'

it('prioritizes the detailed PNG and never presents a thumbnail alone as a complete review',()=>{
  expect(reviewViews({overview:'small'})).toEqual([])
  expect(reviewViews({overview:'x'.repeat(4000000),image:'detail'}).map(i=>i.data)).toEqual(['detail'])
  const input=chartExample('line')
  expect(reviewPrompt(input,0,1,2)).toContain('inspect_chart')
  const fallback=reviewPrompt(input,0,3,0,true)
  expect(fallback).not.toContain('inspect_chart')
  expect(fallback).not.toContain('update_chart')
  expect(fallback).toContain('unavailable')
})

it('asks the model to review panel notes without interpreting data or choosing an edit',()=>{
  const base=chartExample('line')
  const panel={kind:'line' as const,title:'Панель',roles:base.roles,callouts:[{type:'text' as const,text:'annotation'}]}
  const prompt=reviewPrompt({...base,composition:{columns:2,panels:[panel,panel]}},2,2,1)
  expect(prompt).toContain('quality.panels')
  expect(prompt).toContain('leader bends')
  expect(prompt).toContain('preceding PNG')
  expect(prompt).not.toContain('Панель')
})
