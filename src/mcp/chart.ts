import { z } from 'zod'
import { isDistributionChart, isScatterChart } from '../core/chartKinds'
import { getChartPlugin } from '../core/chartRegistry'
import { slopePositionKey } from '../core/chartScale'
import type { ChartConfig, ColumnType, DataTable } from '../core/types'
import { resolveCalendarLayout } from '../features/chart-types/heatmap/calendar'
import { bindRoles, rolesInput, tableInput, type TableInput } from './roles'
import { convertColumn } from '../core/dataProfile'
import { isPeriodColumnName, resemblesAnnualColumn } from '../core/normalization'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { createKinds, validateSettings } from './settings'
import { serializeProject, validateProject } from '../features/projects/project'

export const chartInput = {
  title: z.string().trim().min(1).max(120).describe('Chart title and project name'),
  kind: createKinds.describe('Chart type'),
  table: tableInput.optional().describe('Typed columns and positional rows. Use with roles instead of xLabel, yLabel(s), xFormat and rows. Dates use YYYY-MM-DD.'),
  roles: rolesInput.optional().describe('Column names by role. Call list_chart_types with kind for required roles and an example.'),
  xLabel: z.string().trim().min(1).max(100).optional().describe('Name of the category or horizontal axis column'),
  yLabel: z.string().trim().min(1).max(100).optional().describe('Single-series column name; use only with row.y'),
  yLabels: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional().describe('Multi-series column names in the same order as each row.values array'),
  source: z.string().trim().min(1).max(2000).optional().describe('Short visible source attribution; do not include a long URL unless explicitly requested'),
  xFormat: z.enum(['auto', 'year', 'date', 'number', 'text']).optional().describe('Data format for X: year for annual observations, date for dates, number for quantitative data, text for categories; defaults to auto'),
  xStep: z.number().int().min(1).max(1000).optional().describe('Show every Nth X label; for annual data this is every Nth observation'),
  ySuffix: z.string().max(30).optional().describe('Suffix displayed on Y-axis labels, e.g. % for values already expressed as percentages'),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(20).optional().describe('Distinct series colors as hex codes'),
  settings: z.record(z.string(), z.unknown()).optional().describe('Optional editor chart setting keys and values from get_chart_settings; cannot change data bindings or chart type'),
  rows: z.array(z.object({ x: z.union([z.string().max(200), z.number().finite()]), y: z.number().finite().nullable().optional(), values: z.array(z.number().finite().nullable()).max(20).optional() })).min(1).max(1000).optional().describe('Observations in display order: use y for one series, or values for multiple series; null means missing'),
}

export type ChartInput = z.infer<z.ZodObject<typeof chartInput>>

export function normalizeInput(input: ChartInput) {
  if (input.table || input.roles) {
    if (!input.roles || !input.table || input.rows || input.xLabel || input.yLabels || input.yLabel || input.xFormat) {
      throw Error('Use table and roles together, without rows, xLabel, yLabel(s) or xFormat')
    }
    return { data: input.table, roles: input.roles }
  }
  const { rows, xLabel, yLabels, yLabel } = input
  if (!rows || !xLabel || Boolean(yLabels) === Boolean(yLabel)) throw Error('Provide table + roles or rows + xLabel + exactly one of yLabel, yLabels')
  const labels = yLabels ?? [yLabel!]
  if (rows.some(row => typeof row.x !== typeof rows[0].x)) throw Error('All x values must have the same type')
  if (rows.some(row => yLabels ? !row.values || row.values.length !== labels.length || row.y !== undefined : row.y === undefined || row.values !== undefined)) throw Error('Each row must contain one value per series')
  const numeric = typeof rows[0].x === 'number'
  const year = isPeriodColumnName(xLabel) && resemblesAnnualColumn(rows.map(row => row.x))
  const type = input.xFormat && input.xFormat !== 'auto' ? input.xFormat : year && input.kind !== 'scatter' ? 'year' : numeric ? 'number' : 'text'
  const data = tableInput.parse({
    columns: [{ name: xLabel, type }, ...labels.map(name => ({ name, type: 'number' }))],
    rows: rows.map(row => [row.x, ...(row.values ?? [row.y])]),
  })
  return { data, roles: { x: xLabel, y: labels } }
}

