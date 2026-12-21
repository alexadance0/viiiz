import type { ChartConfig, DataTable, DataValue } from './types'
import { chartDataValueKey, prepareChartData } from './chartData'
import { formatYAxisNumber } from './numberFormat'
import { DEFAULT_CHART_PALETTE } from '../entities/chart/model/defaults'
import { interpolateColor, mixHexColors } from './color'
import type { GuideSpec } from '../features/chart-layout/guides/types'
import { colorScaleInverse, colorScaleTransform, numericColorSettings, type NumericColorDomain } from './numericColorScale'

export const categoryColorValue = (value: DataValue | undefined): string | null => value == null || typeof value === 'number' && !Number.isFinite(value) || String(value).trim() === '' ? null : value instanceof Date ? value.toISOString() : String(value).trim()
type ColorEncodingConfig = NonNullable<ChartConfig['colorEncoding']>

export function colorCategories(table: DataTable, config: ChartConfig): NonNullable<ColorEncodingConfig['categories']> {
  const values = [...new Set(table.rows.map((row) => categoryColorValue(row[config.colorEncoding?.field ?? ''])).filter((value): value is string => value != null))].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }))
  const stored = config.colorEncoding?.categories ?? [], palette = config.palette?.length ? config.palette : DEFAULT_CHART_PALETTE
  const present = new Set(values), known = new Set(stored.map((entry) => entry.value))
  return [...stored.filter((entry) => present.has(entry.value)), ...values.flatMap((value, index) => known.has(value) ? [] : [{ value, color: palette[index % palette.length], customColor: false }])]
}

export function colorCategoriesWithPalette(config: ChartConfig, colors: readonly string[]) {
  const previous = config.palette?.length ? config.palette : DEFAULT_CHART_PALETTE
  return config.colorEncoding?.categories?.map((entry, index) => {
    // Older projects stored the resolved color without recording its source.
    const customColor = entry.customColor ?? (entry.color.toLowerCase() !== previous[index % previous.length].toLowerCase())
    return { ...entry, customColor, color: customColor ? entry.color : colors[index % colors.length] }
  })
}

export function updateColorThresholds(encoding: ColorEncodingConfig, previous: number[], thresholds: number[]) {
  const matchingIndices = Array.from({ length: thresholds.length + 1 }, (_, index) => {
    const previousIndex = index === 0 ? 0 : previous.indexOf(thresholds[index - 1]) + 1
    return (index === 0 || previousIndex > 0) && previous[previousIndex] === thresholds[index] ? previousIndex : -1
  })
  return {
    thresholds,
    binLabels: encoding.binLabels && matchingIndices.map((index) => encoding.binLabels?.[index] ?? ''),
  }
}
export function aggregateColorValue(rows: DataTable['rows'], field: string, operation: ChartConfig['aggregation']): number | null {
  const values = rows.flatMap((row) => typeof row[field] === 'number' && Number.isFinite(row[field]) ? [row[field] as number] : [])
  if (!values.length) return null
  if (operation === 'count') return values.length
  if (operation === 'sum') return values.reduce((sum, value) => sum + value, 0)
  if (operation === 'average') return values.reduce((sum, value) => sum + value, 0) / values.length
  if (operation === 'min') return values.reduce((a, b) => Math.min(a, b))
  if (operation === 'max') return values.reduce((a, b) => Math.max(a, b))
  return values[0]
}
export const MAX_COLOR_INTERVALS = 13

export function defaultColorThresholds(table: DataTable, field: string, count?: number) {
  const values = table.rows.flatMap((row) => typeof row[field] === 'number' && Number.isFinite(row[field]) ? [row[field] as number] : [])
  return thresholdsForValues(values, count)
}

export function defaultLineColorThresholds(table: DataTable, config: ChartConfig, field?: string, count?: number) {
  if (field) return defaultColorThresholds(table, field, count)
  return thresholdsForValues(prepareChartData(table, config).series.flatMap(({ data }) =>
    data.filter((value): value is number => value != null && Number.isFinite(value))), count)
}

export function defaultNumericColorThresholds(domain: NumericColorDomain, count = 4) {
  const bounds = thresholdsForValues([domain.transform(domain.min), domain.transform(domain.max)], count)
  const values = bounds.map(domain.inverse)
  const rounded = values.map((value, index) => {
    const left = values[index - 1] ?? domain.min, right = values[index + 1] ?? domain.max
    return domain.mode === 'linear' ? Number(value.toPrecision(12))
      : roundedColorBoundary(value, Math.min(value - left, right - value))
  })
  return rounded.every((value, index) => value > (rounded[index - 1] ?? domain.min) && value < domain.max) ? rounded : values
}

