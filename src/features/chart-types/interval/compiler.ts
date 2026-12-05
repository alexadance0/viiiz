import { seriesColorOverride } from '../../../core/seriesColor'
import { interpolateLineGaps } from '../../../core/smartLabels'
import type { ChartConfig, DataTable } from '../../../core/types'
import { prepareVisibleChartData } from '../../../core/chartScale'
import type { SeriesId } from '../../../entities/chart/model/ChartElement'
import type { IntervalGroupId, IntervalGroupScene, LayerId, LineSeriesScene, NativeIntervalChartScene } from '../../../entities/chart/model/ChartScene'
import { compilePreparedPointScene } from '../line/compiler'
import { buildConfidenceBandCells, buildLinearRangeBandCells, buildStepRangeBandCells } from './bandGeometry'

export const NATIVE_INTERVAL_KINDS = ['range-line', 'step-range-line', 'confidence-line'] as const
type NativeIntervalKind = typeof NATIVE_INTERVAL_KINDS[number]
export const isNativeIntervalKind = (kind: ChartConfig['kind']): kind is NativeIntervalKind => (NATIVE_INTERVAL_KINDS as readonly ChartConfig['kind'][]).includes(kind)

const groupId = (variant: 'range' | 'confidence', ids: SeriesId[]) => `interval-group:${variant}:${ids.join(':')}` as IntervalGroupId
const bandId = (id: IntervalGroupId) => `interval-band:${id}` as LayerId
const opacity = (value: number | undefined) => Math.max(0, Math.min(1, Number.isFinite(value) ? value! : .18))
const validField = (table: DataTable, field: string | undefined) => Boolean(field && table.columns.includes(field) && table.rows.some((row) => typeof row[field] === 'number' && Number.isFinite(row[field])))

export function configuredIntervalGroups(config: ChartConfig) {
  if (config.intervalGroups?.length) return config.intervalGroups
  return Array.from({ length: Math.floor(config.yFields.length / 3) }, (_, index) => {
    const [main, lower, upper] = config.yFields.slice(index * 3, index * 3 + 3)
    return { main, lower, upper }
  }) as NonNullable<ChartConfig['intervalGroups']>
}

export function orderIntervalLegendItems<T>(groups: IntervalGroupScene[], items: T[], seriesIdFor: (item: T) => SeriesId | undefined) {
  const ids = new Set(groups.flatMap(({ mainSeriesId, upperSeriesId, lowerSeriesId }) => [mainSeriesId, upperSeriesId, lowerSeriesId]))
  const order = new Map([...ids].filter((id) => id !== undefined).map((id, index) => [id, index]))
  const rank = (item: T) => {
    const id = seriesIdFor(item)
    return id === undefined ? order.size : order.get(id) ?? order.size
  }
  return items.toSorted((left, right) => rank(left) - rank(right))
}

function effectiveGroups(table: DataTable, config: ChartConfig) {
  return configuredIntervalGroups(config).filter((group) => new Set([group.main, group.lower, group.upper]).size === 3 && validField(table, group.main) && validField(table, group.lower) && validField(table, group.upper))
}

function emptyScene(table: DataTable, config: ChartConfig): NativeIntervalChartScene {
  const fallback = config.yField && table.columns.includes(config.yField) ? config.yField : table.columns.find((field) => validField(table, field)) ?? config.yField
  const prepared = prepareVisibleChartData(table, { ...config, seriesField: '', yField: fallback, yFields: fallback ? [fallback] : [] })
  const base = compilePreparedPointScene(table, config, 'line', { ...prepared, series: [] })
  return { ...base, elements: base.elements.filter((item) => item.role !== 'legend-item'), guides: base.guides.map((guide) => guide.kind === 'categorical-legend' || guide.kind === 'direct-series' ? { ...guide, visible: false, items: [] } : guide), plot: { ...base.plot, kind: 'interval', variant: config.kind === 'confidence-line' ? 'confidence' : config.kind === 'step-range-line' ? 'step-range' : 'range', series: [], groups: [], bands: [] } } as NativeIntervalChartScene
}

