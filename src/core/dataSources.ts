import { inferTimeProfile } from './timeFrequency'
import { isMapChart } from '../features/chart-types/map/catalog'
import { isDistributionChart, isMarimekkoChart, isScatterChart } from './chartKinds'
import { tableForSelection, type DataSelection } from './dataSelection'
import type { ChartConfig, ColumnType, DataRow, DataSource, DataTable, DataValue, SourceMapping, TimeFrequency } from './types'

export const PRIMARY_SOURCE = 'primary'
export type SourceGroup = { id: string; name: string; table: DataTable; fields: Record<string, string>; types: Record<string, ColumnType> }
const origins = new WeakMap<DataTable, DataTable>()
const catalogs = new WeakMap<DataTable, DataTable>()
const groupsCache = new WeakMap<DataTable, SourceGroup[]>()
const views = new WeakMap<DataTable, { root: DataTable; key: string }>()
const cache = new WeakMap<DataTable, Map<string, DataTable>>()
export const sourceRoot = (table: DataTable): DataTable => origins.get(table) ?? views.get(table)?.root ?? table
export const rememberSourceView = (view: DataTable, source: DataTable) => { if (source.sources?.length) origins.set(view, sourceRoot(source)) }
const keyOf = (value: DataValue) => value instanceof Date ? `date:${+value}` : `${typeof value}:${String(value)}`
const kindOf = (value: DataValue): ColumnType => value instanceof Date ? 'date' : typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text'
const typeOf = (table: DataTable, field: string): ColumnType => {
  const type = kindOf(table.rows.find((row) => row[field] != null)?.[field] ?? null)
  return type !== 'date' && table.timeProfiles?.[field] && table.rows.some((row) => row[field] instanceof Date) ? 'date' : type
}

const calendars = new WeakMap<DataTable, Map<string, { dateOnly: boolean; utc: boolean; frequency?: TimeFrequency }>>()
function calendarColumn(source: SourceGroup, field: string) {
  const columns = calendars.get(source.table) ?? new Map()
  const saved = columns.get(field)
  if (saved) return saved
  const format = source.table.normalizations?.[field]?.format ?? ''
  const utc = format.includes('Дата Excel/ISO')
  const dates: Date[] = []
  for (const row of source.table.rows) { if (row[field] instanceof Date) dates.push(row[field] as Date); if (dates.length >= 200) break }
  const dateOnly = dates.length > 0 && !format.includes('ISO 8601') && dates.every((date) => utc ? date.getUTCHours() + date.getUTCMinutes() + date.getUTCSeconds() + date.getUTCMilliseconds() === 0 : date.getHours() + date.getMinutes() + date.getSeconds() + date.getMilliseconds() === 0)
  const info = { dateOnly, utc, frequency: source.table.timeProfiles?.[field]?.frequency ?? inferTimeProfile([], dates)?.frequency }
  columns.set(field, info); calendars.set(source.table, columns)
  return info
}
function alignmentValue(value: DataValue, source: SourceGroup, field: string, owner: SourceGroup, ownerField: string): DataValue {
  if (!(value instanceof Date)) return value
  const info = calendarColumn(source, field), main = calendarColumn(owner, ownerField)
  if (!info.dateOnly || !main.dateOnly) return value
  const year = info.utc ? value.getUTCFullYear() : value.getFullYear(), month = info.utc ? value.getUTCMonth() : value.getMonth(), day = info.utc ? value.getUTCDate() : value.getDate()
  return new Date(year, month, day)
}

