import { designSkills, skillInput } from './skills'
import { z } from 'zod'
import { analysisInput, analyzeData } from './analysis'
import { examples } from './library/catalog'
import { roleSpec } from './roles'
import { lookupSettings, settingsInput } from './settings'

export const prepareInput = {
  ...analysisInput, skills: skillInput,
  goal: z.enum(['auto','trend','comparison','relationship','parts']).optional(),
  keys: settingsInput.keys,
}

// Single read-only planning call. Do not echo the original table or example data.
export function prepareChart(input: z.infer<z.ZodObject<typeof prepareInput>>) {
  const { x, y, unit, timeline, warnings, series, whole, choices } =
    analyzeData(input)
  if (input.goal==='parts' && !whole) warnings.push('Подтвердите, что ряды составляют целое, и проверьте суммы перед нормированием.')
  const numericX=choices.some(c=>c.charts.some(chart=>chart.kind==='scatter'))
  if (input.goal==='relationship' && !numericX) throw Error('Choose a numeric X column for a scatter plot.')
  if (input.goal==='trend' && !timeline) throw Error('Check dates and duplicate periods before plotting a trend.')
  const kind=whole && (input.goal==='parts' || !input.goal || input.goal==='auto')
    ? timeline ? 'normalized-stacked-area' : 'normalized-stacked-bar'
    : input.goal==='comparison' ? 'horizontal-bar' : timeline ? 'line' : numericX ? 'scatter' : 'horizontal-bar'
  const references=examples.filter(e=>e.input.kind===kind && !e.input.composition)
    .map(({id,technique,avoid})=>({id,technique,avoid})).slice(0,2)
  return {
    create:{kind,roles:{x,y},...(unit && !kind.startsWith('normalized') && {ySuffix:unit})},
    skills:designSkills(kind.startsWith('normalized')?'parts':kind==='line'?'trend':kind==='horizontal-bar'?'comparison':'relationship',input.skills),
    schema:roleSpec(kind), references, warnings, whole, series,
    ...(input.keys?.length && {settings:lookupSettings({kind,keys:input.keys,access:'settings'})}),
    next:'Use create_chart with original table, verified title/source and the proposed fields. Respect explicit choices. Never copy example data.',
  }
}
