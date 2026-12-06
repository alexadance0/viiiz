import { z } from 'zod'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { serializeProject, validateProject } from '../features/projects/project'

export const chartInput = {
  title: z.string().trim().min(1).max(120).describe('Chart title and project name'),
  kind: z.enum(['bar', 'horizontal-bar', 'line', 'area', 'scatter']).describe('Chart type'),
  xLabel: z.string().trim().min(1).max(100).describe('Name of the category or horizontal axis column'),
  yLabel: z.string().trim().min(1).max(100).optional().describe('Single-series column name; use only with row.y'),
  yLabels: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional().describe('Multi-series column names in the same order as each row.values array'),
  source: z.string().trim().min(1).max(2000).optional().describe('Visible source attribution, including URL when appropriate'),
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
  const types = Object.fromEntries([[input.xLabel, typeof input.rows[0].x === 'number' ? 'number' : 'text'], ...labels.map(label => [label, 'number'])]) as Record<string, 'text' | 'number'>
  const selection = { xField: input.xLabel, yFields: labels, seriesField: '' }
  const project = {
    format: 'viiiz-project' as const, version: 1 as const, updatedAt: new Date().toISOString(), name: input.title,
    table: { name: input.title, columns: [input.xLabel, ...labels], rows: input.rows.map(row => Object.fromEntries([[input.xLabel, row.x], ...labels.map((label, i) => [label, input.yLabels ? row.values![i] : row.y!])])) },
    types,
    config: { ...createDefaultChartConfig(), ...selection, yField: labels[0], preferredDataSelection: selection, kind: input.kind, title: input.title, showSubtitle: false, showNote: false, ...(input.source ? { source: input.source, showSource: true } : { showSource: false }), showLegend: labels.length > 1 },
    step: 'design' as const, multiplesMode: false,
  }
  return serializeProject(validateProject(project))
}