export function compileNativeIntervalScene(table: DataTable, config: ChartConfig): NativeIntervalChartScene {
  if (!isNativeIntervalKind(config.kind)) throw new Error(`Native interval compiler cannot compile ${config.kind}.`)
  const confidence = config.kind === 'confidence-line'
  const groups = confidence ? effectiveGroups(table, config) : []
  const rangeFields = [config.rangeLowerField, config.rangeUpperField].filter((field): field is string => Boolean(field))
  if (confidence ? !groups.length : rangeFields.length !== 2 || rangeFields[0] === rangeFields[1] || !rangeFields.every((field) => validField(table, field))) return emptyScene(table, config)
  const fields = confidence ? [...new Set(groups.flatMap((group) => [group.main, group.lower, group.upper]))] : rangeFields
  const seriesStyles = { ...config.seriesStyles }
  for (const group of groups) for (const field of [group.lower, group.upper]) seriesStyles[field] = { ...seriesStyles[field], missingMode: seriesStyles[field]?.missingMode ?? seriesStyles[group.main]?.missingMode }
  const showMainValues = confidence && (config.intervalShowMainValues ?? config.showValues)
  const showBoundValues = config.intervalShowBoundValues ?? config.showValues
  const scoped = { ...config, showValues: showMainValues || showBoundValues, seriesStyles, seriesField: '', yField: fields[0], yFields: fields }
  const prepared = prepareVisibleChartData(table, scoped)
  const base = compilePreparedPointScene(table, scoped, config.kind === 'step-range-line' ? 'step-line' : 'line', prepared, {
    colorSeriesNames: confidence ? new Set(groups.map((group) => group.main)) : undefined,
  })
  if (base.plot.kind !== 'line') throw new Error('Interval source compiler must produce line semantics.')
  const linePlot = base.plot
  const byName = new Map(linePlot.series.map((series) => [series.name, series]))
  const mainNames = new Set(groups.map((group) => group.main))
  const visible = new Set<string>(confidence ? groups.flatMap((group) => [group.main, ...(group.showBounds ? [group.lower, group.upper] : [])]) : fields)
  const directNames = new Set(groups.flatMap((group) => [group.main, ...((group.showBoundNames ?? group.showBounds) && group.showBounds ? [group.lower, group.upper] : [])]))
  const series = linePlot.series.map((source): LineSeriesScene => {
    const main = mainNames.has(source.name)
    const showValues = source.reference ? config.showValues : main ? showMainValues : showBoundValues
    const points = showValues ? source.points : source.points.map((point) => {
      if (!point.label.visible || config.elementStyles[point.legacyKey]?.showLabel === true) return point
      return { ...point, label: { ...point.label, visible: false } }
    })
    const line = { ...source, points, visible: source.reference || visible.has(source.name) }
    if (!confidence || main) return line
    const style = config.seriesStyles[source.name]
    const owner = groups.findLast((group) => group.lower === source.name || group.upper === source.name)
    if (!owner) return line
    const color = seriesColorOverride(config, source.name) ?? byName.get(owner.main)?.color ?? source.color
    return { ...line, color, marker: { ...source.marker, visible: false }, stroke: { ...source.stroke, color, width: style?.lineWidth ?? 1.25, type: style?.lineType ?? 'dashed', opacity: style?.fillOpacity ?? .58 } }
  })
  const seriesByName = new Map(series.map((item) => [item.name, item]))
  const fillOpacity = opacity(config.intervalFillOpacity)
  const semanticGroups = (confidence ? groups : [{ lower: fields[0], upper: fields[1], showBounds: true }]).map((group) => {
    const lower = seriesByName.get(group.lower)!, upper = seriesByName.get(group.upper)!, main = 'main' in group ? seriesByName.get(group.main) : undefined
    const id = groupId(confidence ? 'confidence' : 'range', confidence ? [main!.id, lower.id, upper.id] : [lower.id, upper.id])
    const layer = bandId(id)
    const bandColor = config.intervalFillMode === 'custom' ? config.intervalFillColor ?? config.color : confidence ? main!.color : undefined
    const positions = linePlot.categories.map((category, index) => category.value instanceof Date || typeof category.value === 'number' ? Number(category.value) : index)
    const bandValues = (series: LineSeriesScene) => series.missing === 'connect' ? interpolateLineGaps(series.points.map((point) => point.value), positions, config.kind === 'step-range-line' ? config.stepPosition === 'start' ? 'start' : 'end' : undefined) : series.points.map((point) => point.value)
    const cells = confidence
      ? buildConfidenceBandCells({ bandId: layer, categoryIds: linePlot.categories.map((item) => item.id), main: bandValues(main!), lower: bandValues(lower), upper: bandValues(upper), fillColor: bandColor!, opacity: fillOpacity })
      : config.kind === 'step-range-line'
        ? buildStepRangeBandCells({ bandId: layer, categoryIds: linePlot.categories.map((item) => item.id), lower: bandValues(lower), upper: bandValues(upper), lowerSeriesId: lower.id, upperSeriesId: upper.id, lowerColor: lower.color, upperColor: upper.color, customColor: bandColor, opacity: fillOpacity }, config.stepPosition === 'start' ? 'start' : 'end')
        : buildLinearRangeBandCells({ bandId: layer, categoryIds: linePlot.categories.map((item) => item.id), lower: bandValues(lower), upper: bandValues(upper), lowerSeriesId: lower.id, upperSeriesId: upper.id, lowerColor: lower.color, upperColor: upper.color, customColor: bandColor, opacity: fillOpacity })
    const validPointCount = confidence ? main!.points.filter((point, index) => point.value != null && lower.points[index]?.value != null && upper.points[index]?.value != null && lower.points[index].value! <= point.value && point.value <= upper.points[index].value!).length : lower.points.filter((point, index) => point.value != null && upper.points[index]?.value != null).length
    return { group: { id, mainSeriesId: main?.id, lowerSeriesId: lower.id, upperSeriesId: upper.id, bandLayerId: layer, boundsVisible: Boolean(group.showBounds), validPointCount }, band: { id: layer, groupId: id, fill: { colorMode: 'resolved-per-cell' as const, opacity: fillOpacity }, interpolation: config.kind === 'step-range-line' ? config.stepPosition === 'start' ? 'step-start' as const : 'step-end' as const : 'linear' as const, cells } }
  })
  const visibleIds = new Set(series.filter((item) => item.visible).map((item) => item.id))
  const visibleById = new Map(series.filter((item) => item.visible).map((item) => [item.id, item]))
  const intervalGroups = semanticGroups.map((item) => item.group)
  const guides = base.guides.map((guide) => {
    if (guide.kind === 'categorical-legend') {
      const sorted = orderIntervalLegendItems(intervalGroups, guide.items, ({ target }) => target.kind === 'series' ? target.seriesId : undefined)
      const items = sorted.flatMap((item) => item.target.kind === 'series' && visibleById.has(item.target.seriesId) ? [{ ...item, color: visibleById.get(item.target.seriesId)!.color }] : [])
      return { ...guide, items, visible: guide.visible && items.length > 0 }
    }
    if (guide.kind === 'direct-series') {
      const items = orderIntervalLegendItems(intervalGroups, guide.items, ({ seriesId }) => seriesId).flatMap((item) => {
        const source = visibleById.get(item.seriesId)
        if (!source || confidence && !source.reference && !directNames.has(source.name)) return []
        return [{ ...item, color: source.color, style: { ...item.style, color: config.seriesStyles[source.name]?.directLabelText?.color ?? source.color } }]
      })
      return { ...guide, items, visible: guide.visible && items.length > 0 }
    }
    return guide
  })
  const elements = base.elements.filter((item) => item.role === 'mark' || item.role === 'legend-item' ? visibleIds.has(item.seriesId) : true)
  return { ...base, compatibilityConfig: { ...config, showValues: scoped.showValues, seriesStyles: base.compatibilityConfig.seriesStyles }, elements, guides, plot: { ...linePlot, kind: 'interval', variant: confidence ? 'confidence' : config.kind === 'step-range-line' ? 'step-range' : 'range', series, groups: intervalGroups, bands: semanticGroups.map((item) => item.band) } } as NativeIntervalChartScene
}
