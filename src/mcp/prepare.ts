import { z } from 'zod'
import { designSkills, editorialGuides, skillInput } from './skills'
import { examples } from './library/catalog'
import { roleSpec } from './roles'
import { createKinds, lookupSettings, settingsInput } from './settings'

export const prepareInput = {kind:createKinds, skills:skillInput, keys:settingsInput.keys}

export function prepareChart({kind,skills,keys}: z.infer<z.ZodObject<typeof prepareInput>>) {
  const references=examples.filter(e=>e.input.kind===kind && !e.input.composition)
    .map(({id,technique,avoid})=>({id,technique,avoid}))
  return {kind,schema:roleSpec(kind),references,...editorialGuides(),skills:designSkills('',skills,{kind}),
    ...(keys?.length && {settings:lookupSettings({kind,keys,access:'settings'})})}
}
