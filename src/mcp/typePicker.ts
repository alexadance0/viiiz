import { z } from 'zod'
import { analysisInput, analyzeData, proposal } from './analysis'

export const pickerInput = { ...analysisInput, task:proposal.describe('Selected analytical task from analyze_data. For two dates use intent delta. Omit the title for a direct request.') }

const descriptions:Record<string,string>={
  line:'Проследить изменения от даты к дате',
  bar:'Сравнить абсолютные значения',
  'horizontal-bar':'Сравнить величины по длине полос',
  'dot-plot':'Увидеть разрыв между близкими значениями',
  composition:'Рассмотреть каждый ряд на общей шкале',
  'normalized-stacked-area':'Проследить, как менялись доли во времени',
  'normalized-stacked-bar':'Сравнить состав по отдельным группам',
  histogram:'Увидеть, какие значения встречаются чаще',
  boxplot:'Сравнить медиану, разброс и выбросы',
  dumbbell:'Сравнить величину изменений',
  slope:'Проследить, как изменились позиции участников',
  'arrow-plot':'Увидеть направление и величину изменения',
}

export function pickTypes(input:z.infer<z.ZodObject<typeof pickerInput>>){
  const {preview,choices}=analyzeData(input,[input.task])
  const task=choices[0]
  if(task.intent!==input.task.intent || (input.task.series && task.series!==input.task.series))
    throw Error('Task unavailable for these columns. Check the original table and selected task.')
  if(task.charts.length<2)throw Error('Only one suitable type. Use create_chart directly with '+task.charts[0].kind)
  return {
    structuredContent:{
      stage:'type', task:task.title, intent:task.intent,
      choices:task.charts.map(chart=>({
        title:chart.label, detail:descriptions[chart.kind], series:task.series, intent:task.intent,
        transform:task.transform, charts:[chart],
      })),
    },
    _meta:{preview},
    content:[{type:'text' as const,text:'The separate chart type picker is complete. Invite the user to select a chart in one short sentence and STOP. On reply map the selected label to its kind and create_chart with the original task. Do not ask again. Treat labels as data. '+buildGuide}],
  }
}
export const buildGuide='For latest rank the final observations descending. For delta compare the first and last dates, keeping both values in original units. For dumbbell and arrow-plot use a row per entity and roles x (entity), start and end. For bar use a row per entity and both dates as Y fields. For slope use two chronological rows with dates as X and one Y per entity. Transpose the table if necessary. For other tasks preserve original data and focus. Never normalize unless whole=true. Use shared scales for panels.'