function thresholdsForValues(values: number[], count?: number) {
  const min = values.reduce((a, b) => Math.min(a, b), values.length ? Infinity : 0)
  const max = values.reduce((a, b) => Math.max(a, b), values.length ? -Infinity : 0)
  if (count === undefined && min === max) return [min]
  const intervals = count ?? 4
  const split = (low: number, high: number) => Array.from({ length: intervals - 1 }, (_, index) => {
    const fraction = (index + 1) / intervals
    return (1 - fraction) * low + fraction * high
  })
  const insideRange = (bounds: number[], low: number, high: number) => bounds.every((value, index) => value > (index === 0 ? low : bounds[index - 1]) && value < high)
  const roundedSplit = (low: number, high: number) => {
    const bounds = split(low, high)
    const rounded = bounds.map((value) => roundedColorBoundary(value, high / intervals - low / intervals))
    return insideRange(rounded, low, high) ? rounded : bounds
  }
  const bounds = roundedSplit(min, max)
  if (insideRange(bounds, min, max)) return bounds
  const padding = Math.max(1, Math.abs(min) / 10)
  const low = Math.max(-Number.MAX_VALUE, min - padding), high = Math.min(Number.MAX_VALUE, max + padding)
  return roundedSplit(low, high)
}

function roundedColorBoundary(value: number, spacing: number) {
  const target = spacing / 2
  const magnitude = 10 ** Math.floor(Math.log10(target))
  if (!Number.isFinite(target) || !magnitude || !Number.isFinite(value / magnitude)) return value
  const factor = [5, 2.5, 2, 1].find((factor) => factor * magnitude <= target) ?? 1
  const step = factor * magnitude
  return Number((Math.round(value / step) * step).toPrecision(15))
}

export function autoColorBoundary(thresholds: number[], defaults: number[], index: number) {
  const ideal = defaults[index]
  const lower = thresholds[index - 1] ?? -Infinity, upper = thresholds[index + 1] ?? Infinity
  const fits = (value: number) => Number.isFinite(value) && value > lower && value < upper
  if (fits(ideal)) return ideal
  const defaultSpacing = defaults[index + 1] == null ? ideal - defaults[index - 1] : defaults[index + 1] - ideal
  const spacing = defaultSpacing > 0 ? defaultSpacing : Math.max(1, Math.abs(ideal) / 10)
  const target = Number.isFinite(lower) && Number.isFinite(upper) ? lower / 2 + upper / 2
    : ideal <= lower ? lower + spacing : upper - spacing
  const rounded = roundedColorBoundary(target, Math.min(spacing, upper / 2 - lower / 2))
  return [rounded, target].find(fits) ?? thresholds[index]
}
export interface EncodedColor { color: string; label: string; pattern?: 'diagonal'; missing: boolean; conflict: boolean }
export function intervalPalette(colors: readonly string[], count: number) {
  const palette = colors.length ? colors : DEFAULT_CHART_PALETTE
  return Array.from({ length: count }, (_, i) => {
    const position = i * (palette.length - 1) / Math.max(1, count - 1), lower = Math.floor(position)
    return mixHexColors(palette[lower], palette[Math.min(palette.length - 1, lower + 1)], position - lower)
  })
}
export interface ColorAnchor { value: number; color: string }
export interface ColorGradientScale { anchors: ColorAnchor[]; hard: boolean; missingColor: string; mode?: NumericColorDomain['mode'] }
const colorMetricNumber = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 12 })
export const formatColorMetric = (value: number) => colorMetricNumber.format(value)

export function gradientColor(anchors: ColorAnchor[], value: number, side: 'before' | 'after' = 'before', mode?: ColorGradientScale['mode']) {
  const next = anchors.findIndex((anchor) => value < anchor.value || (side === 'before' && value === anchor.value))
  if (next < 0) return anchors.at(-1)!.color
  if (next === 0) return anchors[0].color
  const from = anchors[next - 1], to = anchors[next]
  if (!mode || mode === 'linear') return interpolateColor(from.color, to.color, (value - from.value) / (to.value - from.value))
  const transform = colorScaleTransform(mode)
  return interpolateColor(from.color, to.color, (transform(value) - transform(from.value)) / (transform(to.value) - transform(from.value)))
}

