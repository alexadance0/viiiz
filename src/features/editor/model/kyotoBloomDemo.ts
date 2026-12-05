import type { ChartConfig, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { seriesId } from '../../../entities/chart/model/ChartElement'
import { smoothingLayerId } from '../../chart-types/smoothing/compiler'
import days from './data/kyotoBloomDays.json'

export const kyotoBloomDemoName = 'Сакура в Киото'

// Yasuyuki Aono and collaborators, via Our World in Data (CC BY).
// https://ourworldindata.org/grapher/date-of-the-peak-cherry-tree-blossom-in-kyoto
const firstYear = 812
const xField = 'Год'
const yField = 'Пик цветения'
const color = '#b83765'

export function createKyotoBloomDemo() {
  const table: DataTable = {
    name: kyotoBloomDemoName,
    columns: [xField, yField],
    rows: days.map((day, index) => ({
      [xField]: new Date(firstYear + index, 0, 1),
      [yField]: day,
    })),
  }
  const defaults = createDefaultChartConfig()
  const series = seriesId('measure', yField)
  const config: ChartConfig = {
    ...defaults,
    kind: 'moving-average-scatter',
    xField, yField, yFields: [yField],
    preferredDataSelection: { xField, yFields: [yField], seriesField: '' },
    title: 'Сакура в Киото стала зацветать раньше',
    subtitle: 'Дата пика цветения горной сакуры в Киото, 812–2025',
    note: 'Среднее за 20 лет показано для окон с пятью наблюдениями и более. В високосные годы подписи дат могут отличаться на день.',
    source: 'Данные: Ясуюки Аоно и соавторы, Our World in Data · CC BY',
    titleText: { ...defaults.titleText, size: 45 },
    subtitleText: { ...defaults.subtitleText, size: 24 },
    noteText: { ...defaults.noteText, size: 16 },
    sourceText: { ...defaults.sourceText, size: 16 },
    canvasPreset: 'presentation-standard', canvasWidth: 1000, canvasHeight: 750,
    canvasMarginTop: 32, canvasMarginRight: 42, canvasMarginBottom: 28, canvasMarginLeft: 38,
    dateLabelFormat: 'year-full', dateAxisStepUnit: 'year', xAxisStep: 200,
    movingAverageWindow: 20, movingAverageMinObservations: 5, movingAverageDayOfYear: true, movingAverageRawOpacity: .25,
    color, palette: [color],
    seriesStyles: { [yField]: { color, lineWidth: 3.6, markerSize: 7 } },
    yAxisMin: 80, yAxisMax: 125, yAxisStep: 10,
    gridColor: '#d8d2d6', gridType: 'dashed',
    showLegend: true, legendPosition: 'bottom',
    legendItemOverrides: {
      [`legend:${smoothingLayerId(series, 'raw')}`]: { label: 'Наблюдение за год' },
      [`legend:${smoothingLayerId(series, 'moving-average')}`]: { label: 'Среднее за 20 лет' },
    },
  }
  return { table, config }
}
