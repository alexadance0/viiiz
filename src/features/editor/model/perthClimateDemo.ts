import type { ChartConfig, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { dualAxisSettings } from '../../chart-types/dual-axis/config'
import data from './data/perthClimate.json'

const month = 'Месяц', rain = 'Осадки', maximum = 'Средний максимум', minimum = 'Средний минимум'
export const perthClimateDemoTable: DataTable = {
  name: 'Осадки и температура — Перт',
  columns: [month, rain, maximum, minimum],
  rows: data.months.map((row) => ({ [month]: row.month, [rain]: row.rainfall, [maximum]: row.maximumTemperature, [minimum]: row.minimumTemperature })),
}
export function createPerthClimateDemoConfig(): ChartConfig {
  const defaults = createDefaultChartConfig(), settings = dualAxisSettings(defaults)
  return {
    ...defaults, kind: 'dual-axis', xField: month, yField: rain, yFields: [rain, maximum, minimum], seriesField: '',
    preferredDataSelection: { xField: month, yFields: [rain, maximum, minimum], seriesField: '' },
    title: 'Зима в Перте — сезон дождей', subtitle: 'Перт, Австралия · многолетние месячные средние',
    note: 'Температура: средние суточных максимумов и минимумов, 1994–2026. Осадки: 1993–2026. Данные на 01.09.2026.',
    source: 'Источник: Australian Bureau of Meteorology · Perth Metro, станция 009225',
    xAxisTitle: month, showXAxisTitle: false, showYAxisTitle: true, showLegend: true, showDirectLabels: false,
    showHorizontalGrid: false, showYTicks: true, tickLength: 6, numberDecimals: 1, xAxisLabelRotate: 0,
    dualAxis: {
      ...settings, matchColors: true,
      left: { ...settings.left, axis: { yAxisTitle: 'Осадки, мм', yAxisMin: 0, yAxisMax: 160, yAxisStep: 40, numberDecimals: 1, numberSuffix: '', valueLabelAffixesLinked: false, valueLabelSuffix: ' мм' } },
      right: { ...settings.right, axis: { yAxisTitle: 'Температура, °C', yAxisMin: 0, yAxisMax: 35, yAxisStep: 5, numberDecimals: 1, numberSuffix: '', valueLabelAffixesLinked: false, valueLabelSuffix: ' °C' } },
    },
    seriesStyles: {
      [rain]: { dualAxisSide: 'left', color: '#1677a6' },
      [maximum]: { dualAxisSide: 'right', color: '#bd4b12', lineWidth: 3 },
      [minimum]: { dualAxisSide: 'right', color: '#9a4d74', lineWidth: 3, lineType: 'dashed' },
    },
  }
}