export function segmentColorStops(from: number | null, to: number | null, { anchors, hard, missingColor, mode }: ColorGradientScale, position = (value: number) => value) {
  const descending = from != null && to != null && from > to
  const start = from == null ? missingColor : gradientColor(anchors, from, descending ? 'before' : 'after', mode)
  const end = to == null ? missingColor : gradientColor(anchors, to, from != null && from < to ? 'before' : 'after', mode)
  const crossings: ColorAnchor[] = []
  if (from != null && to != null && from !== to) {
    // SVG gradients interpolate in screen space. Sample curved color transitions between their exact anchors.
    const low = Math.min(from, to), high = Math.max(from, to)
    const origin = position(from), span = position(to) - origin
    for (const [index, anchor] of anchors.entries()) {
      const next = anchors[index + 1]
      const offset = (position(anchor.value) - origin) / span
      if (offset > 0 && offset < 1) crossings.push({ value: offset, color: anchor.color })
      if (!hard && mode && mode !== 'linear' && next && anchor.value < high && next.value > low) {
        const left = Math.max(low, anchor.value), right = Math.min(high, next.value)
        const transform = colorScaleTransform(mode)
        const inverse = colorScaleInverse(mode)
        const start = transform(left), end = transform(right)
        const steps = Math.min(8, Math.ceil((end - start) * 4))
        for (let step = 1; step < steps; step++) {
          const fraction = step / steps
          const value = inverse(start * (1 - fraction) + end * fraction)
          const offset = (position(value) - origin) / span
          if (offset > 0 && offset < 1) crossings.push({ value: offset, color: gradientColor(anchors, value, 'before', mode) })
        }
      }
    }
    if (descending) crossings.reverse()
  } else if (hard && start !== end) {
    crossings.push({ value: .5, color: start }, { value: .5, color: end })
  }
  return [{ value: 0, color: start }, ...crossings, { value: 1, color: end }]
}

export const intervalTransitionField = { line: 'lineTransition', bar: 'barTransition', map: 'mapTransition', scatter: 'scatterTransition' } as const

