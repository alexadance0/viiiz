import { panelReferenceConfig } from './repeatedPanelItems'
import { projectCanvasObjects } from './canvasObjectLayout'
import { dualAxisLayerConfig, dualAxisSettings } from '../../chart-types/dual-axis/config'
import type { ChartConfig, DataTable, SharedHeatmapAppearance } from '../../../core/types'
import { getChartPlugin } from '../../../core/chartRegistry'
import { chartDataValueKey, chartTableForConfig } from '../../../core/chartData'
import { niceNumericScale, orderedBounds, prepareVisibleChartData } from '../../../core/chartScale'
import { isNormalizedStackedChart, usesHorizontalAxes } from '../../../core/chartKinds'
import { resolveNativeWaffleScene, waffleGridMetrics } from '../../chart-renderer/echarts/renderWaffleScene'
import { heatmapColorScale, prepareHeatmapData } from '../../chart-types/heatmap/compiler'
import { resolveNativeScene } from '../../chart-renderer/echarts/renderScene'
import { samePlotConfig } from '../../../core/chartPlotConfig'

export type Multiples = NonNullable<ChartConfig['multiples']>
export const DEFAULT_MULTIPLES_SETTINGS = { alignPlots: true, equalCategorySpacing: true, sharedValueScale: true, sharedScaleLabels: 'left', sharedCategoryLabels: true } as const
export const MAX_MULTIPLES_COLUMNS = 7
export const MAX_MANUAL_MULTIPLES_SIDE = 10

export function multiplesTrackSizes(weights: number[] | undefined, count: number, available: number): number[] {
  const valid = weights?.length === count && weights.every((value) => Number.isFinite(value) && value > 0)
  const values = valid ? weights : Array.from({ length: count }, () => 1)
  const sum = values.reduce((total, value) => total + value, 0)
  return values.map((value) => Math.max(count, available) * value / sum)
}

export function resolveMultiplesColumnWidths(table: DataTable, grid: Multiples, available: number, height: number, measurePlot = createMultiplesPlotMeasurer(table)): number[] {
  const widths = multiplesTrackSizes(grid.columnWeights, grid.columns, available)
  if (!grid.alignPlots || grid.columnWeights || new Set(grid.panels.flatMap((panel, index) => panel ? [index % grid.columns] : [])).size < 2) return widths
  const configs = resolveMultiplesPanels(table, grid, widths, height, undefined, undefined, measurePlot)
  const rails = widths.map(() => 0)
  for (const [index, config] of configs.entries()) {
    if (!config) continue
    const plot = measurePlot(config, true, index, 2)
    const column = index % grid.columns
    if (plot) rails[column] = Math.max(rails[column], Math.round(widths[column]) - plot.width)
  }
  const availablePlotWidth = available - rails.reduce((sum, rail) => sum + rail, 0)
  if (availablePlotWidth < grid.columns * 96) return widths
  // Reserve each column’s guides and axes before distributing the plot width.
  return multiplesTrackSizes(undefined, grid.columns, availablePlotWidth).map((width, column) => width + rails[column])
}

/** Move one boundary while preserving its neighbours' combined space. */
export function resizeMultiplesTracks(sizes: number[], index: number, delta: number, minimum = 96): number[] {
  if (index < 0 || index >= sizes.length - 1 || !Number.isFinite(delta)) return sizes
  const next = [...sizes], pair = sizes[index] + sizes[index + 1]
  const min = Math.min(minimum, pair / 2)
  next[index] = Math.max(min, Math.min(pair - min, sizes[index] + delta))
  next[index + 1] = pair - next[index]
  return next
}

