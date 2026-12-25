import { applyEditorial } from './editorial'
import { highlights, styledText } from './accents'
import { z } from 'zod'
import { axisDefaults, gridDefaults, isBarChart, isPointComparisonChart, isDistributionChart, isScatterChart } from '../core/chartKinds'
import { getChartPlugin } from '../core/chartRegistry'
import { slopePositionKey } from '../core/chartScale'
import type { ChartConfig } from '../core/types'
import { resolveCalendarLayout } from '../features/chart-types/heatmap/calendar'
import { bindRoles, rolesInput, tableInput } from './roles'
import { readTable } from './formats'
import { addDetails, elements, callouts, composition } from './details'
import { highlight, emphasis } from './guidance'
import { autoDesign } from './design'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { createKinds, validateSettings } from './settings'
import { examples } from './library/catalog'
import { serializeProject, validateProject } from '../features/projects/project'

const measure = z.union([z.number().finite(), z.string().trim().min(1).max(100)]).nullable()

export const chartInput = {
  exampleId: z.string().min(1).max(64).nullable().optional().describe('Matching kind from search_examples. Applies palette and basic styling only. Supply your own emphasis, composition, roles and annotations. Null clears the reference.'),
  elements, callouts, composition, emphasis,
  titleHighlights: highlights, subtitleHighlights: highlights, noteHighlights: highlights,
  autoAccents:z.boolean().optional().describe('Default true. Set false for a neutral chart, no accents, or faithful reproduction. Manual choices win.'),

  period: z.strictObject({mode:z.enum(['band','line']).optional().describe('For a verified event use line with identical from and to at an observed date. For a known duration use band. Always label the event.'),opacity:z.number().min(0).max(1).optional(),from:z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/),to:z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/),label:z.string().max(100).optional(),color:z.string().regex(/^#[0-9a-f]{6}$/i).optional()}).nullable().optional().describe('Shade an inclusive date range on a time line, dual-axis or vertical bar chart, e.g. 2020 through 2022. Specify actual observed dates or years. Never guess event bounds.'),
  title: z.string().trim().min(1).max(120).describe('Write a natural headline stating the supported finding or subject. No bullet or middle-dot separators. Preserve verbatim user wording.'),
  kind: createKinds.describe('Chart type'),
  table: tableInput.optional().describe('Typed columns and positional rows. Use with roles instead of xLabel, yLabel(s), xFormat and rows. Use auto for dates and localized numbers. Use text only for literal categories.'),
  roles: rolesInput.optional().describe('Column names by role. Call list_chart_types with kind for required roles and an example.'),
  xLabel: z.string().trim().min(1).max(100).optional().describe('Name of the category or horizontal axis column'),
  yLabel: z.string().trim().min(1).max(100).optional().describe('Single-series column name; use only with row.y'),
  yLabels: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional().describe('Multi-series column names in the same order as each row.values array'),
  source: z.string().trim().min(1).max(2000).optional().describe('Short visible source attribution; do not include a long URL unless explicitly requested'),
  xFormat: z.enum(['auto', 'year', 'date', 'number', 'text']).optional().describe('Data format for X: year for annual observations, date for dates, number for quantitative data, text for categories; defaults to auto'),
  xStep: z.number().int().min(1).max(1000).optional().describe('Calendar step on dates (years for annual series), otherwise every Nth label. Omit for automatic spacing'),
  ySuffix: z.string().max(30).optional().describe('Suffix displayed on Y-axis labels, e.g. % for values already expressed as percentages'),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(20).optional().describe('Distinct series colors as hex codes'),
  settings: z.record(z.string(), z.unknown()).optional().describe('Optional editor chart setting keys and values from get_chart_settings; cannot change data bindings or chart type'),
  rows: z.array(z.object({ x: z.union([z.string().max(200), z.number().finite()]), y: measure.optional(), values: z.array(measure).max(20).optional() })).min(1).max(1000).optional().describe('Observations in display order: use y for one series, or values for multiple series; null means missing'),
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
  if (rows.some(row => typeof row.x !== typeof rows[0].x) && !rows.every(row => /^[1-9]\d{3}$/.test(String(row.x).trim()))) throw Error('All x values must have the same type')
  if (rows.some(row => yLabels ? !row.values || row.values.length !== labels.length || row.y !== undefined : row.y === undefined || row.values !== undefined)) throw Error('Each row must contain one value per series')
  const type = input.xFormat ?? 'auto'
  const data = tableInput.parse({
    columns: [{ name: xLabel, type }, ...labels.map(name => ({ name, type: 'number' }))],
    rows: rows.map(row => [row.x, ...(row.values ?? [row.y])]),
  })
  return { data, roles: { x: xLabel, y: labels } }
}

function buildChart(input: ChartInput) {
  if (input.exampleId) {
    const ref = examples.find(item => item.id === input.exampleId)?.input
    if (!ref || ref.kind !== input.kind) throw Error('Choose an example with the same kind or clear exampleId')
    const transferable = ['showZeroLine', 'showDirectLabels', 'showValues', 'heatmapScaleMode', 'heatmapLowColor', 'heatmapHighColor']
    const style = Object.entries(ref.settings ?? {}).filter(([key]) => transferable.includes(key))
    input = { ...input, colors: input.colors ?? ref.colors, settings: { ...Object.fromEntries(style), ...input.settings } }
  }
  const { data, roles } = normalizeInput(input)
  const { table, types, units } = readTable(input.title, data, roles.x)
  const typed = { ...data, columns: data.columns.map(c => ({ name: c.name, type: types[c.name] })) }
  const plugin = getChartPlugin(input.kind)
  validateSettings(input.settings ?? {}, input.kind)
  const settings = input.settings as Partial<ChartConfig> | undefined
  const { config: binding, measures, xField } = bindRoles(input.kind, roles, typed, settings?.seriesStyles ?? {})
  for (const field of measures) {
    if (!table.rows.some(row => typeof row[field] === 'number' && (isDistributionChart(input.kind) || row[xField] != null))) {
      throw Error('No usable observations in ' + field)
    }
  }
  for (const name of [settings?.colorEncoding?.field, settings?.lineInset?.xField]) {
    if (name && !table.columns.includes(name)) throw Error('Unknown column in settings: ' + name)
  }
  const categoryLanes = roles.group && (input.kind === 'raincloud' || input.kind === 'ridgeline')
  const multiple = measures.length > 1 || Boolean(roles.series || roles.color || roles.group)
  const colors = input.colors
  const suffixes = new Set(measures.map(field => units.get(field) ?? ''))
  const unit = suffixes.size === 1 ? units.get(measures[0]) : undefined
  const suffix = input.kind==='indexed-line' ? '' : input.ySuffix ?? (unit && (unit === '%' || unit === '‰' ? unit : ' ' + unit))
  const base: ChartConfig = {
    ...createDefaultChartConfig(), ...plugin.defaultConfig, kind: input.kind, title: input.title,
    showSubtitle: false, showNote: false, source: input.source ? 'Источник: ' + input.source.replace(/^(?:(?:источники?|sources?)\s*:\s*)+/i, '') : '', showSource: Boolean(input.source),
    showLegend: plugin.defaultConfig.showLegend ?? (multiple && !categoryLanes && plugin.capabilities.guides.includes('legend')),
    ...(categoryLanes && { distributionLayoutMode: 'categories' }),
    ...(roles.label && isScatterChart(input.kind) && { scatterShowLabels: true }),
    ...(roles.label && isDistributionChart(input.kind) && { distributionShowLabels: true }),
    ...binding,
  }
  const orientation = { ...base, ...settings, kind: input.kind }
  const axes = axisDefaults(orientation, types[xField])
  const oriented = isBarChart(input.kind) || isPointComparisonChart(input.kind) || isDistributionChart(input.kind)
  const design = autoDesign(table, { ...base, numberSuffix: suffix ?? base.numberSuffix }, measures, multiple, settings, !!input.composition)
  const config: ChartConfig = {
    ...base,
    ...(oriented ? { ...axes, ...gridDefaults(orientation) } : { showXTicks: axes.showXTicks }),
    ...design,
    ...(input.xStep ? { xAxisStep: input.xStep, xAxisLabelRotate: 0 } : {}),
    ...(suffix !== undefined ? { numberSuffix: suffix } : {}),
    ...(colors ? { palette: colors, color: colors[0], paletteName: 'custom' } : {}),
    ...settings, ...binding,
    ...(design.seriesStyles && { seriesStyles: { ...settings?.seriesStyles, ...design.seriesStyles } }),
  }
  if (config.kind === 'indexed-line' || config.kind === 'slope') {
    const positions = [...new Set(table.rows.filter(row => row[xField] != null).map(row => slopePositionKey(row[xField])))]
    if (config.kind === 'indexed-line') {
      const dates=table.rows.map(row=>row[xField]).filter((v):v is Date=>v instanceof Date)
      config.indexBaseXValue ??= dates.length
        ? slopePositionKey(dates.reduce((a,b)=>a<b?a:b))
        : positions[0]
    } else {
      if (positions.length < 2) throw Error('slope requires two distinct X positions')
      config.slopeXValues ??= [positions[0], positions.at(-1)!]
      if (new Set(config.slopeXValues).size !== 2 || config.slopeXValues.length !== 2 || config.slopeXValues.some(p => !positions.includes(p))) throw Error('Invalid slopeXValues')
    }
  }
  if (config.kind === 'calendar-heatmap') config.calendarHeatmapLayout = resolveCalendarLayout(table, xField, measures[0], config.calendarHeatmapLayout)
  config.elementStyles = { ...config.elementStyles }
  config.titleHtml = styledText(config.title, input.titleHighlights)
  if (settings?.subtitle && settings.showSubtitle == null) config.showSubtitle = true
  if (settings?.note && settings.showNote == null) config.showNote = true
  if (input.subtitleHighlights) config.subtitleHtml = styledText(config.subtitle,input.subtitleHighlights)
  if (input.noteHighlights) config.noteHtml = styledText(config.note,input.noteHighlights)
  config.annotations = [...config.annotations]
  config.decorations = [...(config.decorations ?? [])]
  const ranked = input.emphasis ? highlight(config, table, input.emphasis, settings?.canvasWidth != null, settings?.seriesStyles) : []
  if (settings?.showLegend != null) config.showLegend = settings.showLegend
  addDetails(config, table, [...ranked,...(input.elements ?? [])], input.callouts)
  const grid = input.composition
  if (grid) {
    const { columns, panels, gap = 18, ...layout } = grid
    const rows = Math.ceil(panels.length / columns)
    const panelConfigs = panels.map((panel, i) => {
      const child = buildChart({ ...panel, table: typed, ySuffix: input.ySuffix, colors: input.colors,
        settings: { titleText: { ...config.titleText, size: 23 }, ...panel.settings } })
      return { id: 'panel-' + i, config: child.config }
    })
    const sameX = panelConfigs.every(({config:c}) => c.xField && c.xField===panelConfigs[0].config.xField && c.kind===panelConfigs[0].config.kind)
    config.multiples = {
      ...layout, columns, rows, gap, alignPlots: true,
      sharedScaleLabels: layout.sharedScaleLabels ?? 'outer',
      sharedCategoryLabels: layout.sharedCategoryLabels ?? true,
      equalCategorySpacing: layout.equalCategorySpacing ?? true,
      sharedXScale: layout.sharedXScale ?? (sameX && rows > 1 && layout.sharedValueScale === true),
      panels: Array.from({ length: columns * rows }, (_,i) => panelConfigs[i] ?? null) }
    if (!settings?.canvasHeight) config.canvasHeight = Math.max(config.canvasHeight ?? 0, rows * 390 + 160)
  }
  const project = validateProject({
    format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), name: input.title,
    table, types, config, step: 'design', multiplesMode: Boolean(grid),
  })
  const validation = plugin.validate(project.table, project.config)
  if (!validation.ok) throw Error(validation.errors.map(e => e.field + ': ' + e.message).join(' '))
  return project
}

export function createDraft(input: ChartInput) {
  const project = buildChart(input)
  const layout = applyEditorial(input,project.config,project.table)
  return {file:serializeProject(project,true), ...layout}
}

export function createChartFile(input: ChartInput): string {
  return serializeProject(buildChart(input), true)
}