export function sourceGroups(table: DataTable): SourceGroup[] {
  const root = sourceRoot(table)
  const saved = groupsCache.get(root)
  if (saved) return saved
  const groups: SourceGroup[] = [{ id: PRIMARY_SOURCE, name: root.name, table: root, fields: Object.fromEntries(root.columns.map((field) => [field, field])), types: Object.fromEntries(root.columns.map((field) => [field, typeOf(root, field)])) }, ...(root.sources ?? []).map((source) => { const table = tableForSelection(source.table, source.selection); return { ...source, table, fields: Object.fromEntries(table.columns.map((field) => [field, source.fields[field]])) } })]
  groupsCache.set(root, groups)
  return groups
}
export function sourceCatalog(table: DataTable): DataTable {
  if (origins.has(table)) return table
  if (views.has(table)) return sourceCatalog(views.get(table)!.root)
  if (!table.sources?.length) return table
  const saved = catalogs.get(table)
  if (saved) return saved
  const extra = table.sources.flatMap((source) => (source.selection?.columns.length ? source.selection.columns.map((index) => source.table.columns[index]) : source.table.columns).map((field) => source.fields[field]))
  const result = { ...table, columns: [...table.columns, ...extra], timeProfiles: { ...table.timeProfiles, ...Object.fromEntries(table.sources.flatMap((source) => Object.entries(source.table.timeProfiles ?? {}).map(([field, profile]) => [source.fields[field], profile]))) } }
  origins.set(result, table); catalogs.set(table, result)
  return result
}
export function sourceTypes(table: DataTable, primaryTypes: Record<string, ColumnType>) {
  if (!sourceRoot(table).sources?.length) return primaryTypes
  const original = Object.fromEntries(sourceRoot(table).columns.filter((field) => Object.hasOwn(primaryTypes, field)).map((field) => [field, primaryTypes[field]]))
  return { ...original, ...Object.fromEntries((sourceRoot(table).sources ?? []).flatMap((source) => Object.entries(source.types).map(([field, type]) => [source.fields[field], type]))) }
}
export function createDataSource(table: DataTable, types: Record<string, ColumnType>, existing: DataTable, id: string = crypto.randomUUID()): DataSource {
  const usedNames = new Set([existing.name, ...(existing.sources ?? []).map((source) => source.name)])
  let name = table.name, suffix = 2
  while (usedNames.has(name)) name = `${table.name} (${suffix++})`
  const used = new Set(sourceCatalog(existing).columns)
  const fields = Object.fromEntries(table.columns.map((field) => {
    const base = `${field} · ${name}`
    let alias = base, suffix = 2
    while (used.has(alias)) alias = `${base} (${suffix++})`
    used.add(alias)
    return [field, alias]
  }))
  return { id, name, table, types, fields }
}

export function sourceMapping(table: DataTable, config: Pick<ChartConfig, 'xField' | 'sourceMappings'> & Partial<Pick<ChartConfig, 'kind'>>, group: SourceGroup): SourceMapping {
  const groups = sourceGroups(table)
  const owner = groups.find((source) => Object.values(source.fields).includes(config.xField)) ?? groups[0]
  const axis = Object.keys(owner.fields).find((field) => owner.fields[field] === config.xField) ?? owner.table.columns[0]
  const requested = config.sourceMappings?.[owner.id]?.xField
  const main = config.kind && (isScatterChart(config.kind) || config.kind === 'sankey' || isMapChart(config.kind)) && requested && owner.table.columns.includes(requested) ? requested : axis
  if (owner.id === group.id) return { ...config.sourceMappings?.[group.id], xField: main }
  const saved = config.sourceMappings?.[group.id]
  if (saved && group.table.columns.includes(saved.xField)) return saved
  const type = owner.types[main]
  const matching = group.table.columns.filter((field) => group.types[field] === type)
  return { ...saved, xField: matching.find((field) => field === main) ?? matching[0] ?? '' }
}
export function sourceFieldLabel(table: DataTable, alias: string) {
  for (const group of sourceGroups(table)) for (const [field, key] of Object.entries(group.fields)) if (key === alias) return field
  return alias
}
export function metricMapping(table: DataTable, config: ChartConfig, group: SourceGroup, alias: string): SourceMapping {
  const saved = config.seriesMappings?.[alias]
  return saved && group.table.columns.includes(saved.xField) ? saved : sourceMapping(table, config, group)
}
export function setSourcePeriod(table: DataTable, config: ChartConfig, group: SourceGroup, field: string): ChartConfig {
  const xField = group.fields[field]
  if (!xField) return config
  const ownsAxis = !config.xField || Object.values(group.fields).includes(config.xField)
  const sourceMappings = { ...config.sourceMappings }
  if (ownsAxis) for (const other of sourceGroups(table)) {
    if (other.id === group.id || config.dataSourceIds && !config.dataSourceIds.includes(other.id)) continue
    const mapping = sourceMapping(table, config, other)
    if (mapping.xField) sourceMappings[other.id] = mapping
  }
  sourceMappings[group.id] = { ...sourceMappings[group.id], xField: field }
  const seriesMappings = { ...config.seriesMappings }
  for (const alias of Object.values(group.fields)) {
    const mapping = seriesMappings[alias]
    if (mapping?.aggregation !== undefined) seriesMappings[alias] = { ...mapping, xField: field }
    else delete seriesMappings[alias]
  }
  return {
    ...config,
    xField: ownsAxis ? xField : config.xField,
    sourceMappings,
    seriesMappings: Object.keys(seriesMappings).length ? seriesMappings : undefined,
  }
}
export function calendarAxis(table: DataTable, config: ChartConfig) {
  const group = sourceGroups(table).find((group) => Object.values(group.fields).includes(config.xField))
  const field = group && Object.keys(group.fields).find((field) => group.fields[field] === config.xField)
  return Boolean(group && field && calendarColumn(group, field).dateOnly)
}
export function metricFrequency(table: DataTable, config: ChartConfig, alias: string) {
  if (config.timeAlignment && config.timeAlignment !== 'original') return config.timeAlignment
  const group = sourceGroups(table).find((group) => Object.values(group.fields).includes(alias))
  return group ? calendarColumn(group, metricMapping(table, config, group, alias).xField).frequency : undefined
}
export const supportsMetricPeriods = (config: ChartConfig) => !config.seriesField && !isScatterChart(config.kind) && !isDistributionChart(config.kind) && config.kind !== 'sankey' && config.kind !== 'treemap' && config.kind !== 'waterfall' && !isMapChart(config.kind)

