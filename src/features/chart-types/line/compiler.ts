import { getSeriesColor, seriesColorOverride } from '../../../core/seriesColor'
import { activeLineColorDistribution, distributeLineColors, distributedLineColor } from '../../../core/lineSeriesColors'
import { metricFrequency } from '../../../core/dataSources'
import { missingCalendarPeriod, moveDateContextToVisibleLabels, planCategoryDateLabels, planDateAxisTicks } from '../../../core/chartDateAxis'
import { chartDataValueKey, chartTableForConfig, firstSourceRowIndex, prepareSeasonalChartData, type PreparedChartData, type PreparedSeries } from '../../../core/chartData'
import { numericColorDomain, numericColorSettings } from '../../../core/numericColorScale'
import { aggregateColorValue, colorRowGroups, colorRowGroupKey, createColorEncoding } from '../../../core/colorEncoding'
import { niceNumericScale, orderedBounds, prepareVisibleChartData } from '../../../core/chartScale'
import { formatChartNumber } from '../../../core/numberFormat'
import { prepareReferenceLines } from '../../../core/referenceLines'
import { selectPointLabels, seriesMissingMode } from '../../../core/smartLabels'
import { SEASONAL_OTHERS_LEGEND_ITEM_ID, SEASONAL_OTHERS_LEGEND_LABEL, seriesLegendItemId } from '../../../core/legend'
import { formatTimeValue, inferTimeProfile } from '../../../core/timeFrequency'
import type { ChartConfig, ChartKind, DataTable, DataValue } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { aggregateDatumId, markElementId, rawDatumId, seriesId, syntheticDatumId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import type { AreaSeriesScene, CartesianAreaPlotScene, CartesianLinePlotScene, CartesianPointScene, LineSegmentScene, LineSeriesScene, NativeChartScene, NativeLineChartScene } from '../../../entities/chart/model/ChartScene'
import type { AxisSpec } from '../../chart-layout/axisLayout'
import type { CategoricalLegendItem, GuideSpec } from '../../chart-layout/guides/types'

export const NATIVE_LINE_KINDS = ['line', 'spline', 'step-line', 'indexed-line', 'seasonal-line'] as const
export const NATIVE_AREA_KINDS = ['area', 'stacked-area', 'normalized-stacked-area'] as const
export type NativeLineKind = typeof NATIVE_LINE_KINDS[number]
export type NativeAreaKind = typeof NATIVE_AREA_KINDS[number]
export type NativePointKind = NativeLineKind | NativeAreaKind
export const isNativeLineKind = (kind: ChartKind): kind is NativeLineKind => (NATIVE_LINE_KINDS as readonly ChartKind[]).includes(kind)
export const isNativeAreaKind = (kind: ChartKind): kind is NativeAreaKind => (NATIVE_AREA_KINDS as readonly ChartKind[]).includes(kind)

const typed = (value: DataValue) => value instanceof Date ? `date:${value.toISOString()}` : `${typeof value}:${String(value ?? '')}`
export const legacyPointElementKey = (series: string, category: DataValue) => `${series}\u001f${category instanceof Date ? category.toISOString() : typed(category)}`
const coordinate = (value: DataValue, index: number) => value instanceof Date ? value.toISOString() : `${index}:${String(value ?? '')}`
const axis = (input: Pick<AxisSpec, 'id' | 'channel' | 'orientation' | 'placement' | 'line' | 'ticks' | 'labels' | 'title'>): AxisSpec => input

const interpolation = (kind: NativePointKind, config: ChartConfig) => kind === 'spline' ? 'spline' as const : kind === 'step-line' ? config.stepPosition === 'start' ? 'step-start' as const : 'step-end' as const : 'linear' as const
const stacking = (kind: NativeAreaKind) => kind === 'normalized-stacked-area' ? 'normalized' as const : kind === 'stacked-area' ? 'stacked' as const : 'none' as const

interface PreparedLinePolicy {
  categoryId?: (value: DataValue, index: number) => string
  datumId?: (series: PreparedSeries, categoryIndex: number) => string
  color?: (series: PreparedSeries, index: number) => string
  colorSeriesNames?: ReadonlySet<string>
  presentation?: (series: PreparedSeries, index: number) => LineSeriesScene['presentation']
  directSide?: 'left' | 'right'
  directRequested?: boolean
  directVisible?: (series: PreparedSeries) => boolean
  legendItems?: (series: Array<LineSeriesScene | AreaSeriesScene>) => CategoricalLegendItem[]
}

export function categoryLabelPlan(values: DataValue[], labels: string[], config: ChartConfig) {
  const fontSize = (config.xAxisLabelText ?? config.axisLabelText).size
  if (values.some((value) => value instanceof Date)) {
    // Calendar labels are already selected by the shared planner. A year step
    // must never be applied again as an observation/row stride.
    const interval = (index: number) => Boolean(labels[index])
    return { labels: moveDateContextToVisibleLabels(labels, values, config.dateLabelFormat, interval), interval, fontSize, rotation: typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0, hideOverlap: false, showMaxLabel: undefined }
  }
  const categoricalText = values.length > 0 && values.every((value) => typeof value === 'string' || typeof value === 'boolean' || value == null)
  const requestedStep = Math.max(1, Math.round(config.xAxisStep ?? 1))
  const available = Math.max(80, (config.canvasWidth ?? 1000) - (config.canvasMarginLeft ?? 32) - (config.canvasMarginRight ?? 24) - 50)
  const requestedLabels = labels.filter((label, index) => label && (config.xAxisStep == null || index % requestedStep === 0))
  const slot = available / Math.max(1, requestedLabels.length)
  const longest = requestedLabels.reduce((result, label) => Math.max(result, ...label.split('\n').map((line) => line.length)), 0)
  const rotation = typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : categoricalText && longest * fontSize * .58 > slot * .92 ? 90 : 0
  const interval = categoricalText && config.xAxisStep == null ? 0 : config.xAxisStep == null ? 'auto' as const : requestedStep - 1
  return { labels, interval, fontSize, rotation, hideOverlap: !categoricalText && config.xAxisStep == null, showMaxLabel: categoricalText || config.xAxisAffixScope != null && config.xAxisAffixScope !== 'all' ? true : undefined }
}

export function compilePreparedPointScene(table: DataTable, config: ChartConfig, kind: NativePointKind, prepared: PreparedChartData, policy: PreparedLinePolicy = {}): NativeChartScene {
  const references = prepareReferenceLines(table, config, prepared.categories)
  if (references.length) {
    config = { ...config, seriesStyles: { ...config.seriesStyles, ...Object.fromEntries(references.map((item) => [item.name, item.style])) } }
    prepared = { ...prepared, series: [...prepared.series, ...references] }
  }
  const initialLabels = planCategoryDateLabels(prepared.categories, table, config).map((label, index) => {
    const value = prepared.categories[index], key = coordinate(value, index)
    return config.categoryLabelOverrides?.x?.[key] ?? label
  })
  const planned = categoryLabelPlan(prepared.categories, initialLabels, config)
  const dateAxis = prepared.categories.length && prepared.categories.every((value) => value instanceof Date) ? planDateAxisTicks(prepared.categories, table, config) : undefined
  const visibleCategory = (index: number) => !dateAxis || !(prepared.categories[index] instanceof Date) || (+prepared.categories[index]! >= dateAxis.min && +prepared.categories[index]! <= dateAxis.max)
  const colorTable = isNativeLineKind(config.kind) && config.colorEncoding?.mode === 'bins' ? chartTableForConfig(table, config) : undefined
  const colorField = colorTable ? config.colorEncoding?.field : undefined
  const seasonalColors = colorTable && colorField && kind === 'seasonal-line'
    ? new Map(prepareSeasonalChartData(colorTable, { ...config, yFields: [colorField], yField: colorField }).series.map((series) => [series.name, series.data]))
    : undefined
  const colorGroups = colorTable && colorField && !seasonalColors ? colorRowGroups(colorTable, config) : undefined
  const colorChannelFor = (name: string) => {
    if (!colorTable || references.some((item) => item.name === name)) return undefined
    const plottedField = kind === 'seasonal-line' || config.seriesField ? config.yFields[0] ?? config.yField : name
    return !colorField || (colorField === plottedField && kind !== 'indexed-line' && config.valueMode !== 'percent') ? 'y' : 'x'
  }
  const pointColorValue = (source: PreparedChartData['series'][number], index: number, channel: ReturnType<typeof colorChannelFor>) =>
    channel === 'y' ? source.data[index] : channel === 'x' && colorField
      ? seasonalColors ? seasonalColors.get(source.name)?.[index] ?? null
        : aggregateColorValue(colorGroups?.get(colorRowGroupKey(prepared.categories[index], config.seriesField ? source.name : '')) ?? [], colorField, config.aggregation)
      : undefined
  const numericScale = colorTable && numericColorSettings(config)
  const domain = numericScale && numericColorDomain(numericScale, prepared.series.flatMap((source) => {
    const channel = colorChannelFor(source.name)
    return channel ? source.data.flatMap((value, index) =>
      value != null && !source.absent?.[index] && visibleCategory(index) ? [pointColorValue(source, index, channel)] : []) : []
  }))
  const colorScale = colorTable && createColorEncoding(colorTable, config, 'line', domain)
  const colors = !colorScale && activeLineColorDistribution(config)
    ? distributeLineColors(config, prepared.series.filter((item) =>
      !references.some((reference) => reference.name === item.name) && (!policy.colorSeriesNames || policy.colorSeriesNames.has(item.name))), visibleCategory)
    : undefined
  const categories = prepared.categories.map((value, index) => {
    const key = coordinate(value, index)
    return { id: policy.categoryId?.(value, index) ?? syntheticDatumId('category', typed(value)), value, coordinate: key, label: planned.labels[index] ?? String(value ?? '') }
  })
  const area = isNativeAreaKind(kind)
  const sourceRow = config.aggregation === 'none' ? firstSourceRowIndex(table, config.xField, config.seriesField) : undefined
  const mixedDateAxis = dateAxis && !config.seriesField && prepared.series.length > 1
  const axisFrequency = mixedDateAxis && dateAxis.frequency
  const series = prepared.series.map((source, seriesIndex): LineSeriesScene | AreaSeriesScene => {
    const id = seriesId(config.seriesField || 'measure', source.name)
    const color = distributedLineColor(config, source.name, colors) ?? policy.color?.(source, seriesIndex) ?? getSeriesColor(config, source.name, seriesIndex)
    const style = config.seriesStyles[source.name]
    const visibleValues = source.data.map((value, index) => visibleCategory(index) ? value : null)
    const labelIndices = config.showValues ? selectPointLabels(visibleValues, config, source.name) : new Set<number>()
    const endsOnly = (config.seriesStyles[source.name]?.valueLabelMode ?? config.valueLabelMode) === 'ends'
    const firstValue = visibleValues.findIndex((value) => value != null)
    const lastValue = visibleValues.findLastIndex((value) => value != null)
    const missing = seriesMissingMode(config, source.name)
    const observedDates = mixedDateAxis && !source.absent && missing !== 'zero' && source.data.some((value) => value == null)
      ? prepared.categories.filter((_, index) => source.data[index] != null)
      : []
    const observedFrequency = observedDates.length >= 3 ? inferTimeProfile([], observedDates)?.frequency : undefined
    const mixedFrequency = observedFrequency && observedFrequency !== 'irregular' && observedFrequency !== axisFrequency ? observedFrequency : undefined
    const frequency = references.find((item) => item.name === source.name)?.frequency ?? mixedFrequency ?? metricFrequency(table, config, source.name)
    const markedMissing = mixedFrequency ? new Set(table.rows.flatMap((row, index) => {
      const rawValue = table.rawRows?.[index]?.[source.name]
      const marked = table.observationFlags?.[source.name]?.[index] || typeof rawValue === 'string' && rawValue.trim()
      return row[source.name] == null && marked ? [chartDataValueKey(row[config.xField])] : []
    })) : undefined
    const skipUnobserved = !dateAxis || (style?.connectIrregularPoints ?? config.connectIrregularPoints ?? true)
    const reference = references.some((item) => item.name === source.name)
    const colorChannel = colorChannelFor(source.name)
    const stroke = { color, width: style?.lineWidth ?? 3, type: style?.lineType ?? 'solid' as const, opacity: 1 }
    const marker = { visible: style?.showMarker ?? false, shape: style?.markerShape ?? 'circle' as const, size: style?.markerSize ?? 8, fill: style?.markerFill ?? '#ffffff', stroke: style?.markerBorder ?? color, strokeWidth: style?.markerBorderWidth ?? 2 }
    const points: CartesianPointScene[] = source.data.map((value, categoryIndex) => {
      const category = prepared.categories[categoryIndex]
      const legacyKey = legacyPointElementKey(source.name, category)
      const override = config.elementStyles[legacyKey]
      const requestedPosition = style?.valueLabelPosition ?? config.valueLabelPosition ?? 'auto'
      const labelPosition = override?.labelPosition ?? (
        endsOnly && categoryIndex === firstValue ? 'left' : endsOnly && categoryIndex === lastValue ? 'right'
          : requestedPosition === 'bottom' || requestedPosition === 'auto' ? requestedPosition : 'top'
      )
      const rowIndex = sourceRow?.(category, source.name)
      const datumId = policy.datumId?.(source, categoryIndex) ?? (rowIndex != null ? rawDatumId(rowIndex, source.name) : aggregateDatumId(category, source.name))
      const colorValue = pointColorValue(source, categoryIndex, colorChannel)
      const displayColor = colorScale && colorChannel && value != null
        ? colorScale.resolve([], colorValue ?? null, !numericScale || visibleCategory(categoryIndex)).color
        : undefined
      return {
        absent: skipUnobserved ? source.absent?.[categoryIndex] ?? (mixedFrequency ? value == null && !markedMissing?.has(chartDataValueKey(category)) : undefined) : undefined, type: 'point', id: markElementId(id, datumId), datumId, seriesId: id, legacyKey, category, categoryIndex, value,
        displayCategory: formatTimeValue(category, table.timeProfiles?.[config.xField], config.dateLabelFormat),
        displayValue: value == null ? 'пропуск' : formatChartNumber(value, config),
        colorValue, displayColor,
        marker: {
          visible: override?.showMarker ?? marker.visible,
          shape: override?.markerShape ?? marker.shape,
          size: override?.markerSize ?? marker.size,
          fill: override?.markerFill ?? style?.markerFill ?? ((override?.markerBorderWidth ?? marker.strokeWidth) === 0 ? displayColor : undefined) ?? marker.fill,
          stroke: displayColor ?? override?.markerBorder ?? override?.color ?? marker.stroke,
          strokeWidth: override?.markerBorderWidth ?? marker.strokeWidth, opacity: override?.fillOpacity ?? style?.fillOpacity ?? 1,
        },
        label: { visible: override?.showLabel ?? (config.showValues && labelIndices.has(categoryIndex)), text: override?.label || formatChartNumber(value, config), style: { ...config.valueText, ...style?.valueText, ...((style?.valueLabelColorBySeries ?? config.valueLabelColorBySeries) ? { color } : {}), ...override?.valueText }, position: labelPosition },
      }
    })
    const referenceInterpolation = references.find((item) => item.name === source.name)?.interpolation
    if (area) return { frequency, reference, id, name: source.name, color, visible: true, interpolation: referenceInterpolation ?? 'linear', missing, stroke, marker, points, fill: { color, opacity: reference ? 0 : style?.fillOpacity ?? config.areaFillOpacity ?? 1 }, presentation: policy.presentation?.(source, seriesIndex) }
    const valid = points.flatMap((point, index) => point.value == null ? [] : [index])
    const customSegments = kind !== 'spline' && points.some((point) => { const style = config.elementStyles[point.legacyKey]; return style && (style.color != null || style.lineWidth != null || style.lineType != null) })
    const segments: LineSegmentScene[] = valid.slice(1).flatMap((right, pairIndex) => {
      if (!customSegments) return []
      const left = valid[pairIndex]
      if (missing !== 'connect' && points.slice(left + 1, right).some((point) => !point.absent)) return []
      const rightOverride = config.elementStyles[points[right].legacyKey]
      const firstOverride = left === 0 ? config.elementStyles[points[left].legacyKey] : undefined
      const candidate = rightOverride ?? firstOverride
      const segmentDatum = syntheticDatumId('segment', `${points[left].datumId}:${points[right].datumId}`)
      return [{ id: markElementId(id, segmentDatum), from: points[left].datumId, to: points[right].datumId, fromIndex: left, toIndex: right, stroke: { color: candidate?.color ?? stroke.color, width: candidate?.lineWidth ?? stroke.width, type: candidate?.lineType ?? stroke.type, opacity: 1 } }]
    })
    return { frequency, reference, id, name: source.name, color, colorChannel, visible: true, interpolation: referenceInterpolation ?? interpolation(kind, config), missing, stroke: { ...stroke, opacity: segments.length ? 0 : 1 }, marker, points, segments, presentation: policy.presentation?.(source, seriesIndex) }
  })
  const stack = area ? stacking(kind as NativeAreaKind) : 'none'
  const scaleValues = stack === 'none' ? series.flatMap((item) => item.points.filter((_, index) => visibleCategory(index)).map((point) => point.value)) : categories.flatMap((_, categoryIndex) => {
    if (!visibleCategory(categoryIndex)) return []
    let positive = 0, negative = 0
    series.forEach((item) => { const value = item.points[categoryIndex]?.value; if (!item.reference && value != null) { if (value >= 0) positive += value; else negative += value } })
    return [positive, negative, ...series.filter((item) => item.reference).map((item) => item.points[categoryIndex]?.value ?? 0)]
  })
  if (dateAxis) {
    const edgeStacks = new Map<number, { positive: number; negative: number }>()
    for (const item of series) {
      const valid = item.points.flatMap((point, index) => point.value != null && Number.isFinite(point.value) ? [index] : [])
      for (let i = 1; i < valid.length; i++) {
        const left = valid[i - 1], right = valid[i], a = item.points[left], b = item.points[right]
        if (!(a.category instanceof Date) || !(b.category instanceof Date) || +a.category >= +b.category) continue
        if (item.missing !== 'connect' && item.points.slice(left + 1, right).some((point) => !point.absent)) continue
        if (item.missing === 'gap' && missingCalendarPeriod(a.category, b.category, item.frequency ?? dateAxis.frequency)) continue
        for (const edge of [dateAxis.min, dateAxis.max]) {
          if (edge <= +a.category || edge >= +b.category) continue
          const fraction = (edge - +a.category) / (+b.category - +a.category)
          const value = item.interpolation === 'step-start' ? b.value! : item.interpolation === 'step-end' ? a.value! : a.value! + (b.value! - a.value!) * fraction
          if (stack === 'none' || item.reference) scaleValues.push(value)
          else {
            const total = edgeStacks.get(edge) ?? { positive: 0, negative: 0 }
            if (value >= 0) total.positive += value
            else total.negative += value
            edgeStacks.set(edge, total)
          }
        }
      }
    }
    for (const total of edgeStacks.values()) scaleValues.push(total.positive, total.negative)
  }
  const automatic = stack === 'normalized' ? { min: scaleValues.some((value) => value != null && value < 0) ? -100 : 0, max: scaleValues.some((value) => value != null && value > 0) || !scaleValues.some((value) => value != null && value < 0) ? 100 : 0, step: 20 } : niceNumericScale(scaleValues, area)
  const positives = scaleValues.filter((value): value is number => value != null && value > 0)
  const logMin = 10 ** Math.floor(Math.log10(positives.length ? Math.min(...positives) : 1))
  const logMaxBase = 10 ** Math.ceil(Math.log10(positives.length ? Math.max(...positives) : 10))
  const logMax = logMaxBase <= logMin ? logMin * 10 : logMaxBase
  const [configuredMin, configuredMax] = orderedBounds(config.yAxisMin, config.yAxisMax)
  const valueDomain = config.yAxisScaleType === 'log'
    ? { min: configuredMin != null && configuredMin > 0 ? configuredMin : logMin, max: configuredMax != null && configuredMax > (configuredMin != null && configuredMin > 0 ? configuredMin : logMin) ? configuredMax : logMax, step: config.yAxisStep ?? automatic.step }
    : { min: configuredMin ?? automatic.min, max: configuredMax ?? automatic.max, step: config.yAxisStep ?? automatic.step }
  const categoryStyle = config.xAxisLabelText ?? config.axisLabelText, valueStyle = config.yAxisLabelText ?? config.axisLabelText
  const categoryAxis = axis({ id: 'category', channel: 'category', orientation: 'horizontal', placement: { kind: 'side', side: config.xAxisPosition }, line: { visible: config.showXAxisLine }, ticks: { visible: config.showXTicks, length: config.tickLength }, labels: { visible: config.showXAxisLabels ?? true, size: 0, gap: config.xAxisLabelGap ?? 8, rotation: planned.rotation, style: { ...categoryStyle, size: planned.fontSize } }, title: { visible: config.showXAxisTitle, text: config.xAxisTitle, size: 0, gap: config.xAxisTitleGap, style: config.xAxisTitleText ?? config.axisTitleText } })
  const valueAxis = axis({ id: 'value', channel: 'value', orientation: 'vertical', placement: { kind: 'side', side: config.yAxisPosition }, line: { visible: config.showYAxisLine }, ticks: { visible: config.showYTicks, length: config.tickLength }, labels: { visible: config.showYAxisLabels ?? true, size: 0, gap: config.yAxisLabelGap ?? 8, placement: config.valueAxisLabelPlacement, style: valueStyle }, title: { visible: config.showYAxisTitle, text: config.yAxisTitle, size: 0, gap: config.yAxisTitleGap, style: config.yAxisTitleText ?? config.axisTitleText } })
  const directRequested = policy.directRequested ?? Boolean(config.showDirectLabels)
  const directItems = series.map((item, index) => {
    const style = config.seriesStyles[item.name]
    const directStyle = style?.directLabelText ?? config.directLabelText ?? config.legendText
    return { seriesId: item.id, label: style?.legendLabel?.trim() || item.name, note: style?.legendNote?.trim() || undefined, visible: directRequested && (style?.showDirectLabel ?? policy.directVisible?.(prepared.series[index]) ?? true), style: { ...directStyle, color: style?.directLabelText?.color ?? item.color }, color: item.color, leaderLine: style?.showLegendLine ?? config.showDirectLabelLines ?? false }
  })
  const legendItems = policy.legendItems?.(series) ?? series.map((item): CategoricalLegendItem => ({ id: seriesLegendItemId(item.id), label: config.seriesStyles[item.name]?.legendLabel?.trim() || item.name, visible: config.seriesStyles[item.name]?.showLegendItem ?? true, color: item.color, target: { kind: 'series', seriesId: item.id } }))
  const guides: GuideSpec[] = [
    ...(colorScale ? [colorScale.legend()] : [{ id: 'legend', kind: 'categorical-legend', visible: Boolean(config.showLegend && !directRequested && legendItems.some((item) => item.visible)), coordinateSpace: 'content', position: config.legendPosition ?? 'top', items: legendItems } satisfies GuideSpec]),
    { id: 'direct-series', kind: 'direct-series', visible: directItems.some((item) => item.visible), coordinateSpace: 'plot', side: policy.directSide ?? (config.yAxisPosition === 'right' ? 'left' : 'right'), items: directItems },
  ]
  categoryAxis.timeScale = dateAxis
  const elements: ChartElement[] = [
    ...series.flatMap((item) => item.points.map((point): ChartElement => ({ id: point.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: point.seriesId, datumId: point.datumId, legacyKey: point.legacyKey }))),
    ...categories.map((category): ChartElement => ({ id: `category-label:${category.id}`, role: 'category-label', coordinateSpace: 'canvas', selectable: true, axisId: 'category', datumId: category.id, text: category.label })),
    ...series.map((item): ChartElement => ({ id: `legend-item:${item.id}`, role: 'legend-item', coordinateSpace: 'canvas', selectable: true, seriesId: item.id, text: item.name })),
  ]
  const frameElements = ([['title', config.title, config.titleText], ['subtitle', config.subtitle, config.subtitleText], ['note', config.note, config.noteText], ['source', config.source, config.sourceText]] as const)
    .filter(([, text], index) => Boolean(text) && (index === 0 ? config.showTitle !== false : index === 1 ? config.showSubtitle !== false : index === 2 ? config.showNote !== false : config.showSource !== false))
    .map(([role, text, style]) => ({ id: `frame:${role}`, role, text, style }))
  const plot = area
    ? { kind: 'area', categoryPlacement: 'point', stacking: stack, categories, dateAxis, categoryLabelPlan: planned, categoryAxis, valueAxis, valueDomain, series: series as AreaSeriesScene[] } satisfies CartesianAreaPlotScene
    : { kind: 'line', categoryPlacement: 'point', categories, dateAxis, categoryLabelPlan: planned, categoryAxis, valueAxis, valueDomain, series: series as LineSeriesScene[], ...(colorScale?.gradient && { colorGradient: colorScale.gradient }) } satisfies CartesianLinePlotScene
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, elements, guides, frameElements, plot }
}

