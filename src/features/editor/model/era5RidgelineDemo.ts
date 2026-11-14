import { mixHexColors } from '../../../core/color'
import type { ChartConfig, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { compileNativeDistributionScene } from '../../chart-types/distribution/compiler'
import { resolveNativeDistributionScene } from '../../chart-types/distribution/layout'
import dailyAnomalies from './data/era5DailyAnomalies.json'

// Copernicus Climate Pulse ERA5 daily anomalies relative to 1991–2020, in milli-°C.
// https://sites.ecmwf.int/data/climatepulse/data/series/era5_daily_series_2t_global.csv
const firstYear = 1940
const preindustrialOffset = 880
const dateField = 'Дата'
const yearField = 'Год'
const valueField = 'Аномалия температуры'
const era5RidgelineDemoName = 'Температура Земли по дням'
const canvasColor = '#f4f0e8'
const annualMean = (anomalies: number[]) => (anomalies.reduce((sum, value) => sum + value, 0) / anomalies.length + preindustrialOffset) / 1000

export function createEra5RidgelineDemo() {
  const table: DataTable = {
    name: era5RidgelineDemoName,
    columns: [dateField, yearField, valueField],
    textColumns: [yearField],
    rows: dailyAnomalies.flatMap((anomalies, index) => {
      const year = firstYear + index
      return anomalies.map((anomaly, day) => ({
        [dateField]: new Date(year, 0, day + 1),
        [yearField]: String(year),
        [valueField]: (anomaly + preindustrialOffset) / 1000,
      }))
    }),
  }
  const categoryStyles = Object.fromEntries(dailyAnomalies.map((anomalies, index) => {
    const mean = annualMean(anomalies)
    const color = mean < .72
      ? mixHexColors('#20538e', '#98b1c5', (mean - .02) / .7)
      : mixHexColors('#98b1c5', '#d7633d', (mean - .72) / .6)
    return [String(firstYear + index), { color }]
  }))
  const defaults = createDefaultChartConfig()
  const config: ChartConfig = {
    ...defaults,
    kind: 'ridgeline', xField: dateField, yField: valueField, yFields: [valueField],
    distributionGroupField: yearField, distributionLayoutMode: 'categories',
    distributionCategoryStyles: categoryStyles,
    categoryLabelOverrides: { y: Object.fromEntries(Object.keys(categoryStyles).map((year) => [year, Number(year) % 10 === 0 ? year : ''])) },
    distributionBandwidth: .075, distributionWidth: 90, distributionRidgelineOverlap: 285,
    distributionDensityFillOpacity: 1, distributionShowMedian: false,
    seriesStyles: { [valueField]: { lineWidth: 1.3, borderColor: canvasColor } },
    canvasPreset: 'custom', canvasWidth: 960, canvasHeight: 1160, canvasBackground: canvasColor,
    canvasMarginLeft: 42, canvasMarginRight: 42, canvasMarginTop: 38, canvasMarginBottom: 30,
    title: 'Какими были дни каждого года',
    subtitle: 'Распределение суточных аномалий температуры Земли · 1940–2020',
    note: 'Отклонения от уровня 1850–1900 приближённые: к суточным аномалиям относительно 1991–2020 прибавлено 0,88 °C.',
    source: 'Данные · Copernicus Climate Pulse, ERA5 (C3S / ECMWF). Визуальный референс · celsius.earth.',
    showTitle: true, showSubtitle: true, showNote: true, showSource: true, showLegend: false,
    titleText: { ...defaults.titleText, size: 47, color: '#212c36' },
    subtitleText: { ...defaults.subtitleText, size: 21, color: '#505b65' },
    noteText: { ...defaults.noteText, size: 13, color: '#505b65' },
    sourceText: { ...defaults.sourceText, size: 13, color: '#505b65' },
    showHorizontalGrid: false, showVerticalGrid: true, gridColor: '#dcd8cf',
    showXAxisLine: false, showYAxisLine: false, showXTicks: false, showYTicks: false,
    showXAxisTitle: true, xAxisTitle: 'Суточная аномалия температуры, °C', showYAxisTitle: false,
    yAxisMin: -.5, yAxisMax: 2.2, yAxisStep: .5, numberDecimals: 1,
    xAxisLabelText: { ...defaults.axisLabelText, size: 15, color: '#505b65' },
    yAxisLabelText: { ...defaults.axisLabelText, size: 15, color: '#505b65' },
    headerPlotGap: 36, plotFooterGap: 28,
  }
  const { geometry: { plot }, plot: { valueDomain } } = resolveNativeDistributionScene(compileNativeDistributionScene(table, config))
  config.decorations = [1.5, 2].map((threshold) => ({
    id: `era5-threshold-${threshold}`, name: `+${threshold.toLocaleString('ru-RU')} °C`, type: 'vertical-line',
    x: plot.x + (threshold - valueDomain.min) / (valueDomain.max - valueDomain.min) * plot.width,
    y: plot.y, width: 0, height: plot.height, color: '#ad593f', lineWidth: 1.5, opacity: .65, lineType: 'dashed',
  }))
  const latest = dailyAnomalies.at(-1)!
  const latestYear = firstYear + dailyAnomalies.length - 1
  const mean = annualMean(latest)
  const warmDays = latest.filter((value) => value + preindustrialOffset >= 1500).length / latest.length
  const headline = `${latestYear} · В среднем +${mean.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} °C`
  const detail = `${warmDays.toLocaleString('ru-RU', { style: 'percent', maximumFractionDigits: 0 })} дней с аномалией от +1,5 °C`
  const calloutWidth = 290
  config.annotations = [{
    id: 'era5-latest-year', x: plot.x + plot.width - calloutWidth, y: plot.y + 8, width: calloutWidth,
    textAlign: 'right', fontFamily: defaults.titleText.fontFamily, fontSize: 16,
    backgroundColor: canvasColor, borderColor: 'transparent',
    html: `<strong>${headline}</strong><br>${detail}`,
    fragments: [
      { id: 'era5-headline', text: `${headline}\n`, color: '#8a402b', bold: true, italic: false },
      { id: 'era5-detail', text: detail, color: '#505b65', bold: false, italic: false },
    ],
  }]
  return { table, config }
}
