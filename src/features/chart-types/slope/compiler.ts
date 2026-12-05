import { getSeriesColor } from '../../../core/seriesColor'
import { activeLineColorDistribution, distributeLineColors, distributedLineColor } from '../../../core/lineSeriesColors'
import { planCategoryDateLabels } from '../../../core/chartDateAxis'
import { firstSourceRowIndex, type PreparedChartData } from '../../../core/chartData'
import { changeColor, describeChange, formatChange } from '../../../core/changeSemantics'
import { niceNumericScale, orderedBounds, prepareVisibleChartData, slopePositionKey } from '../../../core/chartScale'
import { formatChartNumber } from '../../../core/numberFormat'
import { formatTimeValue } from '../../../core/timeFrequency'
import type { ChartConfig, DataTable, DataValue } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { aggregateDatumId, markElementId, rawDatumId, seriesId, syntheticDatumId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import type { CartesianPointScene, CartesianSlopePlotScene, NativeSlopeChartScene, SlopeEndpointLabelScene, SlopePositionScene, SlopeSeriesScene } from '../../../entities/chart/model/ChartScene'
import type { AxisSpec } from '../../chart-layout/axisLayout'
import { legacyPointElementKey } from '../line/compiler'

const coordinate = (value: DataValue, index: number) => value instanceof Date ? value.toISOString() : `${index}:${String(value ?? '')}`

function findSlopeComparison(table: DataTable, config: ChartConfig): PreparedChartData | undefined {
  const prepared = prepareVisibleChartData(table, config)
  const available = new Set(prepared.categories.map(slopePositionKey))
  const requested = config.slopeXValues ?? []
  const selected = requested.length === 2 && new Set(requested).size === 2 && requested.every((key) => available.has(key))
    ? new Set(requested)
    : prepared.categories.length === 2 ? new Set(prepared.categories.map(slopePositionKey)) : undefined
  if (!selected) return
  const indices = prepared.categories.flatMap((value, index) => selected.has(slopePositionKey(value)) ? [index] : [])
  if (indices.length !== 2) return
  return { categories: indices.map((index) => prepared.categories[index]), series: prepared.series.map((series) => ({ ...series, data: indices.map((index) => series.data[index]) })) }
}

export function prepareSlopeComparison(table: DataTable, config: ChartConfig): PreparedChartData {
  const prepared = findSlopeComparison(table, config)
  if (!prepared) throw new Error('Выберите две позиции по оси X для наклонного графика.')
  return prepared
}

function slopeCategoryLabels(categories: DataValue[], table: DataTable, config: ChartConfig) {
  const labels = planCategoryDateLabels(categories, table, { ...config, dateAxisStepUnit: 'auto' }, { labelEveryDate: true })
  return categories.map((value, index) => config.categoryLabelOverrides?.x?.[coordinate(value, index)] ?? labels[index] ?? String(value ?? ''))
}

export function slopeDateLabelPreview(table: DataTable, config: ChartConfig) {
  const prepared = findSlopeComparison(table, config)
  return prepared && slopeCategoryLabels(prepared.categories, table, config)
}

export function slopeSelectedValueVisible(table: DataTable, config: ChartConfig, series: string, key: string) {
  const index = findSlopeComparison(table, config)?.categories.findIndex((category) => legacyPointElementKey(series, category) === key)
  return (index === 0 ? config.slopeShowStartValue : index === 1 ? config.slopeShowEndValue : undefined) ?? config.slopeShowValues ?? true
}

const frameElements = (config: ChartConfig) => ([['title', config.title, config.titleText], ['subtitle', config.subtitle, config.subtitleText], ['note', config.note, config.noteText], ['source', config.source, config.sourceText]] as const)
  .filter(([, text], index) => Boolean(text) && (index === 0 ? config.showTitle !== false : index === 1 ? config.showSubtitle !== false : index === 2 ? config.showNote !== false : config.showSource !== false))
  .map(([role, text, style]) => ({ id: `frame:${role}`, role, text, style }))

export function compileNativeSlopeScene(table: DataTable, config: ChartConfig): NativeSlopeChartScene {
  if (config.kind !== 'slope') throw new Error(`Native slope compiler cannot compile ${config.kind}.`)
  const prepared = prepareSlopeComparison(table, config)
  const colors = distributeLineColors(config, prepared.series)
  const sourceRow = config.aggregation === 'none' ? firstSourceRowIndex(table, config.xField, config.seriesField) : undefined
  const labels = slopeCategoryLabels(prepared.categories, table, config)
  const positions = prepared.categories.map((value, index): SlopePositionScene => {
    const key = coordinate(value, index)
    return { id: syntheticDatumId('slope-position', slopePositionKey(value)), value, coordinate: key, label: labels[index], ordinal: index === 0 ? 'start' : 'end' }
  }) as [SlopePositionScene, SlopePositionScene]
  const series = prepared.series.map((source, seriesIndex): SlopeSeriesScene => {
    const id = seriesId(config.seriesField || 'measure', source.name)
    const color = distributedLineColor(config, source.name, colors) ?? getSeriesColor(config, source.name, seriesIndex)
    const style = config.seriesStyles[source.name]
    const [start, end] = source.data
    const descriptor = start == null || end == null ? undefined : describeChange(start, end)
    const directionColor = descriptor && config.slopeColorByChange && !activeLineColorDistribution(config)
      ? changeColor(descriptor, config.slopeIncreaseColor ?? '#168a72', config.slopeDecreaseColor ?? '#db5a5a', config.slopeNeutralColor ?? '#777580')
      : undefined
    const resolvedColor = directionColor ?? color
    const marker = { visible: true as const, shape: style?.markerShape ?? 'circle' as const, size: style?.markerSize ?? 11, fill: directionColor ?? style?.markerFill ?? color, stroke: directionColor ?? style?.markerBorder ?? color, strokeWidth: style?.markerBorderWidth ?? 2 }
    const points = prepared.categories.map((category, categoryIndex): CartesianPointScene => {
      const value = source.data[categoryIndex]
      const rowIndex = sourceRow?.(category, source.name)
      const datumId = rowIndex != null ? rawDatumId(rowIndex, source.name) : aggregateDatumId(category, source.name)
      const legacyKey = legacyPointElementKey(source.name, category)
      const override = config.elementStyles[legacyKey]
      return {
        type: 'point', id: markElementId(id, datumId), datumId, seriesId: id, legacyKey, category, categoryIndex, value,
        displayCategory: formatTimeValue(category, table.timeProfiles?.[config.xField], config.dateLabelFormat),
        displayValue: value == null ? 'пропуск' : formatChartNumber(value, config),
        marker: { ...marker, shape: override?.markerShape ?? marker.shape, size: override?.markerSize ?? marker.size, fill: override?.markerFill ?? override?.color ?? marker.fill, stroke: override?.markerBorder ?? override?.color ?? marker.stroke, strokeWidth: override?.markerBorderWidth ?? marker.strokeWidth, opacity: override?.fillOpacity ?? 1 },
        label: { visible: override?.showLabel ?? false, text: override?.label || (value == null ? '' : formatChartNumber(value, config)), style: override?.valueText ?? config.valueText, position: override?.labelPosition ?? 'top' },
      }
    }) as [CartesianPointScene, CartesianPointScene]
    return {
      id, name: source.name, color, visible: true,
      stroke: { color: resolvedColor, width: style?.lineWidth ?? 2.5, type: style?.lineType ?? 'solid', opacity: 1 },
      marker,
      points,
      change: descriptor ? {
        descriptor,
        showLabel: config.slopeShowChange ?? false,
        label: formatChange(descriptor, config.slopeChangeFormat ?? 'absolute', config, config.slopeChangePercentDecimals ?? 0),
        labelPosition: config.slopeChangePosition ?? 'middle',
        colorByDirection: directionColor != null,
        resolvedColor,
      } : undefined,
    }
  })
  const values = series.flatMap((item) => item.points.map((point) => point.value))
  const automatic = niceNumericScale(values)
  const positives = values.filter((value): value is number => value != null && value > 0)
  const logMin = 10 ** Math.floor(Math.log10(positives.length ? Math.min(...positives) : 1))
  const logMaxBase = 10 ** Math.ceil(Math.log10(positives.length ? Math.max(...positives) : 10))
  const [configuredMin, configuredMax] = orderedBounds(config.yAxisMin, config.yAxisMax)
  const valueDomain = config.yAxisScaleType === 'log'
    ? { min: configuredMin != null && configuredMin > 0 ? configuredMin : logMin, max: configuredMax != null && configuredMax > logMin ? configuredMax : Math.max(logMin * 10, logMaxBase), step: config.yAxisStep ?? automatic.step }
    : { min: configuredMin ?? automatic.min, max: configuredMax ?? automatic.max, step: config.yAxisStep ?? automatic.step }
  const categoryStyle = config.xAxisLabelText ?? config.axisLabelText
  const valueStyle = config.yAxisLabelText ?? config.axisLabelText
  const categoryAxis: AxisSpec = { id: 'category', channel: 'category', orientation: 'horizontal', placement: { kind: 'side', side: config.xAxisPosition }, line: { visible: false }, ticks: { visible: config.showXTicks, length: config.tickLength }, labels: { visible: config.showXAxisLabels ?? true, size: 0, gap: config.xAxisLabelGap ?? 8, rotation: typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0, style: categoryStyle }, title: { visible: config.showXAxisTitle, text: config.xAxisTitle, size: 0, gap: config.xAxisTitleGap, style: config.xAxisTitleText ?? config.axisTitleText } }
  const valueAxis: AxisSpec = { id: 'value', channel: 'value', orientation: 'vertical', placement: { kind: 'side', side: config.yAxisPosition }, line: { visible: config.showYAxisLine }, ticks: { visible: config.showYTicks, length: config.tickLength }, labels: { placement: config.yAxisScaleType === 'log' ? undefined : config.valueAxisLabelPlacement, visible: false, size: 0, gap: config.yAxisLabelGap ?? 8, style: valueStyle }, title: { visible: config.showYAxisTitle, text: config.yAxisTitle, size: 0, gap: config.yAxisTitleGap, style: config.yAxisTitleText ?? config.axisTitleText } }
  const showValues = [config.slopeShowStartValue ?? config.slopeShowValues ?? true, config.slopeShowEndValue ?? config.slopeShowValues ?? true]
  const showNames = config.slopeShowSeriesNames ?? true
  const endpointItems: SlopeEndpointLabelScene[] = []
  series.forEach((item) => item.points.forEach((point, index) => {
    const endpointValue = showValues[index] && config.elementStyles[point.legacyKey]?.showLabel == null
    if (point.value == null || index === 0 && !endpointValue || index === 1 && !endpointValue && !showNames) return
    const color = item.change?.colorByDirection ? item.change.resolvedColor : item.color
    endpointItems.push({ id: `slope-label:${point.id}`, pointId: point.id, seriesId: item.id, side: index === 0 ? 'left' : 'right', valueText: endpointValue ? point.displayValue : undefined, seriesText: index === 1 && showNames ? config.seriesStyles[item.name]?.legendLabel?.trim() || item.name : undefined, color, style: { ...config.valueText, color } })
  }))
  const plot: CartesianSlopePlotScene = {
    kind: 'slope', positions, series, valueDomain, categoryAxis, valueAxis,
    guides: { horizontal: config.showHorizontalGrid, vertical: config.showVerticalGrid, xAxisLine: config.showXAxisLine, internalValueLabels: config.showYAxisLabels ?? true, grid: { color: config.gridColor, width: config.gridWidth, type: config.gridType }, axisLine: { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType } },
    endpointLabels: { distance: 8, collision: 'shift-y', hideOverlap: false, items: endpointItems },
  }
  const elements: ChartElement[] = [
    ...series.flatMap((item) => item.points.map((point): ChartElement => ({ id: point.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: point.seriesId, datumId: point.datumId, legacyKey: point.legacyKey }))),
    ...positions.map((position): ChartElement => ({ id: `category-label:${position.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'category', datumId: position.id, text: position.label })),
  ]
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, elements, guides: [], frameElements: frameElements(config), plot }
}
