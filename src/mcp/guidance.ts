import { z } from 'zod'
import type { ChartConfig, DataTable } from '../core/types'

export const annotationGuide = 'Write headlines and annotations in natural language. Connect dates and numbers with verbs and prepositions, never with middle dots or bullets. Preserve quoted wording, formulas and units. For complex reference matching see plan_chart with annotationHelp=true. Use titleHighlights and text callouts with highlights (exact words, bold and matching series colors). Preserve explicit newlines. Attach arrows to data via to:{row,series}, or arrows for multiple peaks from one note. Use a label alone for a value, a guide for a threshold, a band for a duration. For an event add context near its point, above peaks or below dips. Use side left/right and fromLine (1-based visible text line) when known. Omit x,y,curve,at,controls for automatic placement on single charts. Aligned notes use axis-straight leaders, offset notes use arcs. Give arcs comparable horizontal and vertical room. Move the note before adjusting handles if the tip hooks. Avoid diagonal straight arrows unless requested. Standalone open arrows may indicate direction or two periods: use equal y or equal x, without crossing marks. For methodology changes use period with visible tint and paired open arrows. Inspect the actual PNG for crossings, obscured tips, faint bands and clipping. Correct using update_chart with the full callouts list.'

export const planning = {
  goal: z.enum(['trend','ranking','change','relationship','distribution','parts','uncertain']),
  presentation: z.enum(['basic','editorial','explore']).optional(),
  seriesCount: z.number().int().positive().optional(),
  discreteChanges: z.boolean().optional(), verifiedWhole: z.boolean().optional(),
}
export function planChart(input: z.infer<z.ZodObject<typeof planning>>) {
  const crowded = (input.seriesCount ?? 1) > 5
  const options = {
    trend: [input.discreteChanges ? 'step-line' : 'line', 'composition of lines with shared axes for separate trajectories'],
    ranking: ['horizontal-bar','dot-plot for compact comparisons'],
    change: ['dumbbell','slope for changes in relative positions between two dates'],
    relationship: ['scatter','bubble only if a third quantity matters'],
    distribution: ['histogram','boxplot to compare groups'],
    parts: input.verifiedWhole ? ['normalized-stacked-bar','stacked-bar for amounts'] : ['bar','line for independent shares over time. Do not normalize.'],
    uncertain: ['line for evolution','horizontal-bar for latest ranking'],
  }[input.goal]
  return {
    options, ask: input.goal === 'uncertain' || input.presentation === 'explore',
    advice: [
      'Respect explicit chart choices. For new charts without an explicit type, selection, delegation or reference use analyze_data and wait for the user.',
      input.presentation === 'editorial' ? 'Use a supported finding as title. Highlight the evidence with one accent, muted context and a short nearby annotation. Preserve contrary observations.' : 'Apply one evidence-backed accent where useful. Use a labeled period for verified context, a short note for a caveat and matching bold words for a highlighted series. Keep neutral requests neutral.',
      ...(input.presentation === 'editorial' ? [annotationGuide] : []),
      crowded && input.goal === 'trend' ? 'Consider small multiples with consistent axes and colors.' : 'Prefer direct labels if they fit. Keep zero for bars and chronological order for time.',
      'Check denominator, units, missing periods and source. Never infer causation from timing. Inspect rendered result for overlaps, contrast and clipping.',
    ],
  }
}
const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
export const emphasis = z.strictObject({
  mode:z.enum(['top','bottom','focus','scale','bins']), series:z.string().optional(),
  count:z.number().int().min(1).max(100).optional(), accent:hex.optional(), neutral:hex.optional(),
  labels:z.boolean().optional(), thresholds:z.array(z.number()).min(1).max(12).optional(),
  colors:z.array(hex).min(2).max(13).optional(),
}).nullable().optional().describe('top/bottom count N ranks observations by Y series, others muted. focus highlights a series. scale uses editor numeric scale, bins disables it and uses increasing thresholds with N+1 colors. null resets.')
export function highlight(config: ChartConfig, table: DataTable, rule: NonNullable<z.infer<typeof emphasis>>, fixedWidth=false, styles:ChartConfig['seriesStyles']={}) {
  const { mode, count=3, accent='#0069A6', neutral='#B6BEC7', labels=true, thresholds, colors } = rule
  const fields = config.yFields
  const field = rule.series ?? (fields.length===1 ? fields[0] : undefined)
  if (!field || !fields.includes(field) || config.seriesField) throw Error('Specify a Y column. Use wide data for emphasis.')
  if (!['line','step-line','spline','bar','horizontal-bar','scatter','bubble'].includes(config.kind)) throw Error('Use a line, bar or scatter chart for emphasis')
  if (mode==='scale' || mode==='bins') {
    if (thresholds?.some((v,i)=>i>0 && v<=thresholds[i-1]) || (colors && colors.length !== (thresholds?.length ?? 0)+1)) throw Error('Use ascending thresholds and one more color than thresholds')
    config.colorEncoding = { mode:'bins', field, thresholds, binColors:colors,
      ...(mode==='scale' && { numericScale:{mode:'linear' as const} }),
      lineTransition:'hard', barTransition:'hard', scatterTransition:'hard' }
    config.showLegend = true
    return []
  }
  config.seriesStyles = { ...config.seriesStyles }
  for (const [index,name] of fields.entries()) {
    const color = name===field ? (mode==='focus' ? accent : neutral)
      : ['#858A92','#A68978','#819D91','#968CA6','#868E9D','#AA925C'][index%6]
    const style = { ...config.seriesStyles[name], color }
    if(mode==='focus' && fields.length>1 && ['line','step-line','spline'].includes(config.kind)){
      // AddTwo 32/36. Keep explicit choices, including hidden markers.
      style.lineWidth = styles?.[name]?.lineWidth ?? (name===field ? 4 : 2)
      if(name!==field) style.showMarker = styles?.[name]?.showMarker ?? false
    }
    config.seriesStyles[name] = style
  }
  if (mode==='focus') return []
  const ranked = table.rows.flatMap((r,i)=>typeof r[field]==='number' && r[config.xField]!=null ? [{value:r[field],row:i+1}] : [])
    .sort((a,b)=>mode==='top' ? b.value-a.value : a.value-b.value)
  if (ranked.length<count) throw Error('Not enough observations for requested count')
  config.showValues = false
  if (config.kind==='bar' && ranked.length*60 > (config.canvasWidth ?? 1000)) {
    if (!fixedWidth) config.canvasWidth=Math.min(1800,Math.max(config.canvasWidth ?? 1000, ranked.length*55))
    config.valueLabelPosition='top'
    config.valueText={...config.valueText,size:14}
  }
  return ranked.slice(0,count).map(({row})=>({row, series:field, color:accent, showLabel:labels, markerSize:10}))
}
