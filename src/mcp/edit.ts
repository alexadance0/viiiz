import { z } from 'zod'
import { chartInput, normalizeInput, type ChartInput } from './chart'
import { tableInput } from './roles'

export const changes = z.strictObject({
  title: chartInput.title.optional(), titleHighlights: chartInput.titleHighlights, subtitleHighlights: chartInput.subtitleHighlights,
  noteHighlights: chartInput.noteHighlights, sourceHighlights: chartInput.sourceHighlights,
  source: chartInput.source.unwrap().or(z.literal('')).optional().describe('Empty string removes the source'),
  kind: chartInput.kind.optional(),
  exampleId: chartInput.exampleId,
  emphasis: chartInput.emphasis, period: chartInput.period,
  elements: chartInput.elements, callouts: chartInput.callouts, composition: chartInput.composition,
  colors: chartInput.colors,
  xStep: chartInput.xStep,
  ySuffix: chartInput.ySuffix,
  settings: chartInput.settings,
  resetSettings: z.array(z.string().min(1)).max(400).optional().describe('Remove named overrides before applying settings'),
  table: chartInput.table.describe('Replace the entire table only if requested. Otherwise use cells.'),
  roles: chartInput.roles,
  cells: z.array(z.strictObject({
    row: z.number().int().min(1).max(1000).describe('One-based data row, excluding header'),
    column: z.string().min(1).max(100), value: tableInput.shape.rows.element.element,
  })).min(1).max(1000).optional(),
}).refine(value => Object.keys(value).length > 0, 'Specify changes')

function mergeSettings(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const result = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) throw Error('Reserved settings key')
    const old = result[key]
    result[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? mergeSettings(old && typeof old === 'object' && !Array.isArray(old) ? old as Record<string, unknown> : {}, value as Record<string, unknown>)
      : value
  }
  return result
}

export function applyChanges(input: ChartInput, patch: z.infer<typeof changes>): ChartInput {
  const { data, roles } = normalizeInput(input)
  const { cells, resetSettings, settings, ...fields } = patch
  if (cells && fields.table) throw Error('Use either cells or table')
  const table = fields.table ?? structuredClone(data)
  for (const { row, column, value } of cells ?? []) {
    const index = table.columns.findIndex(c => c.name === column)
    if (!table.rows[row - 1] || index < 0) throw Error('Unknown cell: ' + column + ', row ' + row)
    table.rows[row - 1][index] = value
  }
  const overrides = { ...input.settings }
  for (const key of resetSettings ?? []) delete overrides[key]
  if (fields.colors) {
    delete overrides.palette
    delete overrides.color
    delete overrides.paletteName
  }
  if (fields.ySuffix !== undefined) delete overrides.numberSuffix
  if (fields.xStep !== undefined) delete overrides.xAxisStep
  if (fields.source !== undefined) delete overrides.showSource
  return z.strictObject(chartInput).parse({
    exampleId: patch.kind && patch.kind !== input.kind ? null : input.exampleId,
    sourceHighlights: fields.source !== undefined && fields.source !== input.source ? undefined : input.sourceHighlights,
    subtitleHighlights: settings?.subtitle !== undefined || resetSettings?.includes('subtitle') ? undefined : input.subtitleHighlights,
    noteHighlights: settings?.note !== undefined || resetSettings?.includes('note') ? undefined : input.noteHighlights,
    emphasis: input.emphasis, period: input.period,
    elements: input.elements, callouts: input.callouts, composition: input.composition,
    titleHighlights: patch.title && patch.title !== input.title ? undefined : input.titleHighlights,
    title: input.title, kind: input.kind, colors: input.colors,
    xStep: input.xStep, ySuffix: input.ySuffix, roles, ...fields, table,
    source: fields.source === '' ? undefined : fields.source ?? input.source,
    settings: mergeSettings(overrides, settings ?? {}),
  })
}