function readTable(name: string, data: TableInput) {
  const columns = data.columns.map(c => c.name)
  if (new Set(columns).size !== columns.length) throw Error('Column names must be different')
  let table: DataTable = { name, columns, rows: data.rows.map((row, i) => {
    if (row.length !== columns.length) throw Error('Row ' + (i + 1) + ': expected ' + columns.length + ' cells')
    return Object.fromEntries(columns.map((key, j) => [key, row[j]]))
  }) }
  const types: Record<string, ColumnType> = {}
  for (const { name, type } of data.columns) {
    types[name] = type === 'year' ? 'text' : type
    const invalid = table.rows.findIndex(row => {
      const value = row[name]
      if (value == null) return false
      if (type === 'year') return !/^\d{4}$/.test(String(value))
      if (type === 'date') return typeof value !== 'string'
      return type !== 'text' && typeof value !== type
    })
    if (invalid >= 0) throw Error(name + ', row ' + (invalid + 1) + ': expected ' + type)
    if (type === 'date' || type === 'year' || (type === 'text' && table.rows.some(row => row[name] != null && typeof row[name] !== 'string'))) {
      table = convertColumn(table, name, types[name])
      if (type === 'date' && table.rows.some(row => row[name] != null && !(row[name] instanceof Date))) throw Error('Invalid date in ' + name)
    }
  }
  return { table, types }
}

export function createChartFile(input: ChartInput): string {
  const { data, roles } = normalizeInput(input)
  const { table, types } = readTable(input.title, data)
  const plugin = getChartPlugin(input.kind)
  validateSettings(input.settings ?? {}, input.kind)
  const settings = input.settings as Partial<ChartConfig> | undefined
  const { config: binding, measures, xField } = bindRoles(input.kind, roles, data, settings?.seriesStyles ?? {})
  for (const field of measures) {
    if (!table.rows.some(row => typeof row[field] === 'number' && (isDistributionChart(input.kind) || row[xField] != null))) {
      throw Error('No usable observations in ' + field)
    }
  }
  for (const name of [settings?.colorEncoding?.field, settings?.lineInset?.xField]) {
    if (name && !table.columns.includes(name)) throw Error('Unknown column in settings: ' + name)
  }
  const categoryLanes = roles.group && (input.kind === 'raincloud' || input.kind === 'ridgeline')
  const year = data.columns.find(c => c.name === xField)?.type === 'year'
  const multiple = measures.length > 1 || Boolean(roles.series || roles.color || roles.group)
  const colors = input.colors ?? (multiple ? ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#7A5A00', '#332288', '#44AA99', '#AA4499'] : undefined)
  const config: ChartConfig = {
    ...createDefaultChartConfig(), ...plugin.defaultConfig, kind: input.kind, title: input.title,
    showSubtitle: false, showNote: false, source: input.source ?? '', showSource: Boolean(input.source),
    showLegend: plugin.defaultConfig.showLegend ?? (multiple && !categoryLanes && plugin.capabilities.guides.includes('legend')),
    ...(categoryLanes && { distributionLayoutMode: 'categories' }),
    ...(roles.label && isScatterChart(input.kind) && { scatterShowLabels: true }),
    ...(roles.label && isDistributionChart(input.kind) && { distributionShowLabels: true }),
    ...(year || input.xStep ? { xAxisStep: input.xStep ?? Math.max(1, Math.ceil(table.rows.length / 6)), xAxisLabelRotate: 0 } : {}),
    ...(input.ySuffix !== undefined ? { numberSuffix: input.ySuffix } : {}),
    ...(colors ? { palette: colors, color: colors[0], paletteName: 'custom' } : {}),
    ...settings, ...binding,
  }
  if (config.kind === 'indexed-line' || config.kind === 'slope') {
    const positions = [...new Set(table.rows.filter(row => row[xField] != null).map(row => slopePositionKey(row[xField])))]
    if (config.kind === 'indexed-line') config.indexBaseXValue ??= positions[0]
    else {
      if (positions.length < 2) throw Error('slope requires two distinct X positions')
      config.slopeXValues ??= [positions[0], positions.at(-1)!]
      if (new Set(config.slopeXValues).size !== 2 || config.slopeXValues.length !== 2 || config.slopeXValues.some(p => !positions.includes(p))) throw Error('Invalid slopeXValues')
    }
  }
  if (config.kind === 'calendar-heatmap') config.calendarHeatmapLayout = resolveCalendarLayout(table, xField, measures[0], config.calendarHeatmapLayout)
  const project = validateProject({
    format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), name: input.title,
    table, types, config, step: 'design', multiplesMode: false,
  })
  const validation = plugin.validate(project.table, project.config)
  if (!validation.ok) throw Error(validation.errors.map(e => e.field + ': ' + e.message).join(' '))
  return serializeProject(project)
}
