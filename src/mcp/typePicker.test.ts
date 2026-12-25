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
