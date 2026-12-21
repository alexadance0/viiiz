import { color, graphic, init, type ECharts } from 'echarts/core'
import { formatYAxisNumber, numberDisplayMultiplier } from '../../../core/numberFormat'
import { formatTimeValue } from '../../../core/timeFrequency'
import { planDateAxisTicks } from '../../../core/chartDateAxis'
import { contrastText, visibleFillColor } from '../../../core/color'
import type { ChartConfig, LineInset } from '../../../core/types'
import { supportsDateLineInset } from '../../../core/chartKinds'
import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'
import type { Rect } from '../../chart-layout/geometry'
import { numericTicks } from '../../chart-layout/axisTicks'
import type { lineColorGradient } from './lineColorGradient'

export const insetMinimum = { width: 160, height: 112 }
const insetShadeOpacity = .025
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function fitInsetFrame(frame: Rect, width: number, height: number): Rect {
  const w = clamp(Math.round(frame.width), Math.min(insetMinimum.width, width), width)
  const h = clamp(Math.round(frame.height), Math.min(insetMinimum.height, height), height)
  return { x: clamp(Math.round(frame.x), 0, width - w), y: clamp(Math.round(frame.y), 0, height - h), width: w, height: h }
}

export function insetFrame(inset: LineInset, width: number, height: number, scene: ResolvedScene) {
  const rail = scene.geometry.reservations['line-inset:right']
  if (inset.placement === 'right' && rail) {
    const plot = scene.geometry.plot
    return { x: Math.round(rail.x), y: Math.round(plot.y), width: Math.max(1, Math.floor(rail.width)), height: Math.max(1, Math.floor(plot.height)) }
  }
  const { x, y, width: w, height: h } = inset.frame
  return fitInsetFrame({ x: x * width, y: y * height, width: w * width, height: h * height }, width, height)
}

export const relativeInsetFrame = ({ x, y, width: w, height: h }: Rect, width: number, height: number) =>
  ({ x: x / width, y: y / height, width: w / width, height: h / height })

export function insetPlot(scene: ResolvedScene | null, config: ChartConfig) {
  if (!supportsDateLineInset(config.kind) || scene?.plot.kind !== 'line' || !scene.plot.dateAxis || scene.compatibilityConfig.xField !== config.xField) return
  return { ...scene.plot, dateAxis: scene.plot.dateAxis }
}

type Point = { x: number; y: number }
const axisValue = (instance: ECharts, axis: 'x' | 'y', pixel: number) =>
  Number(instance.convertFromPixel(axis === 'x' ? { xAxisIndex: 0 } : { yAxisIndex: 0 }, pixel))
const valuePixel = (instance: ECharts, value: number) => Number(instance.convertToPixel({ yAxisIndex: 0 }, value))
const zoomValueRange = (config: ChartConfig) => {
  const range = config.lineInset?.valueRange
  return range && (config.yAxisScaleType !== 'log' || range.min > 0) ? range : undefined
}

export function insetObservationDates(scene: ResolvedScene, config: ChartConfig) {
  const plot = insetPlot(scene, config)
  const dates = new Set<number>()
  if (plot) for (const series of plot.series) if (series.visible) {
    for (const point of series.points) {
      const date = Number(point.category)
      if (!point.absent && point.value != null && date >= plot.dateAxis.min && date <= plot.dateAxis.max) dates.add(date)
    }
  }
  return [...dates].sort((a, b) => a - b)
}

function observationIndex(dates: readonly number[], value: number) {
  let low = 0, high = dates.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (dates[middle] < value) low = middle + 1
    else high = middle
  }
  return low
}

function nearestObservation(dates: readonly number[], value: number) {
  const index = observationIndex(dates, value)
  if (index === dates.length) return index - 1
  return index > 0 && value - dates[index - 1] <= dates[index] - value ? index - 1 : index
}

function movedObservation(dates: readonly number[], date: number, steps: number) {
  const index = observationIndex(dates, date)
  return index + steps - (steps > 0 && dates[index] !== date ? 1 : 0)
}

