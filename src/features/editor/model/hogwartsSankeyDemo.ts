import type { ChartConfig, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'

export const hogwartsSankeyDemoName = 'Гарри Поттер · Санкей'

const sourceField = 'По чертам характера'
const targetField = 'По выбору фанатов'
const valueField = 'Доля фанатов'

// YouGov, question harrypotter3, page 3. Each row below is a trait group.
// https://ygo-assets-websites-editorial-emea.yougov.net/documents/Results_for_Internal_Harrypotterbones_258_23.6.2017.pdf#page=3
const houses = [
  { name: 'Гриффиндор', color: '#a03c47', weight: 44, choices: [50, 14, 16, 20] },
  { name: 'Пуффендуй', color: '#9b6a17', weight: 553, choices: [62, 17, 16, 5] },
  { name: 'Когтевран', color: '#405f9e', weight: 406, choices: [52, 14, 25, 9] },
  { name: 'Слизерин', color: '#2f745a', weight: 62, choices: [52, 15, 14, 20] },
]

const traitNode = (name: string) => `${name} · по чертам`
const choiceNode = (name: string) => `${name} · по выбору`

export function createHogwartsSankeyDemo() {
  const totalWeight = houses.reduce((sum, house) => sum + house.weight, 0)
  const table: DataTable = {
    name: hogwartsSankeyDemoName,
    columns: [sourceField, targetField, valueField],
    rows: houses.flatMap((house) => {
      const choiceTotal = house.choices.reduce((sum, value) => sum + value, 0)
      return houses.map((target, index) => ({
        [sourceField]: traitNode(house.name),
        [targetField]: choiceNode(target.name),
        // Normalize the published rounded percentages within each group.
        [valueField]: 100 * (house.weight / totalWeight) * (house.choices[index] / choiceTotal),
      }))
    }),
  }

  const defaults = createDefaultChartConfig()
  const config: ChartConfig = {
    ...defaults,
    kind: 'sankey',
    xField: sourceField, sankeyTargetField: targetField, yField: valueField, yFields: [valueField],
    preferredDataSelection: { xField: sourceField, yFields: [valueField], seriesField: '' },
    aggregation: 'sum',
    title: 'Пуффендуй по характеру,\nГриффиндор по выбору',
    subtitle: 'Факультет по чертам характера слева, по выбору самих фанатов справа',
    note: '', showNote: false,
    source: 'Данные: YouGov, июнь 2017, взвешенная база 1 064 фаната книг или фильмов',
    canvasPreset: 'presentation-standard', canvasWidth: 1000, canvasHeight: 750, canvasBackground: '#faf6ee',
    canvasMarginTop: 35, canvasMarginBottom: 32, canvasMarginLeft: 38, canvasMarginRight: 38,
    headerPlotGap: 34, plotFooterGap: 30,
    titleText: { ...defaults.titleText, fontFamily: 'Georgia', size: 40, color: '#322627' },
    subtitleText: { ...defaults.subtitleText, fontFamily: 'PT Sans, sans-serif', size: 22, color: '#5d5051' },
    sourceText: { ...defaults.sourceText, fontFamily: 'PT Sans, sans-serif', size: 16, color: '#5d5051' },
    valueText: { ...defaults.valueText, fontFamily: 'PT Sans, sans-serif', size: 19, weight: 700, color: '#322627' },
    showValues: true,
    numberDecimals: 0,
    sankeyValueFormat: 'percent', sankeyLabelPosition: 'outside', sankeyLabelColorByCategory: true,
    sankeyCompactLabels: true,
    sankeyNodeAlign: 'left', sankeyNodeWidth: 20, sankeyNodeGap: 23,
    sankeyLinkColor: 'source', sankeyLinkOpacity: .49, sankeyCurvature: .52,
    elementStyles: Object.fromEntries(houses.flatMap(({ name, color }) =>
      [traitNode(name), choiceNode(name)].map((node) => [`sankey-node:${node}`, { color, label: name }]),
    )),
  }
  return { table, config }
}
