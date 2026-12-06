import { z } from 'zod'
import { convertColumn } from '../core/dataProfile'
import { isPeriodColumnName, resemblesAnnualColumn } from '../core/normalization'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { chartConfigSettingKeys, serializeProject, validateProject } from '../features/projects/project'

export const chartInput = {
  title: z.string().trim().min(1).max(120).describe('Chart title and project name'),
  kind: z.enum(['bar', 'horizontal-bar', 'line', 'area', 'scatter']).describe('Chart type'),
  xLabel: z.string().trim().min(1).max(100).describe('Name of the category or horizontal axis column'),
  yLabel: z.string().trim().min(1).max(100).optional().describe('Single-series column name; use only with row.y'),
  yLabels: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional().describe('Multi-series column names in the same order as each row.values array'),
  source: z.string().trim().min(1).max(2000).optional().describe('Short visible source attribution; do not include a long URL unless explicitly requested'),
  xFormat: z.enum(['auto', 'year', 'date', 'number', 'text']).optional().describe('Data format for X: year for annual observations, date for dates, number for quantitative data, text for categories; defaults to auto'),
  xStep: z.number().int().min(1).max(1000).optional().describe('Show every Nth X label; for annual data this is every Nth observation'),
  ySuffix: z.string().max(30).optional().describe('Suffix displayed on Y-axis labels, e.g. % for values already expressed as percentages'),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(20).optional().describe('Distinct series colors as hex codes'),
  settings: z.record(z.string(), z.unknown()).optional().describe('Optional editor chart setting keys and values from get_chart_settings; cannot change data bindings or chart type'),
  rows: z.array(z.object({ x: z.union([z.string().max(200), z.number().finite()]), y: z.number().finite().nullable().optional(), values: z.array(z.number().finite().nullable()).max(20).optional() })).min(1).max(1000).describe('Observations in display order: use y for one series, or values for multiple series; null means missing'),
}

type ChartInput = z.infer<z.ZodObject<typeof chartInput>>

export function createChartFile(input: ChartInput): string {
  const labels = input.yLabels ?? (input.yLabel ? [input.yLabel] : [])
  if (!labels.length || (input.yLabels && input.yLabel)) throw new Error('Provide yLabels or yLabel')
  if (new Set([input.xLabel, ...labels]).size !== labels.length + 1) throw new Error('Column names must be different')
  if (input.kind === 'scatter' && input.rows.some(row => typeof row.x !== 'number')) throw new Error('Scatter charts require numeric x values')
  if (input.rows.some(row => typeof row.x !== typeof input.rows[0].x)) throw new Error('All x values must have the same type')
  if (input.rows.some(row => input.yLabels ? !row.values || row.values.length !== labels.length || row.y !== undefined : row.y === undefined || row.values !== undefined)) throw new Error('Each row must contain one value per series')
  const inferredYear = input.xFormat == null || input.xFormat === 'auto' ? isPeriodColumnName(input.xLabel) && resemblesAnnualColumn(input.rows.map(row => row.x)) : false
  const format = inferredYear ? 'year' : input.xFormat ?? 'auto'
  const baseTable = { name: input.title, columns: [input.xLabel, ...labels], rows: input.rows.map(row => Object.fromEntries([[input.xLabel, row.x], ...labels.map((label, i) => [label, input.yLabels ? row.values![i] : row.y!])])) }
  const type = format === 'date' ? 'date' : format === 'text' || format === 'year' ? 'text' : format === 'number' ? 'number' : typeof input.rows[0].x === 'number' ? 'number' : 'text'
  if (format === 'year' && input.rows.some(row => !/^\d{4}$/.test(String(row.x)))) throw new Error('Year values must be four-digit years')
  if (format === 'number' && input.rows.some(row => typeof row.x !== 'number')) throw new Error('Numeric X values must be numbers')
  const table = type === 'date' || format === 'text' || format === 'year' ? convertColumn(baseTable, input.xLabel, type) : baseTable
  if (type === 'date' && table.rows.some(row => !(row[input.xLabel] instanceof Date))) throw new Error('Unable to parse all X dates')
  const types = Object.fromEntries([[input.xLabel, type], ...labels.map(label => [label, 'number'])]) as Record<string, 'text' | 'number' | 'date'>
  const selection = { xField: input.xLabel, yFields: labels, seriesField: '' }
  const defaults = createDefaultChartConfig()
  const protectedKeys = new Set(['kind', 'xField', 'yField', 'yFields', 'seriesField', 'preferredDataSelection', 'title', 'source'])
  for (const key of Object.keys(input.settings ?? {})) if (!chartConfigSettingKeys.includes(key) || protectedKeys.has(key)) throw new Error(`Unsupported or protected chart setting: ${key}`)
  const colors = input.colors ?? (labels.length > 1 ? ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#7A5A00', '#332288', '#44AA99', '#AA4499'] : undefined)
  const project = {
    format: 'viiiz-project' as const, version: 1 as const, updatedAt: new Date().toISOString(), name: input.title,
    table, types,
    config: { ...defaults, ...selection, yField: labels[0], preferredDataSelection: selection, kind: input.kind, title: input.title, showSubtitle: false, showNote: false, ...(input.source ? { source: input.source, showSource: true } : { showSource: false }), showLegend: labels.length > 1,
      ...(format === 'year' ? { xAxisStep: input.xStep ?? Math.max(1, Math.ceil(input.rows.length / 6)), xAxisLabelRotate: 0 as const } : input.xStep ? { xAxisStep: input.xStep, xAxisLabelRotate: 0 as const } : {}),
      ...(input.ySuffix !== undefined ? { numberSuffix: input.ySuffix } : {}), ...(colors ? { palette: colors, color: colors[0], paletteName: 'custom' } : {}), ...input.settings,
    },
    step: 'design' as const, multiplesMode: false,
  }
  return serializeProject(validateProject(project))
}