export function insetRangeFromRect(scene: ResolvedScene, instance: ECharts, config: ChartConfig, rect: Rect,
  base: Rect, observations: readonly number[], keyboardStep = 0): LineInset | undefined {
  const plot = insetPlot(scene, config), inset = config.lineInset
  if (!plot || !inset || instance.isDisposed()) return
  const startMoved = Math.abs(rect.x - base.x) > 1e-6
  const endMoved = Math.abs(rect.x + rect.width - base.x - base.width) > 1e-6
  const dateAt = (x: number) => Math.round(clamp(axisValue(instance, 'x', x), plot.dateAxis.min, plot.dateAxis.max))
  let from = startMoved ? dateAt(rect.x) : inset.from
  let to = endMoved ? dateAt(rect.x + rect.width) : inset.to
  if (observations.length > 1 && (startMoved || endMoved)) {
    const indexAt = (value: number, saved: number) => keyboardStep ? movedObservation(observations, saved, keyboardStep) : nearestObservation(observations, value)
    if (startMoved && endMoved) {
      // Moving the whole frame keeps the same number of observation intervals.
      const span = Math.max(1, nearestObservation(observations, inset.to) - nearestObservation(observations, inset.from))
      const index = clamp(indexAt(from, inset.from), 0, observations.length - 1 - span)
      from = observations[index]
      to = observations[index + span]
    } else if (startMoved) {
      const last = observationIndex(observations, to) - 1
      from = last >= 0 ? observations[clamp(indexAt(from, inset.from), 0, last)] : inset.from
    } else {
      const index = observationIndex(observations, from)
      const first = observations[index] === from ? index + 1 : index
      to = first < observations.length ? observations[clamp(indexAt(to, inset.to), first, observations.length - 1)] : inset.to
    }
  }
  const verticalMoved = Math.abs(rect.y - base.y) > 1e-6 || Math.abs(rect.height - base.height) > 1e-6
  const [min, max] = !verticalMoved && inset.valueRange ? [inset.valueRange.min, inset.valueRange.max]
    : [rect.y, rect.y + rect.height].map((y) => Number(axisValue(instance, 'y', y).toPrecision(14))).sort((a, b) => a - b)
  if (![from, to, min, max].every(Number.isFinite) || from >= to || min >= max) return
  return { ...inset, from, to, valueRange: { min, max } }
}

export function createLineInset(scene: ResolvedScene, instance: ECharts, config: ChartConfig, start: Point, end: Point): LineInset | undefined {
  const plot = insetPlot(scene, config)
  if (!plot) return
  const bounds = scene.geometry.plot
  const dates = [start, end].map(({ x }) => axisValue(instance, 'x', x)).sort((a, b) => a - b)
  if (!dates.every(Number.isFinite)) return
  const values = [start, end].map(({ y }) => axisValue(instance, 'y', y)).sort((a, b) => a - b)
  const valueRange = Math.abs(start.y - end.y) >= 6 && values.every(Number.isFinite) && values[0] < values[1] ? { min: values[0], max: values[1] } : undefined
  let from = Infinity, to = -Infinity
  let min = Infinity, max = -Infinity
  let hasValueInRange = false
  for (const series of plot.series) if (series.visible) {
    for (const point of series.points) {
      const date = Number(point.category)
      if (point.value == null || config.yAxisScaleType === 'log' && point.value <= 0 || date < dates[0] - 1 || date > dates[1] + 1) continue
      from = Math.min(from, date)
      to = Math.max(to, date)
      min = Math.min(min, point.value)
      max = Math.max(max, point.value)
      if (!valueRange || (point.value >= valueRange.min && point.value <= valueRange.max)) hasValueInRange = true
    }
  }
  if (!(from < to) || !hasValueInRange) return
  if (config.lineInset?.xField === config.xField) return { ...config.lineInset, from, to, valueRange }
  const width = Math.max(insetMinimum.width, Math.min(340, bounds.width * .45))
  const height = Math.max(insetMinimum.height, Math.min(210, bounds.height * .52))
  const canvas = scene.geometry.canvas
  const band = [valueRange?.min ?? min, valueRange?.max ?? max].map((value) => valuePixel(instance, value)).sort((a, b) => a - b)
  const gap = 22
  const below = band[1] + gap, above = band[0] - height - gap
  const x = clamp((start.x + end.x - width) / 2, bounds.x, Math.max(bounds.x, bounds.x + bounds.width - width))
  const fitsBelow = below + height <= bounds.y + bounds.height
  const fitsAbove = above >= bounds.y
  const y = fitsBelow ? below : fitsAbove ? above : bounds.y + 8
  const sideX = (start.x + end.x) / 2 < bounds.x + bounds.width / 2 ? bounds.x + bounds.width - width : bounds.x
  const frame = fitInsetFrame({ x: fitsBelow || fitsAbove ? x : sideX, y, width, height }, canvas.width, canvas.height)
  return { xField: config.xField, from, to, valueRange, valueScale: 'local', placement: 'right', connector: true, frame: relativeInsetFrame(frame, canvas.width, canvas.height) }
}