export function compileNativePointScene(table: DataTable, config: ChartConfig, kind: NativePointKind): NativeChartScene {
  return compilePreparedPointScene(table, config, kind, prepareVisibleChartData(table, config))
}

export function compileNativeLineScene(table: DataTable, config: ChartConfig): NativeLineChartScene {
  if (!isNativeLineKind(config.kind)) throw new Error(`Native line compiler cannot compile ${config.kind}.`)
  if (config.kind === 'seasonal-line') {
    const effective = { ...config, dateLabelFormat: 'month-only-ru' as const, dateAxisStepUnit: 'month' as const, dateAxisAnchor: undefined, xAxisMin: '', xAxisMax: '', xAxisStep: 1 }
    const accents = new Set(config.seasonalAccentYears ?? [])
    const prepared = prepareVisibleChartData(table, effective)
    const distributed = config.colorEncoding?.mode === 'bins' || Boolean(activeLineColorDistribution(config))
    const individualColor = (name: string) => distributed || seriesColorOverride(config, name) != null
    return compilePreparedPointScene(table, effective, config.kind, prepared, {
      categoryId: (_value, month) => syntheticDatumId('month', month),
      datumId: (source, month) => aggregateDatumId(month, source.name),
      color: (source) => seriesColorOverride(config, source.name) ?? (accents.has(source.name) ? config.color : config.seasonalMutedColor ?? '#d9d7df'),
      presentation: (source, index) => accents.has(source.name)
        ? { emphasis: 'accent', opacity: 1, layerPriority: index }
        : distributed ? { emphasis: 'normal', opacity: 1 }
          : { emphasis: 'muted', opacity: individualColor(source.name) ? 1 : config.seasonalMutedOpacity ?? .45 },
      directSide: 'right',
      directRequested: Boolean(config.showDirectLabels),
      directVisible: (source) => accents.has(source.name),
      legendItems: (compiledSeries) => {
        const individual = [...compiledSeries.filter((item) => accents.has(item.name)), ...compiledSeries.filter((item) => !accents.has(item.name) && individualColor(item.name))]
        const grouped = compiledSeries.filter((item) => !accents.has(item.name) && !individualColor(item.name))
        const items: CategoricalLegendItem[] = individual.map((item) => ({ id: seriesLegendItemId(item.id), label: config.seriesStyles[item.name]?.legendLabel?.trim() || item.name, visible: config.seriesStyles[item.name]?.showLegendItem ?? true, color: item.color, target: { kind: 'series', seriesId: item.id } }))
        if (grouped.length) {
          const override = config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]
          items.push({ id: SEASONAL_OTHERS_LEGEND_ITEM_ID, label: override?.label?.trim() || SEASONAL_OTHERS_LEGEND_LABEL, visible: override?.visible ?? true, color: grouped[0].color, target: { kind: 'group', seriesIds: grouped.map((item) => item.id) } })
        }
        return items
      },
    }) as NativeLineChartScene
  }
  return compileNativePointScene(table, config, config.kind) as NativeLineChartScene
}
