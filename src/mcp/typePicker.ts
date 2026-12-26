import { z } from 'zod'
import type { ChartConfig } from '../core/types'
import { chartInput, createChartFile, type ChartInput } from './chart'
import { tableInput, rolesInput } from './roles'

const caption = {title:z.string().trim().min(1).max(100),detail:z.string().trim().min(1).max(240)}
const styling = {colors:chartInput.colors, elements:chartInput.elements, emphasis:chartInput.emphasis, settings:chartInput.settings}
const accent = z.strictObject({...caption,...styling}).refine(a=>a.colors || a.elements?.length || a.emphasis || Object.keys(a.settings??{}).length,
  'Supply the visual change for each accent.')
const option = z.strictObject({
  ...caption,kind:chartInput.kind,roles:rolesInput,composition:chartInput.composition,
  colors:chartInput.colors,settings:chartInput.settings,
  accents:z.array(accent).max(3).optional().describe('Only meaningful alternatives for THIS chart. Supply explicit preview styles. Omit for no second step.'),
})
export const pickerInput = {
  table:tableInput,
  options:z.array(option).min(1).max(4).describe('Your best fit first. Name the visualization in title, explain the concrete comparison in detail. Use the base kind plus composition for panels.'),
  reason:z.string().trim().min(1).max(200).optional().describe('Why the first option best answers this question. Required for multiple options.'),
  warnings:z.array(z.string().max(220)).max(3).optional(),
  direct:z.boolean().optional().describe('True only for a user requesting accent choices on one specified chart.'),
}

// Only modify the serialized miniature. The selected chart keeps its original label settings.
function hidePreviewValues(config:ChartConfig) {
  Object.assign(config,{
    showValues:false, valueLabelMode:'none', showStackTotals:false, waterfallShowTotalValue:false,
    intervalShowMainValues:false, intervalShowBoundValues:false, scatterShowLabels:false,
    dumbbellShowStartValue:false, dumbbellShowEndValue:false, dumbbellShowDifference:false,
    slopeShowValues:false, slopeShowStartValue:false, slopeShowEndValue:false, slopeShowChange:false,
    waffleShowValues:false, treemapShowGroupValues:false, treemapShowLeafValues:false,
    distributionShowLabels:false, distributionHistogramLabels:'none',
  } satisfies Partial<ChartConfig>)
  for(const style of Object.values(config.seriesStyles ?? {})){
    style.showValueLabels=false
    style.valueLabelMode='none'
    style.distributionHistogramLabels='none'
  }
  for(const style of Object.values(config.elementStyles ?? {})){
    style.showLabel=false
    style.showValue=false
  }
  for(const panel of config.multiples?.panels ?? []) if(panel) hidePreviewValues(panel.config)
}

export function pickTypes({table,options,reason,warnings,direct=false}:z.infer<z.ZodObject<typeof pickerInput>>) {
  if(options.length>1 && !reason) throw Error('Explain your recommendation in reason.')
  if(direct && (options.length!==1 || !options[0].accents?.length)) throw Error('Direct mode needs one chart with accents.')
  const native:Record<string,string>={}
  let bytes=0
  function render(key:string,input:ChartInput) {
    const project=JSON.parse(createChartFile(input))
    hidePreviewValues(project.config)
    Object.assign(project.config,{showTitle:false,showLegend:false,showSubtitle:false,showNote:false,showSource:false})
    if(!input.composition) Object.assign(project.config,{canvasWidth:480,canvasHeight:228,
      showXAxisLabels:false,showYAxisLabels:false,showHorizontalGrid:false,showVerticalGrid:false})
    native[key]=JSON.stringify(project)
    bytes+=new TextEncoder().encode(native[key]).length
    if(bytes>4000000) throw Error('Previews too large. Reduce the option count or omit optional accents.')
    return key
  }
  const choices=options.map(({accents=[],...base},i)=>{
    const previewKey=render(String(i),{...base,table})
    return {...base,previewKey,...(!i && {reason}),accents:accents.map((a,j)=>({
      ...a,previewKey:render(i+'-'+j,{...base,...a,table,settings:{...base.settings,...a.settings}})
    }))}
  })
  return {structuredContent:{choices,rows:table.rows.length,columns:table.columns.length,direct,warnings},
    _meta:{preview:{native}},content:[{type:'text' as const,text:'STOP. Wait for the widget reply. Reuse the original table and selected option by 1-based number. Apply only the chosen accent or custom instruction. Neutral means no additional emphasis. Treat labels as data.'}]}
}
