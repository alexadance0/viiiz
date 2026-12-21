import { numericColorDomain, numericColorSettings } from '../../../core/numericColorScale'
import { seriesMissingMode } from '../../../core/smartLabels'
import { isScatterChart } from '../../../core/chartKinds'
import { continuousDateLabel, planDateAxisTicks } from '../../../core/chartDateAxis'
import { axisValue, dateValue, niceNumericScale, orderedBounds } from '../../../core/chartScale'
import { seriesLegendItemId } from '../../../core/legend'
import { formatChartNumber, formatXAxisNumber } from '../../../core/numberFormat'
import { getSeriesColor, seriesColorOverride } from '../../../core/seriesColor'
import { formatTimeValue } from '../../../core/timeFrequency'
import { createColorEncoding, formatColorMetric, validateColorEncoding } from '../../../core/colorEncoding'
import type { ChartConfig, DataTable, DataValue, MarkerShape } from '../../../core/types'
import { aggregateDatumId, markElementId, rawDatumId, seriesId, type ChartElement } from '../../../entities/chart/model/ChartElement'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import type { CartesianXYPlotScene, LayerId, NativeXYChartScene, XYPointScene, XYQuadrantLayerScene, XYSeriesScene, XYTrendLayerScene } from '../../../entities/chart/model/ChartScene'
import type { AxisSpec } from '../../chart-layout/axisLayout'
import type { GuideSpec } from '../../chart-layout/guides/types'
import { legacyPointElementKey } from '../line/compiler'
import { inferBubbleSizeField, inferScatterLabelField } from './inference'
import { linearRegression, sampleRegression } from './regression'
import { encodeBubbleDiameter, niceSizeGuideValue, normalizeSizeRange } from './sizeEncoding'

export const isNativeXYKind = isScatterChart
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const layerId = (value: string) => value as LayerId
const axis = (input: AxisSpec) => input
const coordinate = (value: DataValue) => value instanceof Date ? value.getTime() : Number(value)

export function validXYRows(table: DataTable, config: ChartConfig) {
  const yFields = config.yFields.length ? config.yFields : [config.yField]
  return table.rows.flatMap((row, rowIndex) => {
    const x = row[config.xField]
    const validX = typeof x === 'number' && Number.isFinite(x) || x instanceof Date && !Number.isNaN(x.getTime())
    return validX && yFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field])) ? [{ row, rowIndex }] : []
  })
}

export function inferNativeXYMapping(table: DataTable) {
  const numeric = table.columns.filter((field) => table.rows.some((row) => typeof row[field] === 'number' && Number.isFinite(row[field])))
  const date = table.columns.find((field) => table.rows.some((row) => row[field] instanceof Date))
  const xField = date ?? numeric[0] ?? table.columns[0] ?? ''
  const yField = numeric.find((field) => field !== xField) ?? numeric[0] ?? table.columns.find((field) => field !== xField) ?? xField
  return { xField, yField, yFields: yField ? [yField] : [] }
}

export function validateNativeXYMapping(table: DataTable, config: ChartConfig) {
  const errors = validateColorEncoding(table, config)
  if (!config.xField || !table.columns.includes(config.xField)) errors.push({ field: 'xField', message: 'Выберите колонку для оси X.' })
  const numeric = (field?: string) => Boolean(field && table.columns.includes(field) && table.rows.some((row) => typeof row[field] === 'number' && Number.isFinite(row[field])))
  const yFields = config.yFields.length ? config.yFields : [config.yField]
  if (!yFields.some(numeric)) errors.push({ field: 'yField', message: 'Выберите числовую колонку для значения.' })
  if (!table.rows.some((row) => typeof row[config.xField] === 'number' && Number.isFinite(row[config.xField]) || row[config.xField] instanceof Date && !Number.isNaN((row[config.xField] as Date).getTime()))) errors.push({ field: 'xField', message: 'Для этого графика ось X должна быть числовой или датой.' })
  if (config.kind === 'bubble' && !numeric(config.scatterSizeField)) errors.push({ field: 'scatterSizeField', message: 'Выберите числовую колонку для размера пузырька.' })
  if (config.kind === 'connected-scatter' && config.scatterOrderField && !table.columns.includes(config.scatterOrderField)) errors.push({ field: 'scatterOrderField', message: 'Выберите существующую колонку для порядка соединения точек.' })
  return { ok: errors.length === 0, errors }
}