export function lineInsetSource(scene: ResolvedScene | null, instance: ECharts | null, config: ChartConfig) {
  const plot = insetPlot(scene, config), inset = config.lineInset
  if (!plot || !scene || !instance || instance.isDisposed() || inset?.xField !== config.xField) return
  const from = Math.max(inset.from, plot.dateAxis.min), to = Math.min(inset.to, plot.dateAxis.max)
  if (from >= to) return
  const valueRange = zoomValueRange(config)
  let min = valueRange?.min ?? Infinity, max = valueRange?.max ?? -Infinity
  if (!valueRange) {
    for (const series of plot.series) if (series.visible) {
      for (const { category, value } of series.points) {
        if (value == null || Number(category) < from || Number(category) > to) continue
        if (config.yAxisScaleType === 'log' && value <= 0) continue
        min = Math.min(value, min)
        max = Math.max(value, max)
      }
    }
    if (min > max) ({ min, max } = plot.valueDomain)
  }
  const x = Number(instance.convertToPixel({ xAxisIndex: 0 }, from)), right = Number(instance.convertToPixel({ xAxisIndex: 0 }, to))
  const { y, height } = scene.geometry.plot
  const lower = valuePixel(instance, min), upper = valuePixel(instance, max)
  if (![x, right, lower, upper].every(Number.isFinite)) return
  const padding = valueRange ? 0 : 12
  const top = clamp(Math.min(lower, upper) - padding, y, y + height)
  const bottom = clamp(Math.max(lower, upper) + padding, y, y + height)
  return { from, to, min, max, rect: { x: Math.min(x, right), y: top, width: Math.abs(right - x), height: Math.max(0, bottom - top) } }
}

type InsetSource = NonNullable<ReturnType<typeof lineInsetSource>>
type Datum = [number, number | null] | { value: [number, number | null]; symbolSize?: number; symbol?: string; itemStyle?: object } | null
type GlobalLineGradient = Exclude<ReturnType<typeof lineColorGradient>, string | undefined>
type SourceSeries = {
  id?: string; type?: string; segmentKey?: string; z?: number; lineStyle?: { color?: string | GlobalLineGradient }; itemStyle?: object
  connectNulls?: boolean; smooth?: boolean | number; step?: false | 'start' | 'middle' | 'end'; data?: Datum[]
}
const coordinates = (datum: Datum) => Array.isArray(datum) ? datum : datum?.value

function zoomAxisLimits(source: InsetSource, config: ChartConfig, shared: { min: number; max: number }) {
  const inset = config.lineInset!
  if (inset.valueScale == null || inset.valueScale === 'shared') return { ...shared, automaticMin: false, automaticMax: false }
  const selected = zoomValueRange(config)
  if (inset.valueScale !== 'manual') return { min: source.min, max: source.max, automaticMin: !selected, automaticMax: !selected }
  const logarithmic = config.yAxisScaleType === 'log'
  let { min, max, step } = inset.yAxis ?? {}
  if (logarithmic && min != null && min <= 0) min = undefined
  if (logarithmic && max != null && max <= 0) max = undefined
  if (min != null && max != null && min >= max) { min = undefined; max = undefined }
  const padding = source.max - source.min || Math.abs(source.max) * .12 || 1
  return {
    min: min ?? (max != null && source.min >= max ? logarithmic ? max / 10 : max - padding : source.min),
    max: max ?? (min != null && source.max <= min ? logarithmic ? min * 10 : min + padding : source.max),
    automaticMin: min == null && !selected, automaticMax: max == null && !selected,
    step, origin: min,
  }
}

function decimalPlaces(value: number) {
  const [coefficient, exponent] = Number(value.toPrecision(12)).toExponential().split('e')
  return clamp((coefficient.split('.')[1]?.length ?? 0) - Number(exponent), 0, 15)
}

