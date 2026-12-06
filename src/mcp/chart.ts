import { z } from 'zod'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { serializeProject, validateProject } from '../features/projects/project'

export const chartInput = {
  title: z.string().trim().min(1).max(120).describe('Chart title and project name'),
  kind: z.enum(['bar', 'horizontal-bar', 'line', 'area', 'scatter']).describe('Chart type'),
  xLabel: z.string().trim().min(1).max(100).describe('Name of the category or horizontal axis column'),
  yLabel: z.string().trim().min(1).max(100).describe('Name of the numeric value column'),
  rows: z.array(z.object({ x: z.union([z.string().max(200), z.number().finite()]), y: z.number().finite() })).min(1).max(1000).describe('Observations in display order; y must be numeric'),
}

type ChartInput = z.infer<z.ZodObject<typeof chartInput>>

export function createChartFile(input: ChartInput): string {
  if (input.xLabel === input.yLabel) throw new Error('Column names must be different')
  if (input.kind === 'scatter' && input.rows.some(row => typeof row.x !== 'number')) throw new Error('Scatter charts require numeric x values')
  if (input.rows.some(row => typeof row.x !== typeof input.rows[0].x)) throw new Error('All x values must have the same type')
  const types = { [input.xLabel]: typeof input.rows[0].x === 'number' ? 'number' as const : 'text' as const, [input.yLabel]: 'number' as const }
  const selection = { xField: input.xLabel, yFields: [input.yLabel], seriesField: '' }
  const project = {
    format: 'viiiz-project' as const, version: 1 as const, updatedAt: new Date().toISOString(), name: input.title,
    table: { name: input.title, columns: [input.xLabel, input.yLabel], rows: input.rows.map(row => ({ [input.xLabel]: row.x, [input.yLabel]: row.y })) },
    types,
    config: { ...createDefaultChartConfig(), ...selection, yField: input.yLabel, preferredDataSelection: selection, kind: input.kind, title: input.title, showSubtitle: false, showNote: false, showSource: false },
    step: 'design' as const, multiplesMode: false,
  }
  return serializeProject(validateProject(project))
}
