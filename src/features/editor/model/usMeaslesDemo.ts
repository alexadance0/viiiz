import type { ChartConfig, ChartDecoration, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { compileNativeHeatmapScene } from '../../chart-types/heatmap/compiler'
import { resolveNativeHeatmapScene } from '../../chart-types/heatmap/layout'
import rates from './data/usMeaslesRates.json'

// Restrict the series to the 50 states and years shown in OWID's reference chart.
// https://ourworldindata.org/grapher/reported-measles-case-rate-by-state-in-the-united-states
const startYear = 1929
const yearField = 'Год'
const states = Object.keys(rates)
const stateRates = Object.entries(rates)

export const usMeaslesDemoTable: DataTable = {
  name: 'Корь и вакцинация в США',
  columns: [yearField, ...states],
  rows: Array.from({ length: 2022 - startYear + 1 }, (_, index) => ({
    [yearField]: new Date(startYear + index, 0, 1),
    ...Object.fromEntries(stateRates.map(([state, values]) => [state, values[index]])),
  })),
}

const milestones = [
  { year: 1963, label: '1963 · В США лицензирована первая вакцина против кори', align: 'right', lift: 56, width: 236 },
  { year: 1971, label: '1971 · Лицензирована комбинированная вакцина КПК', align: 'center', lift: 107, width: 236 },
  { year: 1980, label: 'К 1980 · Во всех штатах действуют требования к вакцинации при поступлении в школу', align: 'left', lift: 74, width: 310 },
] as const

export function createUsMeaslesDemoConfig(): ChartConfig {
  const defaults = createDefaultChartConfig()
  const decorations: ChartDecoration[] = []
  const config: ChartConfig = {
    ...defaults,
    kind: 'heatmap', xField: yearField, yField: states[0], yFields: states, seriesField: '', aggregation: 'average',
    canvasPreset: 'custom', canvasWidth: 1600, canvasHeight: 1120,
    canvasMarginLeft: 34, canvasMarginRight: 36, canvasMarginTop: 28, canvasMarginBottom: 26,
    title: 'Как вакцинация изменила заболеваемость корью в США',
    subtitle: 'Зарегистрированные случаи на 100 000 жителей · 1929–2022 · логарифмическая цветовая шкала',
    titleText: { ...defaults.titleText, size: 44, fontFamily: 'Georgia, serif' },
    subtitleText: { ...defaults.subtitleText, size: 20 },
    headerPlotGap: 130, plotFooterGap: 18,
    showTitle: true, showSubtitle: true, showNote: false, showSource: true, showLegend: false, showValues: false,
    note: '', source: 'Данные · Our World in Data, Project Tycho, CDC и Бюро переписи США. Исторические отметки · CDC.',
    sourceText: { ...defaults.sourceText, size: 14 },
    dateLabelFormat: 'year-full', dateAxisStepUnit: 'year', xAxisStep: 10,
    showXAxisTitle: false, showYAxisTitle: false, showXAxisLabels: true, showYAxisLabels: true,
    showXAxisLine: false, showYAxisLine: false, showXTicks: false, showYTicks: false,
    showHorizontalGrid: false, showVerticalGrid: false,
    xAxisLabelText: { ...defaults.axisLabelText, size: 16 }, yAxisLabelText: { ...defaults.axisLabelText, size: 14, lineHeight: 100 },
    legendText: { ...defaults.legendText, size: 15 },
    heatmapScaleMode: 'logarithmic', heatmapScaleMin: 0, heatmapScaleMax: 3500,
    heatmapLowColor: '#ffffd9', heatmapMidColor: '#40a9bf', heatmapHighColor: '#081d58',
    heatmapMissingColor: '#e5e7eb', heatmapMissingLabel: 'Нет данных', heatmapCellGap: 0.8, heatmapScalePosition: 'right', heatmapShowScale: true,
    decorations,
  }
  const scene = resolveNativeHeatmapScene(compileNativeHeatmapScene(usMeaslesDemoTable, config))
  const { plot } = scene.geometry
  const accent = '#a52563'
  for (const { year, label, align, lift, width } of milestones) {
    const index = scene.plot.categories.findIndex(({ value }) => value instanceof Date && value.getFullYear() === year)
    const cell = scene.plot.rows[0].cells[index]
    const bounds = scene.geometry.heatmap.cells[cell.id]
    const x = bounds.x + bounds.width / 2
    const y = plot.y - lift
    const id = `measles-${year}`
    config.annotations.push({
      id, x: x - (align === 'right' ? width + 10 : align === 'center' ? width / 2 : -10),
      y, width, textAlign: align, fontFamily: defaults.titleText.fontFamily, fontSize: 16,
      backgroundColor: 'transparent', borderColor: 'transparent', html: `<strong>${label}</strong>`,
      fragments: [{ id: `${id}-text`, text: label, color: accent, bold: true, italic: false }],
    })
    const lineStart = align === 'center' ? y + 68 : y + 12
    decorations.push({
      id: `${id}-marker`, name: String(year), type: 'vertical-line', x, y: lineStart, width: 0,
      height: plot.y + plot.height - lineStart, color: accent, lineWidth: 2.5, opacity: 1, lineType: 'solid',
    })
  }
  return config
}