/** A metric selected from a long table keeps that source's own grouping and period. */
export function scopeSourceMetric(table: DataTable, previous: ChartConfig, next: ChartConfig): ChartConfig {
  if (!table.sources?.length || previous.kind !== next.kind || !previous.seriesField || previous.yField === next.yField || isScatterChart(next.kind)) return next
  const groups = sourceGroups(table)
  const owner = groups.find((source) => Object.values(source.fields).includes(next.yField))
  const grouping = groups.find((source) => Object.values(source.fields).includes(previous.seriesField))
  if (!owner || owner.id === grouping?.id && Object.values(owner.fields).includes(next.xField)) return next
  const raw = grouping && Object.keys(grouping.fields).find((field) => grouping.fields[field] === previous.seriesField)
  const mapping = sourceMapping(table, previous, owner)
  return { ...next, xField: owner.fields[mapping.xField] ?? next.xField, seriesField: raw && owner.fields[raw] || '' }
}

const fieldsFor = (config: Partial<ChartConfig>) => {
  const kind = config.kind
  return new Set([
    config.xField, config.yField, ...(config.yFields ?? []), config.seriesField,
    ...(kind && isScatterChart(kind) ? [config.scatterSizeField, config.scatterLabelField, config.scatterOrderField] : []),
    ...(kind && isDistributionChart(kind) ? [config.distributionLabelField] : []),
    ...(kind === 'heatmap' ? [config.heatmapYField] : []), ...(kind === 'treemap' ? [config.treemapSubcategoryField] : []), ...(kind === 'sankey' ? [config.sankeyTargetField] : []),
    ...(kind === 'range-line' || kind === 'step-range-line' ? [config.rangeLowerField, config.rangeUpperField] : []),
    ...(kind === 'confidence-line' ? (config.intervalGroups ?? []).flatMap((group) => [group.main, group.lower, group.upper]) : []),
    ...(kind && ['dumbbell', 'arrow-plot', 'dot-plot'].includes(kind) ? [config.dumbbellStartField, config.dumbbellEndField] : []),
    ...(kind === 'waterfall' ? [config.waterfallGroupField] : []), ...(kind === 'butterfly' ? [...(config.butterflyLeftFields ?? []), ...(config.butterflyRightFields ?? [])] : []),
    ...(kind && isMarimekkoChart(kind) ? [config.marimekkoWidthField] : []),
    config.colorEncoding?.field, ...(config.facetFilters ?? []).map((filter) => filter.field),
  ].filter((field): field is string => Boolean(field)))
}
export const usedSources = (table: DataTable, config: Partial<ChartConfig>) => {
  const fields = fieldsFor(config)
  return sourceGroups(table).filter((source) => Object.values(source.fields).some((field) => fields.has(field)))
}
type AlignmentInfo = { mapping: SourceMapping; duplicates: number; overlap: number; missing: number; incompatible: boolean; ambiguousFields: string[]; differentFrequency: boolean; needsAggregation: boolean }
const alignments = new WeakMap<DataTable, Map<string, AlignmentInfo>>()
const matchesSourceFilters = (source: SourceGroup, row: DataRow, config: Partial<ChartConfig>) => !config.facetFilters?.some((filter) => {
  const field = Object.keys(source.fields).find((field) => source.fields[field] === filter.field)
  return field != null && (row[field] instanceof Date ? `date:${(row[field] as Date).toISOString()}` : `${typeof row[field]}:${String(row[field])}`) !== filter.key
})
export function sourceAlignment(table: DataTable, config: ChartConfig, group: SourceGroup): AlignmentInfo {
  const root = sourceRoot(table)
  const key = JSON.stringify([group.id, config.kind, config.xField, config.sourceMappings, config.facetFilters, [...fieldsFor(config)].sort()])
  const saved = alignments.get(root)?.get(key)
  if (saved) return saved
  const rows = group.table.rows.filter((row) => matchesSourceFilters(group, row, config))
  const mapping = sourceMapping(table, config, group)
  const owner = sourceGroups(table).find((source) => Object.values(source.fields).includes(config.xField)) ?? sourceGroups(table)[0]
  const axis = sourceMapping(table, config, owner).xField
  const keys = rows.map((row) => row[mapping.xField]).filter((value) => value != null).map((value) => alignmentValue(value, group, mapping.xField, owner, axis))
  const unique = new Set(keys.map(keyOf))
  const main = new Set(owner.table.rows.filter((row) => row[axis] != null && matchesSourceFilters(owner, row, config)).map((row) => keyOf(alignmentValue(row[axis], owner, axis, owner, axis))))
  const overlap = [...unique].filter((key) => main.has(key)).length
  const incompatible = !mapping.xField || group.types[mapping.xField] !== owner.types[axis]
  const needed = fieldsFor(config)
  const ambiguousFields = group.table.columns.filter((field) => group.types[field] !== 'number' && field !== mapping.xField && needed.has(group.fields[field])).filter((field) => {
    const values = new Map<string, Set<string>>()
    for (const row of rows) {
      if (row[mapping.xField] == null || row[field] == null) continue
      const key = keyOf(alignmentValue(row[mapping.xField], group, mapping.xField, owner, axis))
      const bucket = values.get(key) ?? new Set<string>()
      bucket.add(keyOf(row[field])); values.set(key, bucket)
      if (bucket.size > 1) return true
    }
    return false
  })
  const frequency = group.table.timeProfiles?.[mapping.xField]?.frequency, mainFrequency = owner.table.timeProfiles?.[axis]?.frequency
  const status = { mapping, duplicates: keys.length - unique.size, overlap, missing: [...main].filter((key) => !unique.has(key)).length, incompatible, ambiguousFields, differentFrequency: Boolean(frequency && mainFrequency && frequency !== mainFrequency), needsAggregation: group.table.columns.some((field) => group.types[field] === 'number' && field !== mapping.xField && needed.has(group.fields[field])) }
  const entries = alignments.get(root) ?? new Map<string, AlignmentInfo>()
  if (entries.size >= 128) entries.delete(entries.keys().next().value!)
  entries.set(key, status); alignments.set(root, entries)
  return status
}