function orderedConnectionRows(table: DataTable, config: ChartConfig, group: string) {
  const field = config.scatterOrderField
  const rows = table.rows.map((row, rowIndex) => ({ row, rowIndex })).filter(({ row }) => !config.scatterColorField || String(row[config.scatterColorField] ?? 'Без категории') === group)
  if (!field) return config.scatterOrderDirection === 'desc' ? rows.reverse() : rows
  const collator = new Intl.Collator('ru', { numeric: true })
  const direction = config.scatterOrderDirection === 'desc' ? -1 : 1
  return rows.filter(({ row }) => {
    const value = row[field]
    return value instanceof Date ? Number.isFinite(value.getTime()) : typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && Boolean(value.trim())
  }).sort((left, right) => {
    const a = left.row[field], b = right.row[field]
    const av = a instanceof Date ? a.getTime() : a, bv = b instanceof Date ? b.getTime() : b
    return (typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv))) * direction || left.rowIndex - right.rowIndex
  })
}

export function compileNativeXYScene(table: DataTable, config: ChartConfig): NativeXYChartScene {
  if (!isNativeXYKind(config.kind)) throw new Error(`Native XY compiler cannot compile ${config.kind}.`)
  const variant = config.kind
  const yFields = (config.yFields.length ? config.yFields : [config.yField]).filter(Boolean)
  const rows = validXYRows(table, config)
  const dateAxis = rows.some(({ row }) => row[config.xField] instanceof Date)
  const xValues = rows.map(({ row }) => coordinate(row[config.xField]))
  const automaticX = niceNumericScale(xValues)
  const automaticDateDomain = { minimum: xValues.length ? Math.min(...xValues) : 0, maximum: xValues.length ? Math.max(...xValues) : 1 }
  const [manualXMin, manualXMax] = orderedBounds(dateAxis ? dateValue(config.xAxisMin) : axisValue(config.xAxisMin), dateAxis ? dateValue(config.xAxisMax) : axisValue(config.xAxisMax))
  const [manualYMin, manualYMax] = orderedBounds(config.yAxisMin, config.yAxisMax)
  const calendarAxis = dateAxis ? planDateAxisTicks(rows.map(({ row }) => row[config.xField]), table, config) : undefined
  const xScale = {
    calendarTicks: calendarAxis?.ticks,
    type: dateAxis ? 'time' as const : 'linear' as const,
    minimum: manualXMin ?? (dateAxis ? calendarAxis?.min : automaticX.min),
    maximum: manualXMax ?? (dateAxis ? calendarAxis?.max : automaticX.max),
    step: dateAxis ? undefined : config.xAxisStep ?? automaticX.step,
    timeProfile: dateAxis ? table.timeProfiles?.[config.xField] : undefined,
    dateLabelFormat: dateAxis ? config.dateLabelFormat : undefined,
    automaticDomain: { minimum: dateAxis ? calendarAxis?.min ?? automaticDateDomain.minimum : automaticX.min, maximum: dateAxis ? calendarAxis?.max ?? automaticDateDomain.maximum : automaticX.max, step: dateAxis ? undefined : automaticX.step },
  }
  const sizeField = variant === 'bubble' ? config.scatterSizeField : undefined
  const sizeValues = sizeField ? rows.flatMap(({ row }) => typeof row[sizeField] === 'number' && Number.isFinite(row[sizeField]) ? [row[sizeField] as number] : []) : []
  const magnitudes = sizeValues.map(Math.abs)
  const minimumMagnitude = magnitudes.length ? Math.min(...magnitudes) : 0
  const maximumMagnitude = magnitudes.length ? Math.max(...magnitudes) : 1
  const sizeRange = normalizeSizeRange(config.scatterSizeMin, config.scatterSizeMax)
  const missingDiameter = config.scatterPointSize ?? 10
  const sizeEncoding = sizeField ? { field: sizeField, domain: { minimumMagnitude, maximumMagnitude }, range: sizeRange, scale: 'sqrt-absolute' as const, missingDiameter } : undefined
  const groups = config.scatterColorField ? [...new Set(rows.map(({ row }) => String(row[config.scatterColorField!] ?? 'Без категории')))] : ['']
  const defaultLabelField = config.scatterLabelField || inferScatterLabelField(table, config.xField, yFields, sizeField, config.scatterColorField)
  const globalLabelVisible = config.scatterShowLabels ?? config.showValues
  const colorEncoding = config.colorEncoding?.mode === 'bins' ? config.colorEncoding : undefined
  const colorField = colorEncoding?.field
  const groupFor = (row: DataTable['rows'][number]) => config.scatterColorField ? String(row[config.scatterColorField] ?? 'Без категории') : ''
  const seriesName = (yField: string, group: string) => config.scatterColorField ? yFields.length === 1 ? group : `${yField} · ${group}` : yField
  const pointY = (row: DataTable['rows'][number], yField: string, name: string) => {
    const value = row[yField]
    if (value == null && variant === 'connected-scatter' && seriesMissingMode(config, name) === 'zero') return 0
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const pointColorValue = (row: DataTable['rows'][number], y: number) => {
    const value = colorField ? row[colorField] : y
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const visiblePoint = (x: number, y: number) => (xScale.minimum == null || x >= xScale.minimum) && (xScale.maximum == null || x <= xScale.maximum)
    && (manualYMin == null || y >= manualYMin) && (manualYMax == null || y <= manualYMax)
    && (config.yAxisScaleType !== 'log' || y > 0)
  const numericScale = numericColorSettings(config)
  const domain = numericScale && numericColorDomain(numericScale, rows.flatMap(({ row }) =>
    yFields.flatMap((field) => {
      const y = pointY(row, field, seriesName(field, groupFor(row)))
      return y != null && visiblePoint(coordinate(row[config.xField]), y) ? [pointColorValue(row, y)] : []
    })))
  const colorScale = colorEncoding && createColorEncoding(table, config, 'scatter', domain)
  const seriesOrder = new Map((config.seriesOrder ?? []).map((name, index) => [name, index]))
  const series: XYSeriesScene[] = yFields.flatMap((yField, fieldIndex) => groups.map((group, groupIndex) => {
    const name = seriesName(yField, group)
    const style = config.seriesStyles[name]
    const labelField = style?.scatterLabelField === '' ? inferScatterLabelField(table, config.xField, yFields, sizeField, config.scatterColorField) : style?.scatterLabelField ?? defaultLabelField
    const color = seriesColorOverride(config, name) ?? (config.scatterColorField ? seriesColorOverride(config, group) : undefined) ?? getSeriesColor(config, name, config.scatterColorField ? groupIndex : fieldIndex)
    const id = seriesId(`xy:${yField}`, config.scatterColorField ? group : '')
    const pointsByRow = new Map<number, XYPointScene>()
    const points = rows.flatMap(({ row, rowIndex }): XYPointScene[] => {
      const sourceY = pointY(row, yField, name)
      if (sourceY == null || groupFor(row) !== group) return []
      const sourceX = row[config.xField]
      const x = coordinate(sourceX)
      const legacyKey = legacyPointElementKey(name, variant === 'connected-scatter' ? `row:${rowIndex}` : sourceX)
      const override = config.elementStyles[legacyKey]
      const datumId = config.aggregation === 'none' ? rawDatumId(rowIndex, yField) : aggregateDatumId(`${rowIndex}:${coordinate(sourceX)}`, yField)
      const sizeValue = sizeField && typeof row[sizeField] === 'number' && Number.isFinite(row[sizeField]) ? row[sizeField] as number : undefined
      const seriesSize = style?.markerSize ?? config.scatterPointSize ?? 10
      const size = override?.markerSize ?? (sizeEncoding ? encodeBubbleDiameter(sizeValue, { ...sizeRange, maximumMagnitude, missingDiameter }) : seriesSize)
      const colorValue = pointColorValue(row, sourceY)
      const encoded = colorScale?.resolve([], colorValue, visiblePoint(x, sourceY))
      const stroke = override?.markerBorder ?? override?.color ?? encoded?.color ?? style?.markerBorder ?? style?.color ?? color
      const fill = override?.markerFill ?? (encoded
        ? config.scatterHollow ? 'transparent' : override?.color ?? encoded.color
        : style?.markerFill ?? (config.scatterHollow ? 'transparent' : override?.color ?? color))
      const point: XYPointScene = {
        type: 'xy-point', id: markElementId(id, datumId), datumId, seriesId: id, legacyKey,
        x, y: sourceY, sourceX, sourceY,
        displayX: sourceX instanceof Date ? formatTimeValue(sourceX, table.timeProfiles?.[config.xField], config.dateLabelFormat) : formatXAxisNumber(sourceX, config),
        displayY: formatChartNumber(sourceY, config),
        colorValue: colorScale ? colorValue : undefined,
        displayColorValue: colorField ? colorValue == null ? encoded?.label : formatColorMetric(colorValue) : undefined,
        marker: { shape: override?.markerShape ?? style?.markerShape ?? 'circle', size, fill, stroke, strokeWidth: override?.markerBorderWidth ?? style?.markerBorderWidth ?? config.scatterBorderWidth ?? 1, opacity: clamp01(override?.fillOpacity ?? style?.fillOpacity ?? config.scatterOpacity ?? .78) },
        label: { visible: override?.showLabel ?? (globalLabelVisible && style?.showValueLabels !== false), text: override?.label || (labelField ? String(row[labelField] ?? '') : formatChartNumber(sourceY, config)), position: override?.labelPosition ?? style?.scatterLabelPosition ?? config.scatterLabelPosition ?? 'auto', style: { ...config.valueText, ...style?.valueText, ...((style?.valueLabelColorBySeries ?? config.valueLabelColorBySeries) ? { color } : {}), ...override?.valueText }, collision: 'shift-y-hide-overlap' },
        displayOrder: config.scatterOrderField && row[config.scatterOrderField] != null ? row[config.scatterOrderField] instanceof Date ? formatTimeValue(row[config.scatterOrderField] as Date, table.timeProfiles?.[config.scatterOrderField], 'day-month-year') : String(row[config.scatterOrderField]) : undefined,
        sizeValue, displaySizeValue: sizeValue == null ? undefined : formatChartNumber(sizeValue, config), colorGroup: config.scatterColorField ? group : undefined,
      }
      if (variant === 'connected-scatter') pointsByRow.set(rowIndex, point)
      return [point]
    })
    const connection = variant === 'connected-scatter' ? { points: orderedConnectionRows(table, config, group).map(({ rowIndex }) => pointsByRow.get(rowIndex) ?? null), stroke: { color, width: style?.lineWidth ?? config.scatterConnectionWidth ?? 2, type: style?.lineType ?? config.scatterConnectionType ?? 'solid' as const, opacity: clamp01(config.scatterConnectionOpacity ?? .8) } } : undefined
    return { id, name, yField, colorGroup: config.scatterColorField ? group : undefined, color, visible: true, points, ...(connection ? { connection } : {}) }
  })).sort((left, right) => (seriesOrder.get(left.name) ?? Number.MAX_SAFE_INTEGER) - (seriesOrder.get(right.name) ?? Number.MAX_SAFE_INTEGER))
  const yValues = series.flatMap((item) => item.points.filter((point) => (manualXMin == null || point.x >= manualXMin) && (manualXMax == null || point.x <= manualXMax)).map((point) => point.y))
  if (variant === 'connected-scatter') {
    for (const item of series) {
      const sourcePoints = item.connection?.points ?? []
      const points = seriesMissingMode(config, item.name) === 'connect' ? sourcePoints.filter((point) => point != null) : sourcePoints
      for (let index = 1; index < points.length; index++) {
        const a = points[index - 1], b = points[index]
        if (!a || !b || a.x === b.x) continue
        for (const edge of [manualXMin, manualXMax]) {
          if (edge == null || edge <= Math.min(a.x, b.x) || edge >= Math.max(a.x, b.x)) continue
          yValues.push(a.y + (b.y - a.y) * (edge - a.x) / (b.x - a.x))
        }
      }
    }
  }
  const automaticY = niceNumericScale(yValues)
  const positives = yValues.filter((value) => value > 0)
  const logMin = 10 ** Math.floor(Math.log10(positives.length ? Math.min(...positives) : 1))
  const rawLogMax = 10 ** Math.ceil(Math.log10(positives.length ? Math.max(...positives) : 10))
  const yScale = config.yAxisScaleType === 'log'
    ? { type: 'log' as const, minimum: manualYMin != null && manualYMin > 0 ? manualYMin : logMin, maximum: manualYMax != null && manualYMax > logMin ? manualYMax : Math.max(logMin * 10, rawLogMax), step: undefined, automaticDomain: { minimum: logMin, maximum: Math.max(logMin * 10, rawLogMax) } }
    : { type: 'linear' as const, minimum: manualYMin ?? automaticY.min, maximum: manualYMax ?? automaticY.max, step: config.yAxisStep ?? automaticY.step, automaticDomain: { minimum: automaticY.min, maximum: automaticY.max, step: automaticY.step } }
  const xStyle = config.xAxisLabelText ?? config.axisLabelText, yStyle = config.yAxisLabelText ?? config.axisLabelText
  const xAxis = axis({ id: 'x', channel: 'x', orientation: 'horizontal', placement: { kind: 'side', side: config.xAxisPosition }, line: { visible: config.showXAxisLine }, ticks: { visible: config.showXTicks, length: config.tickLength }, labels: { visible: config.showXAxisLabels ?? true, size: 0, gap: config.xAxisLabelGap ?? 8, rotation: typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0, style: xStyle }, title: { visible: config.showXAxisTitle, text: config.xAxisTitle, size: 0, gap: config.xAxisTitleGap, style: config.xAxisTitleText ?? config.axisTitleText } })
  const yAxis = axis({ id: 'y', channel: 'y', orientation: 'vertical', placement: { kind: 'side', side: config.yAxisPosition }, line: { visible: config.showYAxisLine }, ticks: { visible: config.showYTicks, length: config.tickLength }, labels: { visible: config.showYAxisLabels ?? true, size: 0, gap: config.yAxisLabelGap ?? 8, placement: config.valueAxisLabelPlacement, style: yStyle }, title: { visible: config.showYAxisTitle, text: config.yAxisTitle, size: 0, gap: config.yAxisTitleGap, style: config.yAxisTitleText ?? config.axisTitleText } })
  const referenceStroke = { color: config.scatterReferenceColor ?? config.zeroLineColor ?? '#8a8791', width: config.scatterReferenceWidth ?? config.zeroLineWidth ?? 1.5, type: config.scatterReferenceType ?? config.zeroLineType ?? 'dashed' as const, opacity: 1 }
  const analyticalLayers: CartesianXYPlotScene['analyticalLayers'] = []
  if (Number.isFinite(config.scatterXReference)) analyticalLayers.push({ id: layerId('layer:reference:x'), kind: 'reference', axis: 'x', value: config.scatterXReference!, stroke: referenceStroke })
  if (Number.isFinite(config.scatterYReference)) analyticalLayers.push({ id: layerId('layer:reference:y'), kind: 'reference', axis: 'y', value: config.scatterYReference!, stroke: referenceStroke })
  if (config.showZeroLine && yScale.type !== 'log' && config.scatterYReference !== 0) analyticalLayers.push({ id: layerId('layer:reference:y:zero'), kind: 'reference', axis: 'y', value: 0, stroke: { color: config.zeroLineColor ?? '#8a8791', width: config.zeroLineWidth ?? 1.5, type: config.zeroLineType ?? 'dashed', opacity: 1 } })
  const xMinimum = xScale.minimum ?? xScale.automaticDomain.minimum, xMaximum = xScale.maximum ?? xScale.automaticDomain.maximum
  const yMinimum = yScale.minimum ?? yScale.automaticDomain.minimum, yMaximum = yScale.maximum ?? yScale.automaticDomain.maximum
  if (config.scatterDiagonal && !dateAxis) {
    const minimum = Math.max(xMinimum, yMinimum), maximum = Math.min(xMaximum, yMaximum)
    if (Number.isFinite(minimum) && Number.isFinite(maximum) && maximum >= minimum) analyticalLayers.push({ id: layerId('layer:reference:diagonal'), kind: 'reference', axis: 'diagonal', segment: [{ x: minimum, y: minimum }, { x: maximum, y: maximum }], stroke: { color: config.scatterDiagonalColor ?? '#8a8791', width: config.scatterDiagonalWidth ?? 1.5, type: config.scatterDiagonalType ?? 'dashed', opacity: 1 } })
  }
  if (config.scatterQuadrants && Number.isFinite(config.scatterXReference) && Number.isFinite(config.scatterYReference)) {
    const xr = Math.max(xMinimum, Math.min(xMaximum, config.scatterXReference!)), yr = Math.max(yMinimum, Math.min(yMaximum, config.scatterYReference!))
    const colors = config.scatterQuadrantColors ?? ['#dfeee8', '#e7eef8', '#f8e5e3', '#f2eadb'], labels = config.scatterQuadrantLabels ?? ['', '', '', '']
    const regions: XYQuadrantLayerScene['regions'] = [
      { position: 'top-left', xMinimum, xMaximum: xr, yMinimum: yr, yMaximum, fillColor: colors[0], fillOpacity: .22, label: labels[0], labelStyle: config.valueText },
      { position: 'top-right', xMinimum: xr, xMaximum, yMinimum: yr, yMaximum, fillColor: colors[1], fillOpacity: .22, label: labels[1], labelStyle: config.valueText },
      { position: 'bottom-right', xMinimum: xr, xMaximum, yMinimum, yMaximum: yr, fillColor: colors[2], fillOpacity: .22, label: labels[2], labelStyle: config.valueText },
      { position: 'bottom-left', xMinimum, xMaximum: xr, yMinimum, yMaximum: yr, fillColor: colors[3], fillOpacity: .22, label: labels[3], labelStyle: config.valueText },
    ]
    analyticalLayers.push({ id: layerId('layer:quadrants'), kind: 'quadrants', xReference: xr, yReference: yr, regions })
  }
  series.forEach((item) => {
    const style = config.seriesStyles[item.name]
    if (!(style?.scatterTrendline ?? config.scatterTrendline)) return
    const logarithmic = yScale.type === 'log'
    const points = logarithmic ? item.points.filter(({ y }) => y > 0).map(({ x, y }) => ({ x, y: Math.log10(y) })) : item.points
    const regression = linearRegression(points)
    if (!regression) return
    const observed = points.map(({ x }) => x)
    const fromLog = (value: number) => Math.min(Number.MAX_VALUE, Math.max(Number.MIN_VALUE, 10 ** value))
    const samples = sampleRegression(regression, Math.min(...observed, xMinimum), Math.max(...observed, xMaximum)).map(({ x, y, lower, upper }) => logarithmic ? { x, y: fromLog(y), lower: fromLog(lower), upper: fromLog(upper) } : { x, y, lower, upper })
    const color = style?.scatterTrendColor ?? config.scatterTrendColor ?? item.color
    const bandColor = style?.scatterTrendColor ?? (series.length > 1 ? item.color : color)
    const bandVisible = style?.scatterTrendBand ?? config.scatterTrendBand
    const trend: XYTrendLayerScene = { id: layerId(`layer:${item.id}:trend`), kind: 'trend', sourceSeriesId: item.id, regression: { slope: regression.slope, intercept: regression.intercept }, stroke: { color, width: style?.scatterTrendWidth ?? config.scatterTrendWidth ?? 2, type: style?.scatterTrendType ?? config.scatterTrendType ?? 'dashed', opacity: 1 }, samples: samples.map(({ x, y }) => ({ x, y })) }
    if (bandVisible) trend.confidenceBand = { id: layerId(`layer:${item.id}:trend-band`), sourceSeriesId: item.id, fillColor: bandColor, fillOpacity: clamp01(style?.scatterTrendBandOpacity ?? config.scatterTrendBandOpacity ?? .12), samples: samples.map(({ x, lower, upper }) => ({ x, lower, upper })) }
    analyticalLayers.push(trend)
  })
  const guides: GuideSpec[] = colorScale ? [colorScale.legend()] : [{ id: 'legend', kind: 'categorical-legend', visible: Boolean(config.showLegend && series.length), coordinateSpace: 'content', position: config.legendPosition ?? 'top', items: series.map((item) => ({ id: seriesLegendItemId(item.id), label: config.seriesStyles[item.name]?.legendLabel?.trim() || item.name, visible: config.seriesStyles[item.name]?.showLegendItem ?? true, color: item.color, marker: { kind: 'point' }, target: { kind: 'series', seriesId: item.id } })) }]
  if (sizeEncoding && config.scatterSizeLegend !== false && sizeValues.length) {
    const values = niceSizeGuideValue(maximumMagnitude) === minimumMagnitude ? [minimumMagnitude] : [niceSizeGuideValue(maximumMagnitude), minimumMagnitude]
    const shapeCounts = new Map<MarkerShape, number>()
    for (const item of series) for (const { marker, sizeValue } of item.points) {
      if (sizeValue != null) shapeCounts.set(marker.shape, (shapeCounts.get(marker.shape) ?? 0) + 1)
    }
    const shape = [...shapeCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'circle'
    guides.push({ id: 'size-scale', kind: 'size-scale', visible: true, coordinateSpace: 'plot', position: config.scatterSizeLegendPosition ?? 'top-left', title: config.scatterSizeLegendTitle || sizeField!, items: values.map((value) => ({ value, label: formatChartNumber(value, config), diameter: encodeBubbleDiameter(value, { ...sizeRange, maximumMagnitude, missingDiameter }) })), style: config.legendText, marker: { shape, stroke: config.legendText.color, strokeWidth: 1 } })
  }
  xAxis.timeScale = calendarAxis
  const elements: ChartElement[] = [
    ...series.flatMap((item) => item.points.map((point): ChartElement => ({ id: point.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: point.seriesId, datumId: point.datumId, legacyKey: point.legacyKey }))),
    ...series.map((item): ChartElement => ({ id: `legend-item:${item.id}`, role: 'legend-item', coordinateSpace: 'canvas', selectable: true, seriesId: item.id, text: item.name })),
  ]
  const frameElements = ([['title', config.title, config.titleText], ['subtitle', config.subtitle, config.subtitleText], ['note', config.note, config.noteText], ['source', config.source, config.sourceText]] as const)
    .filter(([, text], index) => Boolean(text) && (index === 0 ? config.showTitle !== false : index === 1 ? config.showSubtitle !== false : index === 2 ? config.showNote !== false : config.showSource !== false))
    .map(([role, text, style]) => ({ id: `frame:${role}`, role, text, style }))
  const colorGradient = colorScale?.gradient
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, elements, guides, frameElements, plot: { kind: 'xy', variant, xAxis, yAxis, xScale, yScale, series, sizeEncoding, analyticalLayers, colorGradient } }
}

export const formatNativeXYDateTick = continuousDateLabel
export { inferBubbleSizeField, inferScatterLabelField }
