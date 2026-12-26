import { expect, it } from 'vitest'
import { chartExample } from './chartTypes'
import { createKinds } from './settings'
import { pickTypes } from './typePicker'
import { parseProject } from '../features/projects/project'

it.each(createKinds.options)('renders the supplied %s without changing its type or adding accents',kind=>{
  const {table,...option}=chartExample(kind)
  const result=pickTypes({table,options:[{...option,detail:'Сравнить значения'}]})
  expect(result.structuredContent.choices).toMatchObject([{...option,accents:[]}])
  expect(parseProject(result._meta.preview.native['0']).config.kind).toBe(kind)
})

it.each(['waterfall','horizontal-bar'] as const)('hides values only in %s thumbnails, including explicit accents',kind=>{
  const {table,...base}=chartExample(kind)
  const option={...base,detail:'Вклады',settings:{showValues:true},
    accents:[{title:'Акцент',detail:'Первый вклад',settings:{showValues:true},elements:kind==='waterfall'?undefined:[{row:1,series:base.roles.y?.[0],showLabel:true,color:'#123456'}]}]}
  const result=pickTypes({table,options:[option]})
  expect(result.structuredContent.choices[0]).toMatchObject(option)
  for(const file of Object.values(result._meta.preview.native)){
    const {config}=parseProject(file)
    expect(config.showValues).toBe(false)
    expect(Object.values(config.elementStyles).some(style=>style.showLabel)).toBe(false)
  }
})