function aggregate(values: DataValue[], operation: SourceMapping['aggregation']): DataValue {
  const numeric = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  if (!numeric.length) { const present = values.filter((value) => value != null); return new Set(present.map(keyOf)).size > 1 ? null : present[0] ?? null }
  if (operation === 'count') return numeric.length
  if (operation === 'sum' || operation === 'average') return numeric.reduce((sum, value) => sum + value, 0) / (operation === 'average' ? numeric.length : 1)
  if (operation === 'min') return numeric.reduce((min, value) => Math.min(min, value), Infinity)
  if (operation === 'max') return numeric.reduce((max, value) => Math.max(max, value), -Infinity)
  return numeric[0]
}

/** Construct a chart-only view; original tables, row order and cell edits stay untouched. */
export function resolveDataSources(table: DataTable, config: Partial<ChartConfig>): DataTable {
  if ((!table.sources?.length && !config.seriesMappings && !config.timeAlignment) || !config.xField) return table
  const root = sourceRoot(table)
  const selected = usedSources(root, config)
  const key = JSON.stringify([config.kind, config.xField, [...fieldsFor(config)].sort(), config.sourceMappings, config.seriesMappings, config.timeAlignment, config.aggregation, config.seriesField, config.facetFilters, config.facetSharedX])
  if (views.get(table)?.key === key) return table
  const saved = cache.get(root)?.get(key)
  if (saved) return saved
  const full = sourceCatalog(root)
  if (selected.length === 1 && selected[0].id === PRIMARY_SOURCE && !config.seriesMappings && (!config.timeAlignment || config.timeAlignment === 'original')) return full
  if (supportsMetricPeriods(config as ChartConfig) && (config.seriesMappings || config.timeAlignment && config.timeAlignment !== 'original')) {
    const result = resolveMetricPeriods(root, config as ChartConfig)
    views.set(result, { root, key })
    const entries = cache.get(root) ?? new Map<string, DataTable>()
    if (entries.size >= 32) entries.delete(entries.keys().next().value!)
    entries.set(key, result); cache.set(root, entries)
    return result
  }
  const needed = fieldsFor(config)
  const independent = config.kind && isDistributionChart(config.kind)
  const axisSource = selected.find((source) => Object.values(source.fields).includes(config.xField!))
  const owner = axisSource ?? selected[0]
  const ownerField = owner && sourceMapping(root, config as ChartConfig, owner).xField
  const axisIsKey = axisSource && axisSource.fields[sourceMapping(root, config as ChartConfig, axisSource).xField] === config.xField
  const categories = new Map<string, { value: DataValue; buckets: Map<string, DataRow[]> }>()
  for (const source of selected) {
    const mapping = sourceMapping(root, config as ChartConfig, source)
    for (const row of source.table.rows) {
      const excluded = !matchesSourceFilters(source, row, config)
      if (excluded && !config.facetSharedX) continue
      const value = alignmentValue(row[mapping.xField] ?? (independent ? source.name : null), source, mapping.xField, owner, ownerField)
      if (value == null) continue
      const key = keyOf(value)
      const category = categories.get(key) ?? { value, buckets: new Map<string, DataRow[]>() }
      if (source.id === owner.id) category.value = value
      categories.set(key, category)
      if (excluded) continue
      const rows = category.buckets.get(source.id) ?? []
      rows.push(row); category.buckets.set(source.id, rows); categories.set(key, category)
    }
  }
  const rows: DataRow[] = []
  const sourceObservations: Record<string, string[]> = {}
  for (const { value, buckets } of categories.values()) {
    if (selected.length === 1 || independent) {
      for (const source of selected) for (const original of buckets.get(source.id) ?? []) {
        const row = Object.fromEntries(Object.entries(source.fields).filter(([, alias]) => needed.has(alias)).map(([field, alias]) => [alias, original[field] ?? null]))
        if (axisIsKey) row[config.xField] = value
        rows.push(row)
      }
      continue
    }
    const row: DataRow = {}
    for (const source of selected) {
      const bucket = buckets.get(source.id) ?? []
      const mapping = sourceMapping(root, config as ChartConfig, source)
      for (const alias of Object.values(source.fields)) if (needed.has(alias) && bucket.length) (sourceObservations[alias] ??= []).push(value instanceof Date ? `date:${value.toISOString()}` : keyOf(value))
      const operation = mapping.aggregation ?? config.aggregation
      for (const [field, alias] of Object.entries(source.fields).filter(([, alias]) => needed.has(alias))) row[alias] = bucket.length > 1 && (!operation || operation === 'none') && source.types[field] === 'number' && field !== mapping.xField ? null : aggregate(bucket.map((row) => row[field] ?? null), operation)
    }
    for (const filter of config.facetFilters ?? []) if (row[filter.field] == null) {
      const source = selected.find((source) => Object.values(source.fields).includes(filter.field))
      const raw = source && Object.keys(source.fields).find((field) => source.fields[field] === filter.field)
      if (source && raw) row[filter.field] = source.table.rows.find((item) => (item[raw] instanceof Date ? `date:${(item[raw] as Date).toISOString()}` : `${typeof item[raw]}:${String(item[raw])}`) === filter.key)?.[raw] ?? null
    }
    if (axisIsKey) row[config.xField] = value
    rows.push(row)
  }
  const result = { ...full, rows, sourceObservations }
  views.set(result, { root, key })
  const entries = cache.get(root) ?? new Map<string, DataTable>()
  if (entries.size >= 32) entries.delete(entries.keys().next().value!)
  entries.set(key, result); cache.set(root, entries)
  return result
}
export type { DataSelection }