function zoomNumericAxis(config: ChartConfig, limits: ReturnType<typeof zoomAxisLimits>, height: number) {
  if (config.yAxisScaleType === 'log') return
  const multiplier = numberDisplayMultiplier(config)
  const min = limits.min * multiplier, max = limits.max * multiplier
  const span = max - min || Math.abs(max) * .12 || 1
  const roughStep = span / clamp(Math.floor(height / 42), 2, 7)
  if (!Number.isFinite(roughStep) || roughStep <= 0) return
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const requestedStep = limits.step ? limits.step * multiplier : undefined
  const step = requestedStep
    ? requestedStep * Math.max(1, Math.ceil(span / requestedStep / 240))
    : ([1, 2, 2.5, 5, 10].find((value) => value * magnitude >= roughStep) ?? 10) * magnitude
  if (!Number.isFinite(step) || step <= 0) return
  const origin = requestedStep && limits.origin != null ? limits.origin * multiplier : 0
  const clean = (value: number) => Number(value.toPrecision(15))
  const left = (min - origin) / step, right = (max - origin) / step
  const tickMin = clean(origin + (limits.automaticMin ? Math.floor(left + 1e-9) : Math.ceil(left - 1e-9)) * step)
  const tickMax = clean(origin + (limits.automaticMax ? Math.ceil(right - 1e-9) : Math.floor(right + 1e-9)) * step)
  const first = limits.automaticMin && tickMin === tickMax ? clean(tickMin - step) : tickMin
  const last = limits.automaticMax && tickMin === tickMax ? clean(tickMax + step) : tickMax
  const decimals = Math.max(decimalPlaces(step), decimalPlaces(origin), config.numberDecimals ?? 0)
  return {
    min: limits.automaticMin ? first / multiplier : limits.min,
    max: limits.automaticMax ? last / multiplier : limits.max,
    ticks: numericTicks(first, last, step, 244).map((value) => value / multiplier),
    decimals,
  }
}

export function lineInsetBackground(config: ChartConfig) {
  const paper = config.canvasBackground ?? '#ffffff'
  return config.lineInset?.backgroundColor ?? visibleFillColor(contrastText(paper, 4.5), insetShadeOpacity, paper)
}

function insetPaint(background: string) {
  const rgba = color.parse(background)
  return rgba && rgba[3] < 1 ? color.stringify(rgba, 'rgba') : background
}

export function paintInsetSource(instance: ECharts, rect: Rect, background: string) {
  const renderer = instance.getZr()
  const fill = new graphic.Rect({ shape: rect, style: { fill: insetPaint(background) }, zlevel: -1, silent: true })
  renderer.add(fill)
  renderer.flush()
  return () => { if (!instance.isDisposed()) renderer.remove(fill) }
}