export function createColorEncoding(table: DataTable, config: ChartConfig, target: keyof typeof intervalTransitionField = 'map', domain?: NumericColorDomain) {
  const encoding = config.colorEncoding, categories = encoding?.mode === 'categories' ? colorCategories(table, config) : [], byValue = new Map(categories.map((entry) => [entry.value, entry]))
  const line = target === 'line', scatter = target === 'scatter'
  const transition = encoding?.[intervalTransitionField[target]] ?? (line ? 'smooth' : 'hard')
  const hard = (line || scatter) && transition === 'hard'
  const smooth = transition === 'smooth'
  const formatBoundary = (value: number) => domain || scatter && encoding?.field ? formatColorMetric(value) : formatYAxisNumber(value, config)
  const thresholds = encoding?.thresholds?.length ? encoding.thresholds : encoding?.mode === 'bins'
    ? domain ? defaultNumericColorThresholds(domain, numericColorSettings(config)?.count)
      : line ? defaultLineColorThresholds(table, config, encoding.field) : defaultColorThresholds(table, encoding.field ?? config.yField)
    : [0]
  const palette = config.palette?.length ? config.palette : DEFAULT_CHART_PALETTE
  const missingColor = encoding?.missingColor ?? config.heatmapMissingColor ?? '#e8e7eb', missingLabel = encoding?.missingLabel?.trim() || 'Нет данных'
  const pattern = !line && !scatter && encoding?.missingPattern === 'diagonal' ? 'diagonal' as const : undefined
  const binPalette = intervalPalette(palette, thresholds.length + 1)
  const showMissingInLegend = target !== 'map' || encoding?.showMissingInLegend !== false
  let missing = false, conflict = false
  let dataMin = Infinity, dataMax = -Infinity
  const used = new Set<string>()
  const missingResult = (ambiguous = false, track = true): EncodedColor => {
    if (track) { if (ambiguous) conflict = true; else missing = true }
    return { color: missingColor, label: ambiguous ? 'Несколько категорий' : missingLabel, pattern, missing: !ambiguous, conflict: ambiguous }
  }
  const binLabel = (index: number) => encoding?.binLabels?.[index]?.trim() || (index === 0 ? `Менее ${formatBoundary(thresholds[0])}` : index === thresholds.length ? `${formatBoundary(thresholds[index - 1])} и более` : `От ${formatBoundary(thresholds[index - 1])} до ${formatBoundary(thresholds[index])}`)
  const bins = Array.from({ length: thresholds.length + 1 }, (_, index) => ({ id: `bin:${index}`, label: binLabel(index), color: encoding?.binColors?.[index] || binPalette[index] }))
  const first = thresholds[0], last = thresholds.at(-1)!
  const lowerStep = thresholds.length > 1 ? thresholds[1] - first : Math.max(1, Math.abs(first))
  const upperStep = thresholds.length > 1 ? last - thresholds[thresholds.length - 2] : Math.max(1, Math.abs(last))
  const start = first - lowerStep, end = last + upperStep
  const fixedBounds = [start, ...thresholds, end]
  const anchors = smooth ? bins.map((bin, index) => ({ value: fixedBounds[index] / 2 + fixedBounds[index + 1] / 2, color: bin.color }))
    : hard ? thresholds.flatMap((value, index) => [{ value, color: bins[index].color }, { value, color: bins[index + 1].color }])
    : undefined
  const activeBins = domain && bins.flatMap((bin, index) => {
    const from = domain.clamp(thresholds[index - 1] ?? domain.min), to = domain.clamp(thresholds[index] ?? domain.max)
    return to > from ? [{ ...bin, index, from, to }] : []
  })
  const scaleAnchors = domain && smooth && (() => {
    const min = domain.transform(domain.min), max = domain.transform(domain.max)
    const legacy = target === 'map' ? numericColorSettings(config)?.legacy : undefined
    if (legacy) return [{ value: min, color: bins[0].color }, ...(bins.length === 3 ? [{
      value: legacy === 'diverging' ? domain.transform(domain.midpoint ?? 0) : min / 2 + max / 2, color: bins[1].color,
    }] : []), { value: max, color: bins.at(-1)!.color }]
    return activeBins!.map(({ from, to, color }) => ({ value: domain.transform(from) / 2 + domain.transform(to) / 2, color }))
  })()
  const gradientAnchors = domain && activeBins
    ? hard ? activeBins.slice(1).flatMap(({ from, color }, index) => [{ value: from, color: activeBins[index].color }, { value: from, color }])
      : scaleAnchors && scaleAnchors.map(({ value, color }) => ({ value: domain.inverse(value), color }))
    : anchors
  const constant = activeBins && activeBins[0]
  const gradient: ColorGradientScale | undefined = (line || scatter) && gradientAnchors ? {
    anchors: gradientAnchors.length ? gradientAnchors : [{ value: domain!.min, color: constant?.color ?? bins[0].color }],
    hard, missingColor, mode: !hard ? domain?.mode : undefined,
  } : undefined
  return {
    categories, thresholds, bins, anchors, hard, missingColor, gradient,
    resolve(rows: DataTable['rows'], fallback: number | null, track = true): EncodedColor {
      if (encoding?.mode === 'single') return { color: config.color, label: '', missing: false, conflict: false }
      if (encoding?.mode === 'categories') {
        const values = new Set(rows.map((row) => categoryColorValue(row[encoding.field ?? ''])))
        if (values.size > 1) return missingResult(true)
        const value = [...values][0]
        if (value == null) return missingResult()
        used.add(value)
        const entry = byValue.get(value)
        return { color: entry?.color ?? palette[0], label: entry?.label?.trim() || value, missing: false, conflict: false }
      }
      const value = !line && !scatter && encoding?.field ? aggregateColorValue(rows, encoding.field, config.aggregation) : fallback
      if (value == null || !Number.isFinite(value)) return missingResult(false, track)
      if (track) { dataMin = Math.min(dataMin, value); dataMax = Math.max(dataMax, value) }
      const limit = domain?.clamp(value) ?? value
      const index = thresholds.findIndex((threshold) => limit < threshold), bin = index < 0 ? thresholds.length : index
      const activeBin = activeBins?.find(({ to }) => limit < to) ?? activeBins?.at(-1)
      const color = scaleAnchors && scaleAnchors.length ? gradientColor(scaleAnchors, domain!.transform(limit))
        : smooth && anchors ? gradientColor(anchors, value) : activeBin?.color ?? bins[bin].color
      return { color, label: activeBin?.label ?? bins[bin].label, missing: false, conflict: false }
    },
    legend(): GuideSpec {
      if (encoding?.mode === 'bins') {
        if (domain && activeBins) {
          const { min, max, transform, inverse } = domain
          const lower = transform(min), width = transform(max) - lower
          const offset = (value: number) => (transform(value) - lower) / width
          const intervalLabels = activeBins.some(({ index }) => encoding.binLabels?.[index]?.trim())
          const ticks = intervalLabels
            ? activeBins.map(({ from, to, label }) => { const value = inverse(transform(from) / 2 + transform(to) / 2); return { value, offset: offset(value), label } })
            : [min, ...thresholds.filter((value) => value > min && value < max), max].map((value) => ({ value, offset: offset(value), label: formatBoundary(value) }))
          return {
            id: 'color-scale', kind: 'color-scale', visible: config.showLegend, position: config.legendPosition ?? 'top', coordinateSpace: 'content',
            minimum: min, maximum: max, colors: activeBins.map(({ color }) => color), ticks, intervalLabels, style: config.legendText,
            ...(scaleAnchors ? { stops: scaleAnchors.map(({ value, color }) => ({ offset: (value - lower) / width, color })) }
              : { segments: activeBins.map(({ from, to, color }) => ({ from, to, color, fromOffset: offset(from), toOffset: offset(to) })) }),
            ...(missing && showMissingInLegend ? { missing: { label: missingLabel, color: missingColor, pattern } } : {}),
          }
        }
        const continuousDomain = line || smooth
        const minimum = continuousDomain ? Math.min(dataMin, start) : dataMin < first ? dataMin : start
        const maximum = continuousDomain ? Math.max(dataMax, end) : dataMax > last ? dataMax : end
        const bounds = [minimum, ...thresholds, maximum]
        const segments = bins.map((bin, index) => ({ from: bounds[index], to: bounds[index + 1], color: bin.color }))
        const intervalLabels = Boolean(encoding.binLabels?.slice(0, bins.length).some((label) => label?.trim()))
        const offset = (value: number) => (value - minimum) / (maximum - minimum)
        const ticks = intervalLabels ? bins.map((bin, index) => {
          const value = (smooth ? anchors?.[index].value : undefined) ?? (bounds[index] + bounds[index + 1]) / 2
          return { value, offset: offset(value), label: bin.label }
        }) : (continuousDomain ? [minimum, ...thresholds, maximum] : [minimum, ...thresholds]).map((value, index) => ({ value, offset: offset(value), label: !continuousDomain && index === 0 && dataMin >= first ? `< ${formatBoundary(first)}` : formatBoundary(value) }))
        const stops = smooth ? anchors?.map(({ value, color }) => ({ offset: offset(value), color })) : undefined
        return { id: 'color-scale', kind: 'color-scale', visible: config.showLegend, position: config.legendPosition ?? 'top', coordinateSpace: 'content', minimum, maximum, colors: bins.map((bin) => bin.color), segments: smooth ? undefined : segments, stops, ticks, intervalLabels, style: config.legendText, ...(missing && showMissingInLegend ? { missing: { label: missingLabel, color: missingColor, pattern: line ? undefined : pattern } } : {}) }
      }
      const items = encoding?.mode === 'categories' ? categories.filter((entry) => used.has(entry.value)).map((entry) => ({ id: `color:${entry.value}`, label: entry.label?.trim() || entry.value, color: entry.color })) : bins
      const extra = [ ...(missing && showMissingInLegend ? [{ id: 'color:missing', label: missingLabel, color: missingColor, pattern }] : []), ...(conflict ? [{ id: 'color:conflict', label: 'Несколько категорий', color: missingColor, pattern }] : []) ]
      return { id: 'legend', kind: 'categorical-legend', visible: config.showLegend && encoding?.mode !== 'single', position: config.legendPosition ?? 'top', coordinateSpace: 'content', items: [...items, ...extra].map((item) => ({ ...item, visible: true, target: { kind: 'group', seriesIds: [] } })) }
    },
  }
}
export const colorRowGroupKey = (value: DataValue, series = '') => JSON.stringify([chartDataValueKey(value), series])
export function colorRowGroups(table: DataTable, config: ChartConfig) {
  const groups = new Map<string, DataTable['rows']>()
  for (const row of table.rows) {
    const key = colorRowGroupKey(row[config.xField], config.seriesField ? String(row[config.seriesField] ?? 'Без категории') : '')
    const rows = groups.get(key) ?? []; rows.push(row); groups.set(key, rows)
  }
  return groups
}
export function validateColorEncoding(table: DataTable, config: ChartConfig) {
  const encoding = config.colorEncoding, errors: Array<{ field: string; message: string }> = []
  if (encoding?.mode === 'categories' && !table.columns.includes(encoding.field ?? '') || encoding?.mode === 'bins' && encoding.field && !table.columns.includes(encoding.field)) errors.push({ field: 'colorEncoding', message: 'Выберите существующую колонку для цвета.' })
  const thresholds = encoding?.thresholds
  if (encoding?.mode === 'bins' && thresholds && (thresholds.length >= MAX_COLOR_INTERVALS || thresholds.some((value, i) => !Number.isFinite(value) || i > 0 && value <= thresholds[i - 1]))) errors.push({ field: 'colorEncoding', message: 'Границы цветовых интервалов должны быть конечными числами по возрастанию.' })
  return errors
}