function periodStart(value: DataValue, period: ChartConfig['timeAlignment']): DataValue {
  if (!(value instanceof Date) || !period || period === 'original') return value
  const date = new Date(value.getFullYear(), value.getMonth(), value.getDate())
  if (period === 'weekly') date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  if (period === 'monthly') date.setDate(1)
  if (period === 'quarterly') { date.setDate(1); date.setMonth(Math.floor(date.getMonth() / 3) * 3) }
  if (period === 'annual') { date.setDate(1); date.setMonth(0) }
  return date
}
function resolveMetricPeriods(table: DataTable, config: ChartConfig): DataTable {
  const groups = sourceGroups(table), needed = fieldsFor(config)
  const owner = groups.find((group) => Object.values(group.fields).includes(config.xField)) ?? groups[0]
  const axis = sourceMapping(table, config, owner).xField
  const categories = new Map<string, DataValue>()
  const metrics: Array<{ alias: string; buckets: Map<string, DataValue[]>; operation: SourceMapping['aggregation'] }> = []
  const sourceObservations: Record<string, string[]> = {}
  for (const group of groups) for (const [field, alias] of Object.entries(group.fields)) {
    if (!needed.has(alias) || alias === config.xField || group.types[field] !== 'number') continue
    const mapping = metricMapping(table, config, group, alias), buckets = new Map<string, DataValue[]>()
    const observations: string[] = []
    for (const row of group.table.rows) {
      if (!matchesSourceFilters(group, row, config) && !config.facetSharedX) continue
      const value = periodStart(alignmentValue(row[mapping.xField], group, mapping.xField, owner, axis), config.timeAlignment)
      if (value == null || group.types[mapping.xField] !== owner.types[axis]) continue
      const key = keyOf(value); categories.set(key, value)
      if (!matchesSourceFilters(group, row, config)) continue
      const values = buckets.get(key) ?? []; values.push(row[field] ?? null); buckets.set(key, values)
      observations.push(value instanceof Date ? `date:${value.toISOString()}` : key)
    }
    sourceObservations[alias] = observations
    metrics.push({ alias, buckets, operation: mapping.aggregation ?? (config.timeAlignment && config.timeAlignment !== 'original' ? 'average' : config.aggregation) })
  }
  const rows = [...categories].map(([key, value]) => {
    const row: DataRow = { [config.xField]: value }
    for (const metric of metrics) {
      const values = metric.buckets.get(key) ?? []
      row[metric.alias] = values.length > 1 && (!metric.operation || metric.operation === 'none') ? null : aggregate(values, metric.operation)
    }
    for (const filter of config.facetFilters ?? []) {
      const group = groups.find((group) => Object.values(group.fields).includes(filter.field))
      const field = group && Object.keys(group.fields).find((field) => group.fields[field] === filter.field)
      const original = group && field && group.table.rows.find((row) => matchesSourceFilters(group, row, config))
      if (original && field) row[filter.field] = original[field]
    }
    return row
  })
  const full = sourceCatalog(table)
  const timeProfiles = { ...full.timeProfiles }
  if (config.timeAlignment && config.timeAlignment !== 'original') timeProfiles[config.xField] = { frequency: config.timeAlignment, label: config.timeAlignment, confidence: 100, source: 'intervals' }
  return { ...full, rows, sourceObservations, timeProfiles }
}

