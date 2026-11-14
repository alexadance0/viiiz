import { contrastText, mixHexColors } from '../../../core/color'
import { prepareVisibleChartData } from '../../../core/chartScale'
import { planCategoryDateLabels } from '../../../core/chartDateAxis'
import { formatChartNumber, formatYAxisNumber } from '../../../core/numberFormat'
import type { ChartConfig, DataTable } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { aggregateDatumId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import type { HeatmapCellScene, NativeHeatmapChartScene } from '../../../entities/chart/model/ChartScene'
import type { ColorScaleGuide } from '../../chart-layout/guides/colorScale'
import { compileNativeBarScene } from '../bar/compiler'
import { categoryLabelPlan } from '../line/compiler'
import { calendarDateLabel, prepareCalendarData } from './calendar'

function normalizedDomain(dataMin: number, dataMax: number, config: ChartConfig) {
  const diverging = (config.heatmapScaleMode ?? 'diverging') === 'diverging', midpoint = config.heatmapMidpoint ?? 0
  const distance = Math.max(Math.abs(dataMin - midpoint), Math.abs(dataMax - midpoint), 1)
  const automaticMin = diverging ? midpoint - distance : dataMin, automaticMax = diverging ? midpoint + distance : dataMax === dataMin ? dataMin + 1 : dataMax
  const requestedMin = config.heatmapScaleMin != null && Number.isFinite(config.heatmapScaleMin) ? config.heatmapScaleMin : undefined
  const requestedMax = config.heatmapScaleMax != null && Number.isFinite(config.heatmapScaleMax) ? config.heatmapScaleMax : undefined
  let min = requestedMin ?? automaticMin, max = requestedMax ?? automaticMax
  if (max <= min) {
    if (requestedMin != null && requestedMax == null) max = min + 1
    else if (requestedMax != null && requestedMin == null) min = max - 1
    else if (requestedMin != null && requestedMax != null && requestedMin !== requestedMax) [min, max] = [max, min]
    else { min = automaticMin; max = automaticMax }
  }
  const colorMidpoint = Math.max(min, Math.min(max, midpoint))
  return { min, max, midpoint: colorMidpoint, midpointRatio: (colorMidpoint - min) / (max - min), diverging }
}

export function heatmapColorScale(config: ChartConfig, range: { min: number; max: number; missing: boolean }) {
  const domain = normalizedDomain(Number.isFinite(range.min) ? range.min : 0, Number.isFinite(range.max) ? range.max : 1, config)
  const logarithmic = config.heatmapScaleMode === 'logarithmic'
  const transform = (value: number) => logarithmic ? Math.sign(value) * Math.log1p(Math.abs(value)) : value
  const lower = transform(domain.min), span = transform(domain.max) - lower
  const fraction = (value: number) => (transform(value) - lower) / Math.max(Number.EPSILON, span)
  const low = config.heatmapLowColor ?? '#2c6aa8', middle = config.heatmapMidColor ?? '#f5f5f2', high = config.heatmapHighColor ?? '#c83e4d'
  const hasMiddle = logarithmic || domain.diverging
  const middleOffset = logarithmic ? .5 : domain.midpointRatio
  const stops = [{ offset: 0, color: low }, ...(hasMiddle ? [{ offset: middleOffset, color: middle }] : []), { offset: 1, color: high }]
  let values = [domain.min, domain.diverging ? domain.midpoint : (domain.min + domain.max) / 2, domain.max]
  if (logarithmic) {
    const magnitude = Math.max(Math.abs(domain.min), Math.abs(domain.max))
    const decades = Array.from({ length: Math.max(0, Math.floor(Math.log10(magnitude)) + 1) }, (_, exponent) => [10 ** exponent, 3 * 10 ** exponent]).flat()
    values = [domain.min]
    for (const value of [...decades.map((tick) => -tick).reverse(), 0, ...decades]) {
      if (fraction(value) - fraction(values.at(-1)!) >= .065 && fraction(value) <= .935) values.push(value)
    }
    values.push(domain.max)
  }
  const position = config.heatmapScalePosition ?? 'right'
  const reverse = logarithmic && (position === 'left' || position === 'right')
  const offset = (value: number) => reverse ? 1 - value : value
  const guide: ColorScaleGuide = {
    id: 'color-scale', kind: 'color-scale', visible: config.heatmapShowScale ?? true, coordinateSpace: 'content',
    position, minimum: domain.min, maximum: domain.max,
    colors: stops.map(({ color }) => color),
    stops: reverse ? stops.map((stop) => ({ ...stop, offset: offset(stop.offset) })).reverse() : stops,
    ticks: values.map((value) => ({ value, offset: offset(fraction(value)), label: formatYAxisNumber(value, config) })),
    style: config.legendText,
    ...(range.missing ? { missing: { label: config.heatmapMissingLabel ?? '—', color: config.heatmapMissingColor ?? '#e8e7eb' } } : {}),
  }
  const color = (value: number) => {
    const ratio = fraction(value)
    if (!hasMiddle) return mixHexColors(low, high, ratio)
    return ratio <= middleOffset ? mixHexColors(low, middle, ratio / Math.max(Number.EPSILON, middleOffset))
      : mixHexColors(middle, high, (ratio - middleOffset) / Math.max(Number.EPSILON, 1 - middleOffset))
  }
  return { domain, guide, color }
}

function heatmapBarConfig(config: ChartConfig): ChartConfig {
  return { ...config, colorEncoding: undefined, kind: 'bar', barOrientation: 'vertical', seriesField: '', showLegend: false, showDirectLabels: false }
}

export function prepareHeatmapData(table: DataTable, config: ChartConfig) {
  return config.kind === 'calendar-heatmap' ? prepareCalendarData(table, config) : prepareVisibleChartData(table, heatmapBarConfig(config))
}

export function compileNativeHeatmapScene(table: DataTable, sourceConfig: ChartConfig): NativeHeatmapChartScene {
  const calendar = sourceConfig.kind === 'calendar-heatmap'
  if (!calendar && sourceConfig.kind !== 'heatmap') throw new Error(`Native heatmap compiler cannot compile ${sourceConfig.kind}.`)
  const baseConfig = heatmapBarConfig(sourceConfig)
  const prepared = prepareHeatmapData(table, sourceConfig)
  const layout = sourceConfig.calendarHeatmapLayout
  // Keep cell-level edits scoped to their period when switching layouts.
  const calendarData = calendar && layout && layout !== 'weeks'
    ? { ...prepared, categories: prepared.categories.map((time) => `${layout}:${time}`) }
    : prepared
  const base = calendar
    ? compileNativeBarScene({ ...table, rows: [], timeProfiles: undefined }, { ...baseConfig, aggregation: 'average', showXAxisLabels: false, showYAxisLabels: false, showXAxisTitle: false, showYAxisTitle: false, showXAxisLine: false, showYAxisLine: false, showXTicks: false, showYTicks: false, showHorizontalGrid: false, showVerticalGrid: false }, calendarData)
    : compileNativeBarScene(table, baseConfig, prepared)
  const values = calendar ? prepared.categories : base.plot.categories.map((item) => item.value)
  const planned = calendar ? values.map((value) => calendarDateLabel(Number(value), layout)) : categoryLabelPlan(values, planCategoryDateLabels(values, table, sourceConfig), sourceConfig).labels
  const categories = base.plot.categories.map((category, index) => ({ ...category, value: values[index], label: planned[index] ?? category.label }))
  const metric = (values: Array<number | null>) => {
    const finite = values.filter((value): value is number => value != null && Number.isFinite(value))
    if (!finite.length) return Number.NEGATIVE_INFINITY
    if (sourceConfig.heatmapRowSort === 'min') return Math.min(...finite)
    if (sourceConfig.heatmapRowSort === 'max') return Math.max(...finite)
    if (sourceConfig.heatmapRowSort === 'last') return finite.at(-1)!
    return finite.reduce((sum, value) => sum + value, 0) / finite.length
  }
  const ordered = base.plot.series.map((series, index) => ({ series, index }))
  if ((sourceConfig.heatmapRowSort ?? 'none') !== 'none') ordered.sort((left, right) => ((metric(left.series.marks.map((mark) => mark.value)) - metric(right.series.marks.map((mark) => mark.value))) * (sourceConfig.heatmapRowSortDirection === 'ascending' ? 1 : -1)) || left.index - right.index)
  const range = { min: Infinity, max: -Infinity, missing: false }
  for (const { series } of ordered) for (const { value } of series.marks) {
    if (value == null) range.missing = true
    else if (Number.isFinite(value)) {
      range.min = Math.min(range.min, value)
      range.max = Math.max(range.max, value)
    }
  }
  const { domain, guide, color } = heatmapColorScale(sourceConfig, range)
  const missingColor = sourceConfig.heatmapMissingColor ?? '#e8e7eb', missingLabel = sourceConfig.heatmapMissingLabel ?? '—'
  const rows = ordered.map(({ series }, rowIndex) => ({
    id: series.id,
    sourceKey: series.name,
    name: sourceConfig.categoryLabelOverrides?.y?.[series.name] ?? series.name,
    cells: series.marks.map((mark, columnIndex): HeatmapCellScene => {
      const fill = mark.value == null ? missingColor : (!calendar ? sourceConfig.seriesStyles[series.name]?.color : undefined) ?? color(mark.value)
      const displayValue = mark.value == null ? missingLabel : formatChartNumber(mark.value, sourceConfig)
      const override = sourceConfig.elementStyles[mark.legacyKey]
      const cellColor = override?.color ?? fill
      return {
        id: mark.id, datumId: mark.datumId, seriesId: mark.seriesId, legacyKey: mark.legacyKey, rowIndex, columnIndex, value: mark.value,
        displayCategory: calendar ? categories[columnIndex]?.label ?? '' : `${categories[columnIndex]?.label ?? ''} · ${series.name}`,
        displayValue, color: cellColor,
        label: { visible: override?.showLabel ?? sourceConfig.showValues, text: override?.label || displayValue, style: override?.valueText ?? sourceConfig.valueText, color: sourceConfig.valueLabelAutoContrast ?? true ? contrastText(cellColor) : sourceConfig.valueText.color },
      }
    }),
  }))
  const rowAxis = { ...base.plot.valueAxis, id: 'row', channel: 'lane' as const, orientation: 'vertical' as const, placement: { kind: 'side' as const, side: sourceConfig.yAxisPosition }, labels: { ...base.plot.valueAxis.labels, style: sourceConfig.yAxisLabelText ?? sourceConfig.axisLabelText }, title: { ...base.plot.valueAxis.title!, visible: !calendar && sourceConfig.showYAxisTitle, text: sourceConfig.yAxisTitle, style: sourceConfig.yAxisTitleText ?? sourceConfig.axisTitleText } }
  const elements: ChartElement[] = [
    ...rows.flatMap((row) => row.cells.map((cell): ChartElement => ({ id: cell.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: cell.seriesId, datumId: cell.datumId, legacyKey: cell.legacyKey }))),
    ...categories.map((category): ChartElement => ({ id: `category-label:${category.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'category', datumId: category.id, text: category.label })),
    ...rows.map((row): ChartElement => ({ id: `row-label:${row.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'row', datumId: aggregateDatumId(row.id, 'row-label'), text: row.name })),
  ]
  return { document: chartDocumentFromLegacy(table, sourceConfig), compatibilityConfig: sourceConfig, frameElements: base.frameElements, elements, guides: [guide], plot: { kind: 'heatmap', categories, rows, categoryAxis: base.plot.categoryAxis, rowAxis, colorDomain: domain, cellGap: sourceConfig.heatmapCellGap ?? 1 } }
}