export function sharedCategoryRows(table: DataTable, grid: Multiples) {
  if (!grid.sharedCategoryLabels) return []
  return Array.from({ length: grid.rows }, (_, row) => {
    const indices = grid.panels.flatMap((panel, index) => panel && Math.floor(index / grid.columns) === row ? [index] : [])
    const reference = grid.panels[indices[0]]?.config
    if (!reference || !indices.every((index) => {
      const config = grid.panels[index]!.config
      return ['bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'horizontal-lollipop', 'dumbbell'].includes(config.kind) && usesHorizontalAxes(config) && config.xField === reference.xField && compilePanel(table, config) !== null
    })) return null
    const categories = prepareVisibleChartData(chartTableForConfig(table, reference), reference).categories
    if (!categories.length || categories.some((value) => value instanceof Date || typeof value === 'number')) return null
    return { row, indices, reference, order: categories.map(chartDataValueKey) }
  }).filter((row) => row !== null)
}

export const compilePanel = (table: DataTable, config: ChartConfig) => {
  const plugin = getChartPlugin(config.kind)
  if (!plugin.validate(table, config).ok) return null
  try { return plugin.compile(table, config) } catch { return null }
}

export function createMultiplesPlotMeasurer(table: DataTable) {
  const cache = new Map<string, { config: ChartConfig; plot: ReturnType<typeof measure> }>()
  function measure(config: ChartConfig, alignPlots: boolean) {
    const scene = compilePanel(table, config)
    if (!scene || (alignPlots && ['pie', 'waffle', 'map', 'sankey', 'treemap'].includes(scene.plot.kind))) return null
    return resolveNativeScene(scene).geometry.plot
  }
  return (config: ChartConfig, alignPlots: boolean, index: number, pass: number) => {
    const key = `${index}:${pass}:${alignPlots}`
    const previous = cache.get(key)
    if (previous && samePlotConfig(previous.config, config)) return previous.plot
    const plot = measure(config, alignPlots)
    cache.set(key, { config, plot })
    return plot
  }
}

const isHeatmap = (kind: ChartConfig['kind']) => kind === 'heatmap' || kind === 'calendar-heatmap'

export function sharedHeatmapReference(table: DataTable, grid: Multiples) {
  const heatmaps = grid.panels.flatMap((panel) => {
    const config = panel?.config
    return config && isHeatmap(config.kind) && getChartPlugin(config.kind).validate(table, config).ok ? [config] : []
  })
  const reference = heatmaps.find((config) => config.numberPrefix?.trim() || config.numberSuffix?.trim()) ?? heatmaps[0]
  if (!reference) return
  const conversion = (config: ChartConfig) => JSON.stringify([
    config.valueMode, config.aggregation === 'count', config.numberOperation ?? 'none',
    config.numberOperation && config.numberOperation !== 'none' ? Math.abs(config.numberFactor || 1) : 1,
  ])
  const referenceConversion = conversion(reference)
  if (!heatmaps.every((config) => conversion(config) === referenceConversion)) return

  const measures = (config: ChartConfig) => JSON.stringify(config.kind === 'calendar-heatmap'
    ? [config.yFields[0] ?? config.yField]
    : [...new Set(config.yFields.length ? config.yFields : [config.yField])].sort())
  const sharedAffix = (key: 'numberPrefix' | 'numberSuffix') => {
    const labeled = heatmaps.find((config) => config[key]?.trim())
    if (!labeled) return ''
    const text = labeled[key]!
    const sourceMeasures = measures(labeled)
    // A newly added panel can omit an affix already specified for the same measures.
    return heatmaps.every((config) => {
      const affix = config[key]?.trim()
      return affix === text.trim() || !affix && measures(config) === sourceMeasures
    }) ? text : undefined
  }
  const numberPrefix = sharedAffix('numberPrefix'), numberSuffix = sharedAffix('numberSuffix')
  if (numberPrefix === undefined || numberSuffix === undefined) return
  return { config: { ...reference, numberPrefix, numberSuffix }, heatmaps }
}

export function sharedHeatmapScale(table: DataTable, grid: Multiples) {
  const shared = grid.sharedLegend ? sharedHeatmapReference(table, grid) : undefined
  if (!shared) return
  const { config: reference, heatmaps } = shared
  const range = { min: Infinity, max: -Infinity, missing: false }
  for (const config of heatmaps) {
    const prepared = prepareHeatmapData(chartTableForConfig(table, config), config)
    for (const series of prepared.series) for (const value of series.data) {
      if (value == null) range.missing = true
      else if (Number.isFinite(value)) {
        range.min = Math.min(range.min, value)
        range.max = Math.max(range.max, value)
      }
    }
  }
  if (!Number.isFinite(range.min)) return
  const config = { ...reference, heatmapScaleMin: null, heatmapScaleMax: null, ...grid.sharedHeatmapAppearance, heatmapShowScale: true, heatmapScalePosition: grid.sharedLegendPosition ?? 'top' as const }
  const { guide, domain } = heatmapColorScale(config, range)
  const appearance: SharedHeatmapAppearance = {
    colorScaleLengthPercent: config.colorScaleLengthPercent, colorScaleThickness: config.colorScaleThickness,
    heatmapScaleMin: domain.min, heatmapScaleMax: domain.max,
    heatmapMidpoint: config.heatmapMidpoint, heatmapScaleMode: config.heatmapScaleMode,
    heatmapLowColor: config.heatmapLowColor, heatmapMidColor: config.heatmapMidColor, heatmapHighColor: config.heatmapHighColor,
    heatmapMissingColor: config.heatmapMissingColor, heatmapMissingLabel: config.heatmapMissingLabel,
  }
  return { guide, appearance, numberPrefix: reference.numberPrefix, numberSuffix: reference.numberSuffix }
}

export function sharedLegendItems(table: DataTable, grid: Multiples) {
  type Marker = Exclude<ChartConfig['legendMarker'], 'auto' | undefined>
  const items = new Map<string, { id: string; label: string; color: string; marker: Marker }>()
  if (!grid.sharedLegend) return []
  for (const panel of grid.panels) {
    const scene = panel && !isHeatmap(panel.config.kind) && compilePanel(table, panel.config)
    if (!scene) continue
    const kind = scene.plot.kind
    for (const guide of scene.guides) {
      if (guide.kind !== 'categorical-legend') continue
      for (const { label, color, visible, marker } of guide.items) {
        const id = JSON.stringify([label, color])
        if (visible && label.trim() && !items.has(id)) {
          const shape = marker?.kind === 'point' || kind === 'xy' || kind === 'distribution' ? 'circle'
            : marker?.kind === 'line' || kind === 'line' ? 'line' : 'square'
          items.set(id, { id, label, color, marker: shape })
        }
      }
    }
  }
  return [...items.values()]
}

function equalizeWaffleCells(table: DataTable, grid: Multiples, configs: Array<ChartConfig | null>) {
  const waffles = configs.flatMap((config, index) => {
    if (config?.kind !== 'waffle') return []
    const scene = compilePanel(table, config)
    if (scene?.plot.kind !== 'waffle') return []
    const resolved = resolveNativeWaffleScene({ ...scene, plot: scene.plot })
    const { y, height } = resolved.geometry.plot
    return [{ index, config, row: Math.floor(index / grid.columns), y, bottom: y + height,
      rows: scene.plot.rows, gap: scene.plot.gap, pitch: waffleGridMetrics(resolved).pitch }]
  })
  if (waffles.length < 2) return
  const tops = new Map<number, number>()
  for (const waffle of waffles) tops.set(waffle.row, Math.max(tops.get(waffle.row) ?? 0, waffle.y))
  for (const waffle of waffles) {
    if (tops.get(waffle.row)! >= waffle.bottom) tops.delete(waffle.row)
  }
  const pitch = Math.min(...waffles.map(({ row, y, bottom, rows, pitch }) => Math.min(pitch, (bottom - (tops.get(row) ?? y)) / rows)))
  const gap = Math.min(...waffles.map((waffle) => waffle.gap), pitch * .6)
  for (const { index, config, row, y } of waffles) {
    configs[index] = { ...config, waffleCellLayout: { pitch, gap, top: tops.get(row) ?? y } }
  }
}

const facetedCategoryKinds = new Set<ChartConfig['kind']>(['bar', 'horizontal-bar', 'stacked-bar', 'normalized-stacked-bar', 'line', 'area', 'stacked-area', 'normalized-stacked-area', 'butterfly'])
const valueScaleKey = (config: ChartConfig) => JSON.stringify([config.yAxisScaleType ?? 'linear', isNormalizedStackedChart(config.kind) || config.valueMode === 'percent' ? 'percent' : config.kind === 'indexed-line' ? 'index' : 'absolute', config.numberSuffix, config.numberPrefix, config.numberOperation, config.numberFactor])
const dateInput = (time: number) => { const date = new Date(time); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const bounds = (values: number[]) => values.reduce((range, value) => ({ min: Math.min(range.min, value), max: Math.max(range.max, value) }), { min: Infinity, max: -Infinity })

const horizontalCategoryCount = (table: DataTable, config: ChartConfig) => {
  if (!usesHorizontalAxes(config) || !['bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'horizontal-lollipop', 'dumbbell'].includes(config.kind)) return null
  const scene = compilePanel(table, config)
  return scene && 'categories' in scene.plot && scene.plot.categories.length ? scene.plot.categories.length : null
}

/** Allocate the plot space by category count; headings and axes reserve fixed space. */
export function resolveMultiplesRowHeights(table: DataTable, grid: Multiples, width: number | number[], availableHeight: number, categoryRows = sharedCategoryRows(table, grid)) {
  const equalHeight = Math.max(1, availableHeight / grid.rows)
  const heights = Array.from({ length: grid.rows }, () => equalHeight)
  if (!grid.equalCategorySpacing) return multiplesTrackSizes(grid.rowWeights, grid.rows, availableHeight)
  const counts = heights.map((_, row) => {
    const panels = grid.panels.filter((panel, index) => panel && Math.floor(index / grid.columns) === row)
    const categories = panels.map((panel) => horizontalCategoryCount(table, panel!.config))
    return categories.length && categories.every((count) => count !== null) ? Math.max(...categories as number[]) : null
  })
  const indices = grid.panels.flatMap((panel, index) => panel && counts[Math.floor(index / grid.columns)] !== null ? [index] : [])
  if (!indices.length) return multiplesTrackSizes(grid.rowWeights, grid.rows, availableHeight)
  const referenceHeight = Math.max(500, equalHeight)
  const configs = resolveMultiplesPanels(table, grid, width, referenceHeight, categoryRows)
  const overhead = Math.max(...indices.map((index) => {
    const config = configs[index]!
    return referenceHeight - resolveNativeScene(getChartPlugin(config.kind).compile(table, config)).geometry.plot.height
  }))
  const rows = counts.filter((count) => count !== null)
  const remaining = availableHeight - (grid.rows - rows.length) * equalHeight - rows.length * overhead
  if (remaining <= 0) return heights
  const categoryHeight = remaining / rows.reduce((sum, count) => sum + count, 0)
  return counts.map((count) => count === null ? equalHeight : overhead + count * categoryHeight)
}

export function compatibleTrackHeadings(grid: Multiples) {
  const headings = grid.trackHeadings
  if (headings?.rows.length !== grid.rows || headings.columns.length !== grid.columns) return undefined
  return grid.panels.every((panel, index) => !panel?.matrixCell || panel.matrixCell.index === index) ? headings : undefined
}

/** Resolve shared ranges from the existing compilers, including stacks and cumulative values. */
export function resolveMultiplesPanels(table: DataTable, grid: Multiples, width: number | number[], height: number | number[], categoryRows = sharedCategoryRows(table, grid), colorScale = sharedHeatmapScale(table, grid), measurePlot = createMultiplesPlotMeasurer(table)) {
  const panelWidth = (index: number) => Math.round(typeof width === 'number' ? width : width[index % grid.columns])
  const panelHeight = (index: number) => Math.round(typeof height === 'number' ? height : height[Math.floor(index / grid.columns)])
  const headings = compatibleTrackHeadings(grid)
  const configs: Array<ChartConfig | null> = grid.panels.map((panel, index) => panel ? {
    ...panelReferenceConfig(grid, index, table),
    ...(headings && !headings.hidden && panel.matrixCell?.title === panel.config.title && !panel.config.titleHtml
      && headings.rows[Math.floor(index / grid.columns)]?.trim() && headings.columns[index % grid.columns]?.trim() ? { showTitle: false } : {}),
    ...(grid.sharedXScale && panel.config.facetFilters?.length && facetedCategoryKinds.has(panel.config.kind) ? { facetSharedX: true, barCategorySort: 'none' as const } : {}),
    canvasWidth: panelWidth(index), canvasHeight: panelHeight(index), autoFitCanvas: true, centerXAxisLabels: true,
    ...(panel.config.kind === 'calendar-heatmap' ? { calendarSquareCells: true } : {}),
    ...(colorScale && isHeatmap(panel.config.kind) ? {
      ...colorScale.appearance, heatmapShowScale: false,
      numberPrefix: panel.config.numberPrefix?.trim() ? panel.config.numberPrefix : colorScale.numberPrefix,
      numberSuffix: panel.config.numberSuffix?.trim() ? panel.config.numberSuffix : colorScale.numberSuffix,
      seriesStyles: Object.fromEntries(Object.entries(panel.config.seriesStyles).map(([key, style]) => [key, { ...style, color: undefined }])),
      elementStyles: Object.fromEntries(Object.entries(panel.config.elementStyles).map(([key, style]) => [key, { ...style, color: undefined }])),
    } : {}),
    ...(!grid.usePanelMargins ? { canvasMarginTop: 0, canvasMarginRight: 0, canvasMarginBottom: 0, canvasMarginLeft: 0 } : {}),
    ...(grid.sharedLegend ? {
      showLegend: false,
      ...(panel.config.kind === 'dual-axis' ? { showDirectLabels: false } : {}),
      ...(panel.config.kind === 'waffle' && panel.config.waffleLabelPosition === 'legend' ? { showValues: false } : {}),
    } : {}),
  } : null)
  const reflow = () => configs.map((config, index) => config ? projectCanvasObjects(table, grid.panels[index]!.config, config) : null)
  if (!grid.sharedValueScale && !grid.sharedXScale && !categoryRows.length && !grid.equalCategorySpacing && !grid.alignPlots) return reflow()
  const alignmentGroups: number[][] = categoryRows.map((row) => row.indices)
  if (grid.equalCategorySpacing) alignmentGroups.push(configs.flatMap((config, index) => config && horizontalCategoryCount(table, config) !== null ? [index] : []))
  for (const row of categoryRows) for (const index of row.indices) configs[index] = { ...configs[index]!, categoryOrder: row.order, categoryAxisInverse: row.reference.categoryAxisInverse ?? true, showXAxisLabels: false, showXAxisTitle: false, showXTicks: false, showXAxisLine: false }
  const valueGroups = new Map<string, Array<{ index: number; min: number; max: number; side?: 'left' | 'right'; frequency?: boolean }>>()
  const xGroups = new Map<string, Array<{ index: number; min: number; max: number; type: 'date' | 'number'; continuous: boolean }>>()
  const histogramXGroups = new Map<string, Array<{ index: number; min: number; max: number; step: number }>>()
  const categoricalXGroups = new Map<string, number[]>()
  configs.forEach((config, index) => {
    if (!config || (!grid.sharedValueScale && !grid.sharedXScale)) return
    const settings = dualAxisSettings(config)
    const scene = compilePanel(table, { ...config, ...((config.kind === 'histogram' ? grid.sharedXScale : grid.sharedValueScale) ? { yAxisMin: null, yAxisMax: null, yAxisStep: null, ...(config.kind === 'dual-axis' ? { dualAxis: { ...settings, left: { ...settings.left, axis: { ...settings.left.axis, yAxisMin: null, yAxisMax: null, yAxisStep: null } }, right: { ...settings.right, axis: { ...settings.right.axis, yAxisMin: null, yAxisMax: null, yAxisStep: null } } } } : {}) } : {}), ...(grid.sharedXScale ? { xAxisMin: '', xAxisMax: '' } : {}) })
    if (!scene) return
    const plot = scene.plot
    if (plot.kind === 'distribution' && plot.variant === 'histogram' && plot.frequencyDomain) {
      if (grid.sharedValueScale) {
        const key = `histogram:${plot.orientation}:${config.distributionHistogramUnit ?? 'count'}`
        const group = valueGroups.get(key) ?? []
        group.push({ index, frequency: true, min: 0, max: plot.frequencyDomain.max })
        valueGroups.set(key, group)
      }
      if (grid.sharedXScale) {
        const group = histogramXGroups.get(plot.orientation) ?? []
        group.push({ index, ...plot.valueDomain })
        histogramXGroups.set(plot.orientation, group)
      }
      return
    }
    if (grid.sharedValueScale && ('valueDomain' in plot || plot.kind === 'xy')) {
      const domain = plot.kind === 'xy' ? { min: plot.yScale.minimum ?? plot.yScale.automaticDomain.minimum, max: plot.yScale.maximum ?? plot.yScale.automaticDomain.maximum } : plot.valueDomain
      let min = domain.min
      if (config.yAxisScaleType === 'log' && min <= 0) {
        const positive = chartTableForConfig(table, config).rows.flatMap((row) => config.yFields.flatMap((field) => typeof row[field] === 'number' && row[field] > 0 ? [row[field] as number] : []))
        min = positive.length ? 10 ** Math.floor(Math.log10(bounds(positive).min)) : 1
      }
      const key = valueScaleKey(config)
      const group = valueGroups.get(key) ?? []
      group.push({ index, min, max: Math.max(domain.max, config.yAxisScaleType === 'log' ? min * 10 : min) }); valueGroups.set(key, group)
    }
    if (grid.sharedValueScale && plot.kind === 'dual-axis') {
      plot.layers.forEach((layer, layerIndex) => {
        const side = layerIndex ? 'right' as const : 'left' as const
        const key = `dual-axis:${side}:${valueScaleKey(dualAxisLayerConfig(config, side))}`
        const group = valueGroups.get(key) ?? []
        group.push({ index, side, min: layer.plot.valueDomain.min, max: layer.plot.valueDomain.max }); valueGroups.set(key, group)
      })
    }
    if (grid.sharedXScale) {
      const xPlot = plot.kind === 'dual-axis' ? plot.layers[0].plot : plot
      const values = xPlot.kind === 'xy' ? [xPlot.xScale.minimum ?? xPlot.xScale.automaticDomain.minimum, xPlot.xScale.maximum ?? xPlot.xScale.automaticDomain.maximum] : 'categories' in xPlot ? xPlot.categories.flatMap(({ value }) => value instanceof Date ? [value.getTime()] : typeof value === 'number' ? [value] : []) : []
      if (!values.length) {
        if ('categories' in xPlot && xPlot.categories.length && !usesHorizontalAxes(config)) {
          const key = JSON.stringify([config.xField, xPlot.categories.map(({ value }) => chartDataValueKey(value))])
          const group = categoricalXGroups.get(key) ?? []
          group.push(index)
          categoricalXGroups.set(key, group)
        }
        return
      }
      const type = xPlot.kind === 'xy' ? xPlot.xScale.type === 'time' ? 'date' : 'number' : 'categories' in xPlot && xPlot.categories.some(({ value }) => value instanceof Date) ? 'date' : 'number'
      const key = `${type}:${xPlot.kind === 'xy' ? 'continuous' : config.xField}`
      const group = xGroups.get(key) ?? []
      group.push({ index, ...bounds(values), type, continuous: xPlot.kind === 'xy' }); xGroups.set(key, group)
    }
  })
  for (const group of valueGroups.values()) {
    const firstConfig = group[0].side ? dualAxisLayerConfig(configs[group[0].index]!, group[0].side) : configs[group[0].index]!
    const frequency = group[0].frequency
    const automatic = niceNumericScale(group.flatMap(({ min, max }) => [min, max]), Boolean(frequency))
    const logarithmic = !frequency && firstConfig.yAxisScaleType === 'log'
    const [manualMin, manualMax] = orderedBounds(grid.valueMin, grid.valueMax)
    const round = group.length > 1 && !logarithmic && grid.valueStep == null && manualMin == null && manualMax == null
    // Panel domains already include headroom. Snap outwards without padding a second time.
    const lower = Math.min(...group.map(item => item.min))
    const upper = Math.max(...group.map(item => item.max))
    const snap = (value: number, fn: (n: number) => number) =>
      Number((fn(Number((value / automatic.step).toPrecision(14))) * automatic.step).toPrecision(14))
    const min = round ? snap(lower, Math.floor) : logarithmic && !(manualMin != null && manualMin > 0) ? lower : manualMin ?? lower
    const max = Math.max(round ? snap(upper, Math.ceil) : manualMax ?? upper,
      logarithmic ? min * (manualMax != null && manualMax > min ? 1 : 10) : min + automatic.step)
    for (const { index, side } of group) {
      const config = configs[index]!, range = { yAxisMin: min, yAxisMax: max, yAxisStep: logarithmic ? null : grid.valueStep != null && grid.valueStep > 0 ? grid.valueStep : automatic.step }
      if (frequency) configs[index] = { ...config, distributionFrequencyDomain: { min, max, step: range.yAxisStep ?? automatic.step } }
      else if (side) { const settings = dualAxisSettings(config); configs[index] = { ...config, dualAxis: { ...settings, [side]: { ...settings[side], axis: { ...settings[side].axis, ...range } } } } }
      else configs[index] = { ...config, ...range }
    }
    alignmentGroups.push(group.map((item) => item.index))
  }
  for (const group of xGroups.values()) {
    const min = Math.min(...group.map((item) => item.min)), max = Math.max(...group.map((item) => item.max))
    for (const { index, type, continuous } of group) configs[index] = { ...configs[index]!, xAxisMin: type === 'date' ? dateInput(min) : String(min), xAxisMax: type === 'date' ? dateInput(max) : String(max), sharedXPointInset: 0, ...(continuous && type === 'number' ? { xAxisStep: niceNumericScale([min, max]).step } : {}) }
    alignmentGroups.push(group.map((item) => item.index))
  }
  for (const group of histogramXGroups.values()) {
    const min = Math.min(...group.map((item) => item.min))
    const max = Math.max(...group.map((item) => item.max))
    const step = group.every((item) => item.min === min && item.max === max) ? group[0].step : niceNumericScale([min, max]).step
    for (const { index } of group) configs[index] = { ...configs[index]!, yAxisMin: min, yAxisMax: max, yAxisStep: step }
    alignmentGroups.push(group.map(({ index }) => index))
  }
  const hiddenLeftLabels = new Set<number>()
  // Compare only compatible scales, and use occupied cells when a grid has gaps.
  const hideRepeatedLabels = (indices: number[], axis: 'x' | 'y', edge: 'left' | 'bottom', side?: 'left' | 'right') => {
    for (const index of indices) {
      const repeated = indices.some((other) => edge === 'left'
        ? Math.floor(other / grid.columns) === Math.floor(index / grid.columns) && other < index
        : other % grid.columns === index % grid.columns && other > index)
      if (!repeated) continue
      const config = configs[index]!
      const leftAxis = side ? dualAxisLayerConfig(config, side) : config
      if (edge === 'left' && side !== 'right' && (leftAxis.yAxisPosition ?? 'left') === 'left' && leftAxis.showYAxisLabels !== false) hiddenLeftLabels.add(index)
      if (side) {
        const dual = dualAxisSettings(config)
        configs[index] = { ...config, dualAxis: { ...dual, [side]: { ...dual[side], axis: { ...dual[side].axis, showYAxisLabels: false } } } }
      } else {
        configs[index] = { ...config, ...(axis === 'y' ? { showYAxisLabels: false } : { showXAxisLabels: false }) }
      }
    }
  }
  const hideSharedLabels = () => {
    if (grid.sharedScaleLabels === 'left' || grid.sharedScaleLabels === 'outer') {
      for (const group of valueGroups.values()) hideRepeatedLabels(group.filter(({ index, frequency }) => frequency ? configs[index]!.distributionOrientation !== 'vertical' : !usesHorizontalAxes(configs[index]!)).map(({ index }) => index), 'y', 'left', group[0].side)
      hideRepeatedLabels((histogramXGroups.get('vertical') ?? []).map(({ index }) => index), 'y', 'left')
    }
    if (grid.sharedScaleLabels === 'bottom' || grid.sharedScaleLabels === 'outer') {
      for (const group of valueGroups.values()) {
        if (group[0].frequency) hideRepeatedLabels(group.filter(({ index }) => configs[index]!.distributionOrientation === 'vertical').map(({ index }) => index), 'x', 'bottom')
        else hideRepeatedLabels(group.map(({ index }) => index).filter((index) => usesHorizontalAxes(configs[index]!)), 'y', 'bottom')
      }
      hideRepeatedLabels((histogramXGroups.get('horizontal') ?? []).map(({ index }) => index), 'x', 'bottom')
      for (const group of xGroups.values()) hideRepeatedLabels(group.map(({ index }) => index).filter((index) => !usesHorizontalAxes(configs[index]!)), 'x', 'bottom')
      for (const group of categoricalXGroups.values()) hideRepeatedLabels(group, 'x', 'bottom')
    }
  }
  if (grid.alignPlots) hideSharedLabels()
  // Equal domains need equal plot sizes as well: label rails and wrapped headings vary.
  const aligned = [...new Set(alignmentGroups.flat())]
  const indicesToMeasure = grid.alignPlots ? configs.map((_, index) => index) : aligned
  const measurePlots = (pass: number) => indicesToMeasure.map((index) => {
    const config = configs[index]
    return { index, plot: config ? measurePlot(config, Boolean(grid.alignPlots), index, pass) : null }
  })
  let layouts = new Map(measurePlots(0).map(({ index, plot }) => [index, plot]))
  const align = (indices: number[], vertical: boolean, horizontal: boolean) => {
    if (grid.alignPlots && indices.length < 2) return
    const insets = { top: 0, right: 0, bottom: 0, left: 0 }
    for (const index of indices) {
      const plot = layouts.get(index)
      if (!plot) continue
      if (vertical) {
        insets.top = Math.max(insets.top, plot.y)
        insets.bottom = Math.max(insets.bottom, panelHeight(index) - plot.y - plot.height)
      }
      if (horizontal) {
        insets.left = Math.max(insets.left, plot.x)
        insets.right = Math.max(insets.right, panelWidth(index) - plot.x - plot.width)
      }
    }
    if (grid.alignPlots && indices.some((index) => insets.left + insets.right >= panelWidth(index) || insets.top + insets.bottom >= panelHeight(index))) return
    for (const index of indices) if (layouts.get(index)) {
      const previous = configs[index]!.minimumPlotInsets
      configs[index] = { ...configs[index]!, minimumPlotInsets: previous ? { top: Math.max(previous.top, insets.top), right: Math.max(previous.right, insets.right), bottom: Math.max(previous.bottom, insets.bottom), left: Math.max(previous.left, insets.left) } : insets }
    }
  }
  if (grid.alignPlots) {
    const occupied = [...layouts].flatMap(([index, plot]) => plot ? [index] : [])
    for (let column = 0; column < grid.columns; column++) align(occupied.filter((index) => index % grid.columns === column), false, true)
    if (grid.sharedScaleLabels === 'bottom' || grid.sharedScaleLabels === 'outer') {
      for (const group of valueGroups.values()) align(group.filter(({ index, frequency }) => frequency ? configs[index]!.distributionOrientation === 'vertical' : usesHorizontalAxes(configs[index]!)).map(({ index }) => index), true, false)
      align((histogramXGroups.get('horizontal') ?? []).map(({ index }) => index), true, false)
      for (const group of xGroups.values()) align(group.map(({ index }) => index).filter((index) => !usesHorizontalAxes(configs[index]!)), true, false)
      for (const group of categoricalXGroups.values()) align(group, true, false)
    }
    // A narrower plot can wrap its X labels onto additional lines.
    if (grid.rows > 1) layouts = new Map(measurePlots(1).map(({ index, plot }) => [index, plot]))
    for (let row = 0; row < grid.rows; row++) align(occupied.filter((index) => Math.floor(index / grid.columns) === row), true, false)
  } else {
    align(aligned.filter((index) => usesHorizontalAxes(configs[index]!)), true, true)
    align(aligned.filter((index) => !usesHorizontalAxes(configs[index]!)), true, true)
  }
  if (!grid.alignPlots) hideSharedLabels()
  // Keep the shared plot width while releasing the redundant left label rail.
  for (const index of grid.alignPlots ? [] : hiddenLeftLabels) {
    const config = configs[index]!, insets = config.minimumPlotInsets
    if (!insets?.left) continue
    const saved = grid.panels[index]!.config.minimumPlotInsets
    const scene = compilePanel(table, { ...config, minimumPlotInsets: saved })
    if (!scene) continue
    const left = resolveNativeScene(scene).geometry.plot.x
    if (left < insets.left) configs[index] = { ...config, minimumPlotInsets: { ...insets, left, right: insets.right + insets.left - left } }
  }
  if (grid.equalCategorySpacing) equalizeWaffleCells(table, grid, configs)
  for (const indices of [...[...xGroups.values()].map((group) => group.map(({ index }) => index)), ...categoricalXGroups.values()]) {
    const inset = Math.max(0, ...indices.flatMap((index) => {
      const source = compilePanel(table, configs[index]!)
      if (!source) return []
      const { plot } = resolveNativeScene(source)
      return 'categoryAxis' in plot ? [plot.categoryAxis.pointInset ?? 0] : []
    }))
    for (const index of indices) configs[index] = { ...configs[index]!, sharedXPointInset: inset }
  }
  return reflow()
}

export function resizeMultiples(grid: Multiples, columns: number, rows: number): Multiples {
  const resizing = columns !== grid.columns || rows !== grid.rows
  columns = Math.max(1, Math.min(Math.max(MAX_MANUAL_MULTIPLES_SIDE, grid.columns), Math.round(columns)))
  rows = Math.max(1, Math.min(Math.max(MAX_MANUAL_MULTIPLES_SIDE, grid.rows), Math.round(rows)))
  const capacity = columns * rows
  const lastOccupied = grid.panels.findLastIndex(Boolean) + 1
  // Pack gaps only when shrinking would leave an existing chart outside the grid.
  const pack = resizing && capacity < grid.columns * grid.rows && capacity < lastOccupied
  const panels = pack ? grid.panels.filter(Boolean) : grid.panels
  const occupied = pack ? panels.length : lastOccupied
  rows = Math.max(rows, Math.ceil(occupied / columns))
  return { ...grid, columns, rows, columnWeights: columns === grid.columns ? grid.columnWeights : undefined, rowWeights: rows === grid.rows ? grid.rowWeights : undefined, panels: Array.from({ length: columns * rows }, (_, index) => panels[index] ?? null) }
}

export const panelHeadingSizes = { titleText: 20, subtitleText: 14 } as const

export function createPanelConfig(config: ChartConfig, title: string): ChartConfig {
  const panel = structuredClone(config)
  delete panel.multiples
  return {
    ...panel, title, titleHtml: undefined, subtitle: '', note: '', source: '',
    showTitle: true, showSubtitle: false, showNote: false, showSource: false,
    titleText: { ...panel.titleText, size: panelHeadingSizes.titleText },
    subtitleText: { ...panel.subtitleText, size: panelHeadingSizes.subtitleText },
    noteText: { ...panel.noteText, size: 12 },
    sourceText: { ...panel.sourceText, size: 12 },
    subtitleHtml: undefined, noteHtml: undefined, sourceHtml: undefined,
    axisTitleText: { ...panel.axisTitleText, size: 13 },
    axisLabelText: { ...panel.axisLabelText, size: 12 },
    xAxisTitleText: { ...(panel.xAxisTitleText ?? panel.axisTitleText), size: 13 },
    yAxisTitleText: { ...(panel.yAxisTitleText ?? panel.axisTitleText), size: 13 },
    xAxisLabelText: { ...(panel.xAxisLabelText ?? panel.axisLabelText), size: 12 },
    yAxisLabelText: { ...(panel.yAxisLabelText ?? panel.axisLabelText), size: 12 },
    legendText: { ...panel.legendText, size: 12 }, valueText: { ...panel.valueText, size: 12 },
    directLabelText: { ...(panel.directLabelText ?? panel.legendText), size: 12 },
    canvasMarginTop: 8, canvasMarginRight: 8, canvasMarginBottom: 8, canvasMarginLeft: 8,
    headerPlotGap: 14, titleSubtitleGap: 6, annotations: [], decorations: [],
  }
}