/** Source visibility belongs to a panel; legacy panels retain only sources already in use. */
export function panelSourceIds(table: DataTable, config: ChartConfig): string[] {
  const groups = sourceGroups(table)
  if (groups.length === 1) return [groups[0].id]
  if (config.dataSourceIds) return config.dataSourceIds.filter((id) => groups.some((group) => group.id === id))
  const fields = fieldsFor(config)
  if (isDistributionChart(config.kind)) fields.delete(config.xField)
  config.preferredDataSelection?.yFields.forEach((field) => fields.add(field))
  return groups.filter((group) => Object.values(group.fields).some((field) => fields.has(field))).map((group) => group.id)
}
export function panelSourceColumns(table: DataTable, config: ChartConfig): string[] {
  const ids = new Set(panelSourceIds(table, config))
  return sourceGroups(table).filter((group) => ids.has(group.id)).flatMap((group) => Object.values(group.fields))
}
export function selectPanelSources(table: DataTable, config: ChartConfig, ids: string[]): ChartConfig {
  const selected = new Set(ids)
  const groups = sourceGroups(table).filter((group) => selected.has(group.id))
  const fields = new Set(groups.flatMap((group) => Object.values(group.fields)))
  const next = { ...config, dataSourceIds: groups.map((group) => group.id), yFields: config.yFields.filter((field) => fields.has(field)), preferredDataSelection: config.preferredDataSelection && {
    ...config.preferredDataSelection,
    xField: fields.has(config.preferredDataSelection.xField) ? config.preferredDataSelection.xField : '',
    yFields: config.preferredDataSelection.yFields.filter((field) => fields.has(field)),
    seriesField: fields.has(config.preferredDataSelection.seriesField) ? config.preferredDataSelection.seriesField : '',
  } }
  const roles = ['xField', 'yField', 'seriesField', 'scatterSizeField', 'scatterColorField', 'scatterLabelField', 'scatterOrderField', 'sankeyTargetField', 'heatmapYField', 'treemapSubcategoryField', 'distributionGroupField', 'distributionLabelField', 'rangeLowerField', 'rangeUpperField', 'dumbbellStartField', 'dumbbellEndField', 'waterfallGroupField', 'marimekkoWidthField'] as const
  for (const role of roles) if (next[role] && !fields.has(next[role]!)) Object.assign(next, { [role]: '' })
  if (next.preferredDataSelection && !next.preferredDataSelection.yFields.length) next.preferredDataSelection = undefined
  next.yField = next.yFields[0] ?? ''
  if (!next.xField && groups[0]) {
    const group = groups[0], saved = next.sourceMappings?.[group.id]?.xField
    const column = saved && group.fields[saved] ? saved : group.table.columns.find((field) => group.types[field] === 'date') ?? group.table.columns.find((field) => group.types[field] !== 'number') ?? group.table.columns[0]
    next.xField = group.fields[column] ?? ''
  }
  if (config.xAxisTitle === config.xField) next.xAxisTitle = next.xField
  if (config.yAxisTitle === config.yField) next.yAxisTitle = next.yField
  next.butterflyLeftFields = config.butterflyLeftFields?.filter((field) => fields.has(field))
  next.butterflyRightFields = config.butterflyRightFields?.filter((field) => fields.has(field))
  next.intervalGroups = config.intervalGroups?.filter((group) => [group.main, group.lower, group.upper].every((field) => fields.has(field)))
  next.facetFilters = config.facetFilters?.filter((filter) => fields.has(filter.field))
  if (config.colorEncoding?.field && !fields.has(config.colorEncoding.field)) next.colorEncoding = undefined
  return next
}
