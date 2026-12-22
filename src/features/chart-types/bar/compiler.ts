import { numericColorDomain, numericColorSettings } from '../../../core/numericColorScale'
import { getSeriesColor } from '../../../core/seriesColor'
import { barLabelPosition, barSeriesGap } from '../../../core/chartLabels'
import { prepareReferenceLines } from '../../../core/referenceLines'
import { supportsValueLabelsAboveGrid } from '../../../core/chartKinds'
import { firstSourceRowIndex, type PreparedChartData } from '../../../core/chartData'
import { planCategoryDateLabels, planCategoryDateTicks, planDateAxisTicks } from '../../../core/chartDateAxis'
import { prepareVisibleChartData, niceNumericScale, orderedBounds } from '../../../core/chartScale'
import { formatChartNumber } from '../../../core/numberFormat'
import { seriesLegendItemId } from '../../../core/legend'
import { formatTimeValue } from '../../../core/timeFrequency'
import type { ChartConfig, ChartKind, DataTable, DataValue } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { aggregateDatumId, markElementId, rawDatumId, seriesId, syntheticDatumId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import type { BarMarkScene, BarSeriesScene, NativeBarChartScene } from '../../../entities/chart/model/ChartScene'
import type { AxisSpec } from '../../chart-layout/axisLayout'
import type { GuideSpec } from '../../chart-layout/guides/types'
import { aggregateColorValue, colorRowGroups, colorRowGroupKey, createColorEncoding } from '../../../core/colorEncoding'

export const NATIVE_BAR_KINDS = ['bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar'] as const
export type NativeBarKind = typeof NATIVE_BAR_KINDS[number]
export const isNativeBarKind = (kind: ChartKind): kind is NativeBarKind => (NATIVE_BAR_KINDS as readonly ChartKind[]).includes(kind)

const typed = (value: DataValue) => value instanceof Date ? `date:${value.toISOString()}` : `${typeof value}:${String(value ?? '')}`
export const legacyBarElementKey = (series: string, category: DataValue) => `${series}\u001f${category instanceof Date ? category.toISOString() : typed(category)}`
const coordinate = (value: DataValue, index: number) => value instanceof Date ? value.toISOString() : `${index}:${String(value ?? '')}`

const stacking = (kind: NativeBarKind) => kind.includes('normalized') ? 'normalized' : kind.includes('stacked') ? 'stacked' : 'none'
const horizontal = (kind: NativeBarKind) => kind.startsWith('horizontal-')
const axis = (input: Pick<AxisSpec, 'id' | 'channel' | 'orientation' | 'placement' | 'line' | 'ticks' | 'labels' | 'title'>): AxisSpec => input

export function compileNativeBarScene(table: DataTable, sourceConfig: ChartConfig, preparedData?: PreparedChartData): NativeBarChartScene {
  if (!isNativeBarKind(sourceConfig.kind)) throw new Error(`Native bar compiler cannot compile ${sourceConfig.kind}.`)
  const orientation = horizontal(sourceConfig.kind) || sourceConfig.barOrientation === 'horizontal' ? 'horizontal' : 'vertical'
  const config = orientation === 'horizontal' ? { ...sourceConfig, barOrientation: 'horizontal' as const } : sourceConfig
  const prepared = preparedData ?? prepareVisibleChartData(table, config)
  const colorRows = config.colorEncoding ? colorRowGroups(table, config) : undefined
  const rowsForBar = (name: string, index: number) => colorRows?.get(colorRowGroupKey(prepared.categories[index], config.seriesField ? name : '')) ?? []
  const numericScale = numericColorSettings(config), colorField = config.colorEncoding?.field
  const domain = numericScale && numericColorDomain(numericScale, prepared.series.flatMap((source) => source.data.flatMap((value, index) =>
    value == null ? [] : [colorField ? aggregateColorValue(rowsForBar(source.name, index), colorField, config.aggregation) : value])))
  const encoding = config.colorEncoding ? createColorEncoding(table, config, 'bar', domain) : null
  const stack = stacking(config.kind as NativeBarKind)
  const sourceRow = config.aggregation === 'none' ? firstSourceRowIndex(table, config.xField, config.seriesField) : undefined
  const plannedLabels = planCategoryDateLabels(prepared.categories, table, config)
  const overrideAxis = orientation === 'horizontal' ? 'y' : 'x'
  const categories = prepared.categories.map((value, index) => {
    const key = coordinate(value, index)
    return { id: syntheticDatumId('category', typed(value)), value, coordinate: key, label: config.categoryLabelOverrides?.[overrideAxis]?.[key] ?? plannedLabels[index] ?? String(value ?? '') }
  })
  const series: BarSeriesScene[] = prepared.series.map((source, seriesIndex) => {
    const id = seriesId(config.seriesField || 'measure', source.name)
    const color = getSeriesColor(config, source.name, seriesIndex)
    const seriesStyle = config.seriesStyles[source.name]
    const marks: BarMarkScene[] = source.data.map((value, categoryIndex) => {
      const category = prepared.categories[categoryIndex]
      const legacyKey = legacyBarElementKey(source.name, category)
      const override = config.elementStyles[legacyKey]
      const rowIndex = sourceRow?.(category, source.name)
      const datumId = rowIndex != null ? rawDatumId(rowIndex, source.name) : aggregateDatumId(category, source.name)
      const encoded = encoding?.resolve(rowsForBar(source.name, categoryIndex), value, !numericScale || value != null)
      const markColor = override?.color ?? encoded?.color ?? color
      return {
        type: 'rect', id: markElementId(id, datumId), datumId, seriesId: id, legacyKey, category, categoryIndex, value,
        displayCategory: formatTimeValue(category, table.timeProfiles?.[config.xField], config.dateLabelFormat),
        displayValue: value == null ? 'пропуск' : formatChartNumber(value, config),
        colorLabel: encoded?.label,
        style: {
          color: markColor,
          pattern: override?.color ? undefined : encoded?.pattern,
          opacity: override?.fillOpacity ?? seriesStyle?.fillOpacity ?? config.barFillOpacity ?? 1,
          borderColor: override?.borderColor ?? seriesStyle?.borderColor ?? config.barBorderColor ?? markColor,
          borderWidth: override?.borderWidth ?? seriesStyle?.borderWidth ?? config.barBorderWidth ?? 0,
          borderRadius: config.barBorderRadius ?? 0,
          width: override?.barWidth ?? seriesStyle?.barWidth,
        },
        label: {
          visible: override?.showLabel ?? (config.showValues && seriesStyle?.showValueLabels !== false),
          text: override?.label || formatChartNumber(value, config),
          style: { ...config.valueText, ...seriesStyle?.valueText, ...((seriesStyle?.valueLabelColorBySeries ?? config.valueLabelColorBySeries) ? { color } : {}), ...override?.valueText },
          position: barLabelPosition(override?.barLabelPosition ?? seriesStyle?.valueLabelPosition ?? config.valueLabelPosition, stack !== 'none'),
          autoContrast: override?.labelAutoContrast ?? seriesStyle?.valueLabelAutoContrast ?? config.valueLabelAutoContrast ?? true,
        },
      }
    })
    return { id, name: source.name, color, visible: true, marks }
  })
  const referenceLines = prepareReferenceLines(table, config, prepared.categories).map((reference) => ({ id: reference.id, name: reference.name, style: reference.style, color: reference.style.color ?? config.color, values: reference.data, absent: reference.absent, width: reference.style.lineWidth ?? 3, type: reference.style.lineType ?? 'solid' as const, missing: reference.style.missingMode, interpolation: reference.interpolation }))
  const scaleValues = stack === 'none' ? series.flatMap((item) => item.marks.map((mark) => mark.value)) : categories.flatMap((_, categoryIndex) => {
    let positive = 0, negative = 0
    series.forEach((item) => { const value = item.marks[categoryIndex]?.value; if (value != null) { if (value >= 0) positive += value; else negative += value } })
    return [positive, negative]
  })
  scaleValues.push(...referenceLines.flatMap((line) => line.values))
  const automatic = stack === 'normalized'
    ? { min: scaleValues.some((value) => value != null && value < 0) ? -100 : 0, max: scaleValues.some((value) => value != null && value > 0) || !scaleValues.some((value) => value != null && value < 0) ? 100 : 0, step: 20 }
    : niceNumericScale(scaleValues, true)
  const [configuredMin, configuredMax] = orderedBounds(config.yAxisMin, config.yAxisMax)
  const valueDomain = { min: configuredMin ?? automatic.min, max: configuredMax ?? automatic.max, step: config.yAxisStep ?? automatic.step }
  const categorySide = orientation === 'vertical' ? config.xAxisPosition : config.yAxisPosition
  const valueSide = orientation === 'vertical' ? config.yAxisPosition : config.xAxisPosition
  const categoryStyle = config.xAxisLabelText ?? config.axisLabelText
  const valueStyle = config.yAxisLabelText ?? config.axisLabelText
  const categoryTitleStyle = config.xAxisTitleText ?? config.axisTitleText
  const valueTitleStyle = config.yAxisTitleText ?? config.axisTitleText
  const categoryAxis = axis({ id: 'category', channel: 'category', orientation: orientation === 'vertical' ? 'horizontal' : 'vertical', placement: { kind: 'side', side: categorySide }, line: { visible: config.showXAxisLine }, ticks: { visible: config.showXTicks, length: config.tickLength }, labels: { visible: config.showXAxisLabels ?? true, size: 0, gap: config.xAxisLabelGap ?? 8, rotation: orientation === 'vertical' && typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0, style: categoryStyle }, title: { visible: config.showXAxisTitle, text: config.xAxisTitle, size: 0, gap: config.xAxisTitleGap, style: categoryTitleStyle } })
  categoryAxis.calendarTicks = planCategoryDateTicks(prepared.categories, table, config)
  const sourceValues = !prepared.categories.length && (config.xAxisMin || config.xAxisMax) ? table.rows.map((row) => row[config.xField]).filter((value) => value != null && value !== '') : []
  const sourceDates = sourceValues.every((value) => value instanceof Date && Number.isFinite(+value)) ? sourceValues as Date[] : []
  const dateCategories = prepared.categories.length && prepared.categories.every((value) => value instanceof Date) ? prepared.categories : sourceDates
  const dateAxis = dateCategories.length ? planDateAxisTicks(dateCategories, table, config) : undefined
  categoryAxis.timeScale = dateAxis
  const valueAxis = axis({ id: 'value', channel: 'value', orientation: orientation === 'vertical' ? 'vertical' : 'horizontal', placement: { kind: 'side', side: valueSide }, line: { visible: config.showYAxisLine }, ticks: { visible: config.showYTicks, length: config.tickLength }, labels: { visible: config.showYAxisLabels ?? true, size: 0, gap: config.yAxisLabelGap ?? 8, placement: supportsValueLabelsAboveGrid(config) ? config.valueAxisLabelPlacement : undefined, style: valueStyle }, title: { visible: config.showYAxisTitle, text: config.yAxisTitle, size: 0, gap: config.yAxisTitleGap, style: valueTitleStyle } })
  const guides: GuideSpec[] = [
    { id: 'legend', kind: 'categorical-legend', visible: config.showLegend && !config.showDirectLabels && series.some((item) => config.seriesStyles[item.name]?.showLegendItem !== false), coordinateSpace: 'content', position: config.legendPosition ?? 'top', items: series.map((item) => ({ id: seriesLegendItemId(item.id), label: config.seriesStyles[item.name]?.legendLabel?.trim() || item.name, visible: config.seriesStyles[item.name]?.showLegendItem ?? true, color: item.color, target: { kind: 'series' as const, seriesId: item.id } })) },
    { id: 'direct-series', kind: 'direct-series', visible: Boolean(config.showDirectLabels), coordinateSpace: 'plot', side: orientation === 'vertical' && config.yAxisPosition === 'right' ? 'left' : 'right', items: series.map((item) => {
      const style = config.seriesStyles[item.name]
      const directStyle = style?.directLabelText ?? config.directLabelText ?? config.legendText
      return { seriesId: item.id, label: style?.legendLabel?.trim() || item.name, note: style?.legendNote?.trim() || undefined, visible: Boolean(config.showDirectLabels) && style?.showDirectLabel !== false, style: { ...directStyle, color: style?.directLabelText?.color ?? item.color }, color: item.color, leaderLine: style?.showLegendLine ?? config.showDirectLabelLines ?? false }
    }) },
  ]
  const elements: ChartElement[] = [
    ...series.flatMap((item) => item.marks.map((mark): ChartElement => ({ id: mark.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: mark.seriesId, datumId: mark.datumId, legacyKey: mark.legacyKey }))),
    ...categories.map((category): ChartElement => ({ id: `category-label:${category.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'category', datumId: category.id, text: category.label })),
    ...series.map((item): ChartElement => ({ id: `legend-item:${item.id}`, role: 'legend-item', coordinateSpace: 'canvas', selectable: true, seriesId: item.id, text: item.name })),
  ]
  if (encoding) {
    guides[0] = encoding.legend()
    if (guides[1].kind === 'direct-series') guides[1].visible = false
  }
  const totals: NonNullable<NativeBarChartScene['plot']['totals']> = []
  if (stack === 'stacked' && config.showStackTotals) {
    categories.forEach((_, categoryIndex) => {
      for (const sign of [1, -1]) {
        const values = series.flatMap((item) => { const value = item.marks[categoryIndex]?.value; return value != null && (sign > 0 ? value >= 0 : value < 0) ? [value] : [] })
        if (!values.length) continue
        const sum = values.reduce((sum, value) => sum + value, 0)
        totals.push({ categoryIndex, value: sum, displayValue: formatChartNumber(sum, { ...config, kind: 'bar', valueMode: 'absolute' }) })
      }
    })
  }
  const frameElements = ([['title', config.title, config.titleText], ['subtitle', config.subtitle, config.subtitleText], ['note', config.note, config.noteText], ['source', config.source, config.sourceText]] as const)
    .filter(([, text], index) => Boolean(text) && (index === 0 ? config.showTitle !== false : index === 1 ? config.showSubtitle !== false : index === 2 ? config.showNote !== false : config.showSource !== false))
    .map(([role, text, style]) => ({ id: `frame:${role}`, role, text, style }))
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, elements, guides, frameElements, plot: { kind: 'bar', categoryPlacement: 'band', dateAxis, orientation, stacking: stack, categories, categoryAxis, valueAxis, valueDomain, barWidth: config.barWidth ?? 68, seriesGap: barSeriesGap(config.barSeriesGap), series, totals, referenceLines } }
}
