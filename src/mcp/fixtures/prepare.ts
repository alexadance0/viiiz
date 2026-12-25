// Legacy regression fixture only. Never import into the MCP server.
import { pickTypes } from './typePicker'
import { designSkills, skillInput } from '../skills'
import { z } from 'zod'
import { analysisInput, analyzeData } from './analysis'
import { examples } from '../library/catalog'
import { roleSpec } from '../roles'
import { lookupSettings, settingsInput } from '../settings'

export const prepareInput = {
  ...analysisInput, skills: skillInput,
  goal: z.enum(['auto','trend','comparison','relationship','parts']).optional(),
  keys: settingsInput.keys,
}

// Single read-only planning call. Do not echo the original table or example data.
export function prepareChart(input: z.infer<z.ZodObject<typeof prepareInput>>) {
  const { x, y, unit, rows, timeline, mixed, measureUnits, warnings, series, whole, numeric, missingX } =
    analyzeData(input)
  if (input.goal==='parts' && !whole) warnings.push('Подтвердите, что ряды составляют целое, и проверьте суммы перед нормированием.')
  const numericX=numeric && !missingX
  if (input.goal==='relationship' && !numericX) throw Error('Choose a numeric X column for a scatter plot.')
  if (input.goal==='trend' && !timeline) throw Error('Check dates and duplicate periods before plotting a trend.')
  if(mixed && (!timeline || y.length>12 || (input.goal && !['auto','trend'].includes(input.goal))))
    throw Error('Use compatible measures or choose separate charts for these units.')
  const index=mixed && pickTypes({...input,goal:'trend'}).structuredContent.choices[0].kind==='indexed-line'
  const composition=mixed && !index ? {columns:2,sharedValueScale:false,panels:y.map((name,i)=>({
    title:[name,measureUnits[i]].filter(Boolean).join(', '),kind:'line',roles:{x,y:[name]},
  }))}:undefined
  const kind=index?'indexed-line':whole && (input.goal==='parts' || !input.goal || input.goal==='auto')
    ? timeline ? 'normalized-stacked-area' : 'normalized-stacked-bar'
    : input.goal==='comparison' ? 'horizontal-bar' : timeline ? 'line' : numericX ? 'scatter' : 'horizontal-bar'
  const references=examples.filter(e=>e.input.kind===kind && !e.input.composition)
    .map(({id,technique,avoid})=>({id,technique,avoid})).slice(0,2)
  return {
    create:{kind,...(composition && {composition}),roles:{x,y},...(unit && !kind.startsWith('normalized') && {ySuffix:unit})},
    skills:designSkills(kind.startsWith('normalized')?'parts':(kind==='line'||index)?'trend':kind==='horizontal-bar'?'comparison':'relationship',input.skills,{kind,series:y.length,rows,panels:!!composition}),
    schema:roleSpec(kind), references, warnings, whole, series,
    editorial:[
      ...(timeline ? ['Use period only with verified context. Mark a known start with mode=line and matching from/to, or an interval with mode=band. Do not assign a cause to a spike.'] : []),
      ...(series.some(s=>s.missing) ? ['Keep nulls. Use settings.note if coverage differs by series.'] : []),
      ...(series.some(s=>s.min.value<0 && s.max.value>0) ? ['Preserve zero. Signed single bars split automatically unless another encoding was selected.'] : []),
      'Use settings.subtitle for scope or denominator when needed. Repeat the focus color on exact words with highlights. Respect autoAccents=false.',
    ],
    ...(input.keys?.length && {settings:lookupSettings({kind,keys:input.keys,access:'settings'})}),
    next:'Use create_chart with original table, verified title/source and the proposed fields. Respect explicit choices. Never copy example data.',
  }
}