export function renderInsetSvg(scene: ResolvedScene, sourceOption: Record<string, unknown>, config: ChartConfig, source: InsetSource, width: number, height: number) {
  const plot = insetPlot(scene, config)!, inset = config.lineInset!
  const visible = new Set<string>(plot.series.filter((series) => series.visible).map(({ id }) => id))
  const series = ((sourceOption.series ?? []) as SourceSeries[]).flatMap((item) => {
    if (item.type !== 'line' || !item.id || !visible.has(item.id) && !item.segmentKey) return []
    const points = item.data ?? []
    // Keep a point on each side so a line can cross a date boundary between observations.
    const first = points.findIndex((datum) => (coordinates(datum)?.[0] ?? -Infinity) >= source.from)
    if (first < 0) return []
    const after = points.findIndex((datum, index) => index >= first && (coordinates(datum)?.[0] ?? -Infinity) > source.to)
    const data = points.slice(Math.max(0, first - 1), after < 0 ? undefined : after + 1).map((datum) =>
      !datum || Array.isArray(datum) ? datum : { value: datum.value, symbol: datum.symbol, symbolSize: Math.min(6, datum.symbolSize ?? 0), itemStyle: datum.itemStyle })
    if (!data.length) return []
    return [{ type: 'line', data, z: item.z, connectNulls: item.connectNulls, smooth: item.smooth, step: item.step, lineStyle: item.lineStyle, itemStyle: item.itemStyle, clip: true, symbol: 'none', silent: true }]
  })
  const xLabel = config.xAxisLabelText ?? config.axisLabelText
  const yLabel = config.yAxisLabelText ?? config.axisLabelText
  const fontFamily = xLabel.fontFamily
  const labelSize = (size: number) => Math.min(size, Math.max(11, Math.round(width / 29)))
  const profile = plot.dateAxis.frequency ? { frequency: plot.dateAxis.frequency, label: '', confidence: 100, source: 'intervals' as const } : undefined
  const start = new Date(source.from), end = new Date(source.to)
  const calendar = planDateAxisTicks([start, end], {
    name: '', columns: [], rows: [], timeProfiles: profile ? { [config.xField]: profile } : undefined,
  }, { ...config, xAxisMin: start.toISOString(), xAxisMax: end.toISOString(), xAxisStep: null, dateAxisStepUnit: 'auto',
    dateAxisAnchor: undefined, dateLabelFormat: inset.dateLabelFormat ?? 'auto', xAxisLabelText: { ...xLabel, size: labelSize(xLabel.size) } }, width - 64)
  const xLabels = new Map(calendar?.ticks.map(({ value, label }) => [value, label]))
  if (!xLabels.size) xLabels.set(source.from, formatTimeValue(start, profile, inset.dateLabelFormat))
  const xTicks = [...xLabels.keys()]
  const limits = zoomAxisLimits(source, config, plot.valueDomain)
  const numeric = zoomNumericAxis(config, limits, height)
  const labelConfig = numeric ? { ...config, numberDecimals: numeric.decimals } : config
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const gridStyle = { color: config.gridColor, width: config.gridWidth, type: config.gridType }
  const zeroLine = config.showZeroLine && config.yAxisScaleType !== 'log' && (numeric?.min ?? limits.min) <= 0 && (numeric?.max ?? limits.max) >= 0
  const labelStyle = (style: typeof xLabel) => ({ color: style.color, fontFamily: style.fontFamily, fontWeight: style.weight,
    fontStyle: style.italic ? 'italic' : 'normal', fontSize: labelSize(style.size), lineHeight: Math.round(labelSize(style.size) * style.lineHeight / 100) })
  const mini = init(null, undefined, { renderer: 'svg', ssr: true, width, height })
  try {
    mini.setOption({
      animation: false, backgroundColor: insetPaint(lineInsetBackground(config)), textStyle: { fontFamily },
      grid: { left: 12, right: 12, top: 12, bottom: 12, containLabel: true },
      xAxis: {
        type: 'time', min: source.from, max: source.to, position: config.xAxisPosition,
        axisLabel: { ...labelStyle(xLabel), show: plot.categoryAxis.labels.visible, hideOverlap: true,
          rotate: typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0,
          customValues: xTicks, formatter: (value: number) => xLabels.get(value) ?? '' },
        axisLine: { show: plot.categoryAxis.line.visible, onZero: false, lineStyle },
        axisTick: { show: plot.categoryAxis.ticks.visible, length: plot.categoryAxis.ticks.length, customValues: xTicks, lineStyle },
        splitLine: { show: config.showVerticalGrid, lineStyle: gridStyle },
      },
      yAxis: {
        type: config.yAxisScaleType === 'log' ? 'log' : 'value', inverse: plot.valueAxisInverse, scale: true, position: config.yAxisPosition,
        ...(numeric ? { min: numeric.min, max: numeric.max }
          : { min: limits.automaticMin ? undefined : limits.min, max: limits.automaticMax ? undefined : limits.max }),
        splitNumber: Math.max(2, Math.floor(height / 52)),
        axisLine: { show: plot.valueAxis.line.visible, onZero: false, lineStyle },
        axisTick: { show: plot.valueAxis.ticks.visible, length: plot.valueAxis.ticks.length, customValues: numeric?.ticks, lineStyle },
        axisLabel: { ...labelStyle(yLabel), show: plot.valueAxis.labels.visible, customValues: numeric?.ticks, hideOverlap: true, formatter: (value: number, index: number) =>
          formatYAxisNumber(value, labelConfig, numeric ? index === 0 ? 'first' : index === numeric.ticks.length - 1 ? 'last' : 'middle' : undefined) },
        splitLine: { show: config.showHorizontalGrid, lineStyle: gridStyle },
      },
      series: zeroLine ? series.map((item, index) => index === 0 ? {
        ...item, markLine: { silent: true, symbol: 'none', data: [{ yAxis: 0 }], label: { show: false },
          lineStyle: { color: config.zeroLineColor, width: config.zeroLineWidth, type: config.zeroLineType, opacity: 1 } },
      } : item) : series,
    })
    if (plot.colorGradient) {
      const left = plot.categoryAxis.pointInsetStart ?? plot.categoryAxis.pointInset ?? 0, right = plot.categoryAxis.pointInsetEnd ?? plot.categoryAxis.pointInset ?? 0
      const span = (plot.dateAxis.max - plot.dateAxis.min) / (1 - left - right)
      const xMin = Number(mini.convertToPixel({ xAxisIndex: 0 }, plot.dateAxis.min - span * left))
      const xMax = Number(mini.convertToPixel({ xAxisIndex: 0 }, plot.dateAxis.max + span * right))
      const yMin = Number(mini.convertToPixel({ yAxisIndex: 0 }, plot.valueDomain.min))
      const yMax = Number(mini.convertToPixel({ yAxisIndex: 0 }, plot.valueDomain.max))
      mini.setOption({ series: series.map((item) => {
        const gradient = item.lineStyle?.color
        if (!gradient || typeof gradient === 'string') return {}
        const color = gradient.x === gradient.x2
          ? { ...gradient, x: 0, x2: 0, y: yMin, y2: yMax }
          : { ...gradient, x: xMin, x2: xMax, y: 0, y2: 0 }
        return { lineStyle: { ...item.lineStyle, color } }
      }) })
    }
    return new DOMParser().parseFromString(mini.renderToSVGString(), 'image/svg+xml').documentElement
  } finally { mini.dispose() }
}

