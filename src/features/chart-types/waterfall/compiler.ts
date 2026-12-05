import { firstSourceRowIndex } from '../../../core/chartData'
import { niceNumericScale } from '../../../core/chartScale'
import { formatChartNumber } from '../../../core/numberFormat'
import type { ChartConfig, DataTable } from '../../../core/types'
import { markElementId, syntheticDatumId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import type { NativeWaterfallChartScene, WaterfallMarkScene } from '../../../entities/chart/model/ChartScene'
import { compileNativeBarScene, legacyBarElementKey } from '../bar/compiler'
import { formatWaterfallChange, waterfallSteps, waterfallValueLabel } from './transform'

export function compileNativeWaterfallScene(table: DataTable, sourceConfig: ChartConfig): NativeWaterfallChartScene {
  if (sourceConfig.kind !== 'waterfall') throw new Error(`Native Waterfall compiler cannot compile ${sourceConfig.kind}.`)
  const field = sourceConfig.yFields[0] ?? sourceConfig.yField
  const config = { ...sourceConfig, yField: field, yFields: [field], seriesField: '', barCategorySort: 'none' as const, xAxisLabelRotate: sourceConfig.xAxisLabelRotate === 'auto' ? 0 : sourceConfig.xAxisLabelRotate, showLegend: false, showDirectLabels: false }
  const base = compileNativeBarScene(table, { ...config, kind: 'bar', barOrientation: 'vertical' })
  const source = base.plot.series[0]!
  const { steps, total } = waterfallSteps(source.marks.map((mark) => mark.value), config.waterfallInput)
  const showTotal = config.waterfallShowTotal ?? true
  const totalLabel = config.waterfallTotalLabel?.trim() || 'Итого'
  const marks: WaterfallMarkScene[] = steps.map((step, index) => {
    const mark = source.marks[index]
    const override = config.elementStyles[mark.legacyKey]
    const color = override?.color ?? (index === 0 ? config.waterfallStartColor ?? '#1923e3' : (step.delta ?? 0) >= 0 ? config.waterfallIncreaseColor ?? '#36a476' : config.waterfallDecreaseColor ?? '#db5a5a')
    const displayValue = step.delta == null ? '' : waterfallValueLabel(step.delta, step.end, index === 0, config)
    return { ...mark, value: step.delta, start: step.start, end: step.end, total: false, displayChange: step.delta == null ? 'пропуск' : index === 0 ? formatChartNumber(step.end, config) : formatWaterfallChange(step.delta, config), displayCumulative: formatChartNumber(step.end, config), displayValue: displayValue || 'пропуск', style: { ...mark.style, color, borderColor: override?.borderColor ?? config.barBorderColor ?? color }, label: { ...mark.label, position: override?.waterfallLabelPosition ?? mark.label.position, text: override?.label ?? displayValue } }
  })
  const makeSummary = (key: string, label: string, value: number, summary: 'subtotal' | 'total'): WaterfallMarkScene => {
    const datumId = syntheticDatumId('waterfall-summary', key), id = markElementId(source.id, datumId)
    const legacyKey = legacyBarElementKey(source.name, label), override = config.elementStyles[legacyKey]
    const color = override?.color ?? config.waterfallTotalColor ?? '#1923e3'
    return { ...source.marks[0], id, datumId, seriesId: source.id, legacyKey, category: label, categoryIndex: 0, value, start: 0, end: value, total: true, summary,
      displayCategory: label, displayChange: formatWaterfallChange(value, config), displayCumulative: formatChartNumber(value, config), displayValue: formatChartNumber(value, config),
      style: { ...source.marks[0]?.style, color, opacity: override?.fillOpacity ?? config.barFillOpacity ?? 1, borderColor: override?.borderColor ?? config.barBorderColor ?? color, borderWidth: override?.borderWidth ?? config.barBorderWidth ?? 0, borderRadius: config.barBorderRadius ?? 0, width: override?.barWidth },
      label: { ...source.marks[0]?.label, visible: (override?.showLabel ?? config.showValues) && (config.waterfallShowTotalValue ?? true), text: override?.label || formatChartNumber(value, config), style: override?.valueText ?? config.valueText, position: override?.waterfallLabelPosition ?? config.valueLabelPosition ?? 'auto', autoContrast: config.valueLabelAutoContrast ?? true } }
  }
  const groupField = config.waterfallSubtotals && table.columns.includes(config.waterfallGroupField ?? '') ? config.waterfallGroupField! : undefined
  if (groupField) {
    const rowIndex = firstSourceRowIndex(table, config.xField)
    const group = (mark: WaterfallMarkScene) => {
      const index = rowIndex(mark.category, source.name)
      return index == null ? '' : String(table.rows[index][groupField] ?? '').trim()
    }
    const expanded = marks.flatMap((mark, index) => {
      const name = group(mark)
      return name && (index === marks.length - 1 || name !== group(marks[index + 1]))
        ? [mark, makeSummary(`subtotal:${mark.id}`, `Итог: ${name}`, mark.end, 'subtotal')] : [mark]
    })
    marks.splice(0, marks.length, ...expanded)
  }
  if (showTotal && source.marks.length) marks.push(makeSummary(`total:${field}`, totalLabel, total, 'total'))
  marks.forEach((mark, index) => { mark.categoryIndex = index })
  const byMark = new Map(source.marks.map((mark, index) => [mark.id, base.plot.categories[index]]))
  const categories = marks.map((mark) => mark.total
    ? { id: mark.datumId, value: mark.category, coordinate: String(mark.datumId), label: mark.displayCategory }
    : byMark.get(mark.id)!).map((category) => ({ ...category, label: config.categoryLabelOverrides?.x?.[category.coordinate] ?? category.label }))
  marks.forEach((mark, index) => { mark.displayCategory = categories[index].label })
  const categoryAxis = { ...base.plot.categoryAxis }
  if (groupField) { categoryAxis.timeScale = undefined; categoryAxis.calendarTicks = undefined }
  if (categoryAxis.timeScale && showTotal) {
    const scale = categoryAxis.timeScale
    // The summary occupies a separate slot after the dated observations.
    const gap = Math.max(86400000, (scale.max - scale.min) / Math.max(2, categories.length))
    categoryAxis.timeScale = { ...scale, max: scale.max + gap }
  }
  const extent = marks.flatMap((mark, index) => config.waterfallFocusChanges && (mark.total || index === 0) ? [mark.end] : [mark.start, mark.end])
  const automatic = niceNumericScale(extent, !config.waterfallFocusChanges)
  const valueDomain = { min: config.yAxisMin ?? automatic.min, max: config.yAxisMax ?? automatic.max, step: config.yAxisStep ?? automatic.step }
  const connectors = (config.waterfallShowConnectors === false ? [] : marks.slice(0, -1)).map((mark, index) => ({ id: `waterfall-connector:${mark.id}`, fromId: mark.id, toId: marks[index + 1].id, value: mark.end, color: config.waterfallConnectorColor ?? '#8a8791' }))
  const elements: ChartElement[] = [...marks.map((mark): ChartElement => ({ id: mark.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: mark.seriesId, datumId: mark.datumId, legacyKey: mark.legacyKey })), ...categories.map((category): ChartElement => ({ id: `category-label:${category.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'category', datumId: category.id, text: category.label }))]
  return { ...base, document: chartDocumentFromLegacy(table, sourceConfig), compatibilityConfig: config, elements, guides: [], plot: { kind: 'waterfall', categories, categoryAxis, valueAxis: base.plot.valueAxis, valueDomain, barWidth: config.barWidth ?? 68, marks, connectors } }
}