const svgNs = 'http://www.w3.org/2000/svg'

export function insetOutline(source: Rect, frame: Rect, ink: string, connector?: boolean) {
  const group = document.createElementNS(svgNs, 'g')
  const rect = document.createElementNS(svgNs, 'rect')
  rect.dataset.lineInsetRange = ''
  for (const [key, value] of Object.entries(source)) rect.setAttribute(key, String(value))
  rect.setAttribute('fill', 'none')
  rect.setAttribute('stroke', ink)
  rect.setAttribute('stroke-opacity', '.58')
  rect.setAttribute('stroke-dasharray', '4 4')
  group.append(rect)
  if (connector) {
    const sx = source.x + source.width / 2, sy = source.y + source.height / 2
    const fx = frame.x + frame.width / 2, fy = frame.y + frame.height / 2
    const horizontal = frame.x >= source.x + source.width || source.x >= frame.x + frame.width
    const vertical = frame.y >= source.y + source.height || source.y >= frame.y + frame.height
    if (horizontal || vertical) {
      const direction = horizontal ? Math.sign(fx - sx) : Math.sign(fy - sy)
      const x1 = horizontal ? sx + direction * source.width / 2 : sx
      const y1 = horizontal ? sy : sy + direction * source.height / 2
      const x2 = horizontal ? fx - direction * frame.width / 2 : fx
      const y2 = horizontal ? fy : fy - direction * frame.height / 2
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
      const line = document.createElementNS(svgNs, 'path')
      line.dataset.lineInsetConnector = ''
      line.setAttribute('d', `M${x1} ${y1} C${horizontal ? mx : x1} ${horizontal ? y1 : my} ${horizontal ? mx : x2} ${horizontal ? y2 : my} ${x2} ${y2}`)
      line.setAttribute('fill', 'none')
      line.setAttribute('stroke', ink)
      line.setAttribute('stroke-opacity', '.65')
      line.setAttribute('stroke-linejoin', 'round')
      line.setAttribute('stroke-linecap', 'round')
      group.append(line)
    }
  }
  return group
}

export function appendLineInset(svg: SVGElement, scene: ResolvedScene | null, instance: ECharts, option: Record<string, unknown>, config: ChartConfig, ink: string) {
  const source = lineInsetSource(scene, instance, config)
  if (!source || !scene) return
  paintInsetSource(instance, source.rect, lineInsetBackground(config))
  const frame = insetFrame(config.lineInset!, instance.getWidth(), instance.getHeight(), scene)
  const group = insetOutline(source.rect, frame, ink, config.lineInset?.connector)
  group.dataset.lineInset = ''
  const mini = renderInsetSvg(scene, option, config, source, frame.width, frame.height)
  mini.setAttribute('x', String(frame.x))
  mini.setAttribute('y', String(frame.y))
  group.append(mini, insetBorder(frame, ink))
  svg.append(group)
}

export function insetBorder(frame: Rect, ink: string) {
  const rect = document.createElementNS(svgNs, 'rect')
  for (const [key, value] of Object.entries(frame)) rect.setAttribute(key, String(value))
  rect.setAttribute('fill', 'none')
  rect.setAttribute('stroke', ink)
  rect.setAttribute('stroke-opacity', '.55')
  rect.setAttribute('stroke-dasharray', '4 4')
  return rect
}
