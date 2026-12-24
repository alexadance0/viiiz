import { convertColumn } from '../../core/dataProfile'
import { axisDateFormats } from '../../core/axisDateFormats'
import { isPeriodColumnName, resemblesAnnualColumn } from '../../core/normalization'
import { chartDataValueKey } from '../../core/chartData'
import { dualAxisSettings } from '../chart-types/dual-axis/config'
import { supportsValueLabelsAboveGrid } from '../../core/chartKinds'
import { colorScaleLength, colorScaleThickness } from '../chart-layout/guides/colorScale'
import { dualAxisSchema } from '../chart-types/dual-axis/schema'
import { z } from 'zod'
import { LINE_INSET_RIGHT_WIDTH, type ChartConfig, type ColumnType, type DataTable } from '../../core/types'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import type { EditorStep } from '../editor/ui/EditorStepper'
import type { DataSelection } from '../../core/dataSelection'

export const MAX_PROJECT_BYTES = 64_000_000
export interface EditorProject {
  format: 'viiiz-project'
  version: 1
  updatedAt: string
  name?: string
  table: DataTable
  dataSelection?: DataSelection
  types: Record<string, ColumnType>
  config: ChartConfig
  step: EditorStep
  multiplesMode: boolean
}

const text = z.string().max(1_000_000)
const number = z.number().finite()
const strings = z.array(text).max(10000)
const point = z.object({ x: number, y: number })
const record = <T extends z.ZodType>(value: T) => z.record(z.string(), value)
const dataValue = z.union([text, number, z.boolean(), z.date(), z.null()])
const dataRows = z.array(record(dataValue)).max(1_000_000)
const baseTableSchema = z.object({
  name: z.string().min(1).max(1000), columns: strings.min(1), rows: dataRows,
  headerRow: record(z.union([text, z.null()])).optional(),
  headerEdits: record(z.union([text, z.null()])).optional(),
  cellEdits: record(record(z.object({ value: dataValue, raw: dataValue }))).optional(),
  textColumns: strings.optional(), importWarnings: strings.optional(), rawRows: dataRows.optional(),
  normalizations: record(z.object({ kind: z.enum(['number', 'date', 'boolean', 'missing']), format: text, confidence: number, converted: number, ambiguous: number })).optional(),
  observationFlags: record(record(strings)).optional(),
  timeProfiles: record(z.object({ frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annual', 'irregular']), label: text, confidence: number, source: z.enum(['notation', 'intervals']) })).optional(),
  dateRules: record(z.object({ format: text, twoDigitYearPivot: number, invalid: z.enum(['keep', 'null']) })).optional(),
  imputedCells: record(record(z.object({ method: z.enum(['linear', 'forward', 'seasonal', 'empty']), generatedPeriod: z.boolean() }))).optional(),
}).refine((table) => new Set(table.columns).size === table.columns.length, 'Повторяющиеся столбцы')

const tableSchema = baseTableSchema.safeExtend({ sources: z.array(z.object({
  id: z.string().min(1).max(1000).refine((value) => value !== 'primary'), name: z.string().min(1).max(1000), table: baseTableSchema,
  types: record(z.enum(['text', 'number', 'date', 'boolean'])), fields: record(text),
  selection: z.object({ rows: z.array(number.int().nonnegative()).max(1_000_000), columns: z.array(number.int().nonnegative()).max(10000) }).optional(),
}).refine((source) => source.table.columns.every((field) => Object.hasOwn(source.types, field) && Object.hasOwn(source.fields, field)) && new Set(Object.values(source.fields)).size === source.table.columns.length, 'Некорректные столбцы источника')
  .refine((source) => !source.selection || source.selection.rows.every((index) => index < source.table.rows.length) && source.selection.columns.every((index) => index < source.table.columns.length), 'Выбор выходит за границы источника')).max(64).optional() })
  .refine((table) => new Set(table.sources?.map((source) => source.id)).size === (table.sources?.length ?? 0), 'Повторяющиеся источники')
  .refine((table) => { const fields = [...table.columns, ...(table.sources ?? []).flatMap((source) => Object.values(source.fields))]; return fields.length === new Set(fields).size }, 'Повторяющиеся поля источников')

// Defaults validate existing settings while allowing newer optional settings to round-trip.
function settingsSchema(value: unknown): z.ZodType {
  if (typeof value === 'string') return text
  if (typeof value === 'number') return number
  if (typeof value === 'boolean') return z.boolean()
  if (value === null) return z.union([number, text, z.null()])
  if (Array.isArray(value)) return z.array(value.length ? settingsSchema(value[0]) : z.unknown()).max(10000)
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
    return entries.length ? z.looseObject(Object.fromEntries(entries.map(([key, child]) => [key, settingsSchema(child)]))) : record(z.unknown())
  }
  return z.unknown()
}
const defaults = createDefaultChartConfig()
const defaultSettings = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, settingsSchema(value).optional()]))
const styleSchema = z.looseObject({
  repeatInPanels: z.boolean().optional(),
  connectIrregularPoints: z.boolean().optional(),
  missingMode: z.enum(['gap', 'zero', 'connect']).optional(),
  valueLabelMode: z.enum(['auto', 'all', 'ends', 'none']).optional(), valueLabelCount: number.int().min(1).max(50).optional(),
  valueLabelEnds: z.enum(['both', 'first', 'last', 'none']).optional(), showValueLabels: z.boolean().optional(), valueLabelAutoContrast: z.boolean().optional(), showValueLabelMarkers: z.boolean().optional(), valueLabelColorBySeries: z.boolean().optional(), valueLabelHideOverlap: z.boolean().optional(), valueLabelPosition: z.enum(['auto', 'top', 'inside-top', 'inside-center', 'inside-bottom', 'bottom']).optional(),
  distributionHistogramLabels: z.enum(['none', 'count', 'range']).optional(), distributionHistogramRangeDecimals: number.int().min(0).max(6).optional(),
  dualAxisSide: z.enum(['left', 'right']).optional(),
  color: text.optional(), fillOpacity: number.min(0).max(1).optional(),
  paletteColorIndex: number.int().nonnegative().optional(), automaticColorIndex: number.int().nonnegative().optional(), linkedPaletteColor: z.literal(true).optional(),
  lineWidth: number.min(0).optional(), borderWidth: number.min(0).optional(),
  barLabelPosition: z.enum(['auto', 'top', 'inside-top', 'inside-center', 'inside-bottom', 'bottom']).optional(),
  valueText: z.looseObject(Object.fromEntries(Object.entries(defaults.valueText).map(([key, value]) => [key, settingsSchema(value).optional()]))).optional(),
})
const annotationSchema = z.looseObject({
  repeatInPanels: z.boolean().optional(),
  id: text, x: number, y: number, width: number.min(0), height: number.min(0).optional(),
  fontFamily: text, fontSize: number.positive(), backgroundColor: text, borderColor: text,
  textAlign: z.enum(['left', 'center', 'right']),
  fragments: z.array(z.looseObject({ id: text, text, color: text, bold: z.boolean(), italic: z.boolean() })).max(10000),
  html: text.optional(),
})
const anchorSchema = z.looseObject({ annotationId: text.optional(), elementKey: text.optional(), position: point.optional(), side: z.enum(['auto', 'left', 'right', 'top', 'bottom']).optional() })
const decorationSchema = z.looseObject({
  repeatInPanels: z.boolean().optional(),
  id: text, type: z.enum(['area', 'line', 'horizontal-line', 'vertical-line', 'arrow', 'curved-line']),
  x: number, y: number, width: number, height: number, color: text, opacity: number.min(0).max(1), lineWidth: number.min(0),
  lineType: z.enum(['solid', 'dashed', 'dotted']), startAnchor: anchorSchema.optional(), endAnchor: anchorSchema.optional(),
  endGap: number.min(0).max(100).optional(),
  controlPoints: z.object({ first: point, second: point }).optional(),
})
const kinds = ['dual-axis', 'bar', 'stacked-bar', 'normalized-stacked-bar', 'waterfall', 'horizontal-bar', 'butterfly', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'lollipop', 'horizontal-lollipop', 'dumbbell', 'dot-plot', 'arrow-plot', 'bump', 'line', 'spline', 'step-line', 'indexed-line', 'seasonal-line', 'slope', 'range-line', 'step-range-line', 'confidence-line', 'map-russia', 'map-usa', 'map-europe', 'map-world', 'tilemap-russia', 'tilemap-usa', 'tilemap-europe', 'tilemap-world', 'moving-average-line', 'moving-average-scatter', 'heatmap', 'calendar-heatmap', 'treemap', 'sankey', 'pie', 'donut', 'waffle', 'marimekko', 'marimekko-absolute', 'area', 'stacked-area', 'normalized-stacked-area', 'stream-graph', 'scatter', 'bubble', 'connected-scatter', 'boxplot', 'violinplot', 'raincloud', 'histogram', 'kde-plot', 'ridgeline', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot', 'barcode-plot'] as const
const colorScaleSizeSchema = {
  colorScaleLengthPercent: number.min(colorScaleLength.min).max(colorScaleLength.max).optional(),
  colorScaleThickness: number.min(colorScaleThickness.min).max(colorScaleThickness.max).optional(),
}
const numericColorScaleSchema = z.object({ mode: z.enum(['linear', 'log', 'symlog']), min: number.nullable().optional(), max: number.nullable().optional(), count: number.int().min(2).max(13).optional(), legacy: z.enum(['sequential', 'diverging', 'logarithmic']).optional() }).optional()

const configSchema: z.ZodType = z.lazy(() => z.looseObject({
  panelReferenceLines: z.array(z.object({ id: text, name: text, source: configSchema, style: styleSchema })).max(256).optional(),
  valueLabelMode: z.enum(['auto', 'all', 'ends', 'none']).optional(), valueLabelCount: number.int().min(1).max(50).optional(),
  valueLabelEnds: z.enum(['both', 'first', 'last', 'none']).optional(), showValueLabelMarkers: z.boolean().optional(), showStackTotals: z.boolean().optional(),
  waterfallStartColor: text.optional(),
  waterfallShowConnectors: z.boolean().optional(), waterfallConnectorWidth: number.min(.5).max(12).optional(), waterfallConnectorType: z.enum(['solid', 'dashed', 'dotted']).optional(), waterfallConnectorOpacity: number.min(0).max(1).optional(),
  waterfallInput: z.enum(['changes', 'totals']).optional(), waterfallGroupField: text.optional(), waterfallSubtotals: z.boolean().optional(), waterfallFocusChanges: z.boolean().optional(), waterfallTotalStyle: z.preprocess((value) => value === 'point' ? 'faded' : value, z.enum(['bar', 'faded']).optional()),
  sankeyOrientation: z.enum(['horizontal', 'vertical']).optional(),
  movingAverageMinObservations: number.int().positive().optional(), movingAverageDayOfYear: z.boolean().optional(),
  dualAxis: dualAxisSchema.optional(),
  dataSourceIds: strings.optional(),
  seriesMappings: record(z.object({ xField: text, aggregation: z.enum(['none', 'sum', 'average', 'min', 'max', 'count']).optional() })).optional(),
  paletteMonoSteps: number.int().positive().optional(),
  paletteOriginal: z.object({
    colors: strings.min(1), name: text.optional(), reversed: z.boolean().optional(), baseColor: text.optional(),
    monoSteps: number.int().positive().optional(), gradientSteps: number.int().positive().optional(),
    gradientColors: z.union([z.tuple([text, text]), z.tuple([text, text, text])]).optional(),
  }).optional(),
  lineColorDistribution: z.enum(['first', 'last', 'direction', 'change']).optional(),
  timeAlignment: z.enum(['original', 'daily', 'weekly', 'monthly', 'quarterly', 'annual']).optional(),
  ...defaultSettings, sourceMappings: record(z.object({ xField: text, aggregation: z.enum(['none', 'sum', 'average', 'min', 'max', 'count']).optional() })).optional(), kind: z.enum(kinds), xField: text, yField: text, yFields: strings, seriesField: text,
  facetFilters: z.array(z.object({ field: text, key: text })).max(2).optional(),
  distributionHistogramUnit: z.enum(['count', 'percent']).optional(),
  ...colorScaleSizeSchema,
  calendarHeatmapLayout: z.enum(['weeks', 'month-days', 'month-years']).optional(),
  butterflyLeftBarWidth: number.min(10).max(100).optional(), butterflyRightBarWidth: number.min(10).max(100).optional(),
  marimekkoMode: z.enum(['normalized', 'absolute']).optional(), marimekkoWidthField: text.optional(),
  marimekkoColumnWidth: number.min(10).max(100).optional(),
  slopeShowStartValue: z.boolean().optional(), slopeShowEndValue: z.boolean().optional(),
  valueAxisLabelPlacement: z.enum(['outside', 'above-grid']).optional(),
  xAxisLabelRotate: z.union([z.literal('auto'), number]).optional(),
  canvasWidth: number.positive().max(10000).optional(), canvasHeight: number.positive().max(10000).optional(),
  sankeyUniformLinkColor: text.optional(),
  palette: strings.min(1).optional(), elementStyles: record(styleSchema), seriesStyles: record(styleSchema),
  annotationLayout: z.object({ width: number.positive(), height: number.positive(), plot: z.object({ x: number, y: number, width: number.positive(), height: number.positive() }) }).optional(),
  annotations: z.array(annotationSchema).max(10000), decorations: z.array(decorationSchema).max(10000).optional(),
  lineInset: z.object({
    xField: text, from: number.min(-8.64e15).max(8.64e15), to: number.min(-8.64e15).max(8.64e15),
    frame: z.object({ x: number.min(0).max(1), y: number.min(0).max(1), width: number.positive().max(1), height: number.positive().max(1) }),
    placement: z.enum(['overlay', 'right']).optional(),
    rightWidthPercent: number.min(LINE_INSET_RIGHT_WIDTH.min).max(LINE_INSET_RIGHT_WIDTH.max).optional(),
    snapToObservations: z.boolean().optional(),
    valueRange: z.object({ min: number, max: number }).refine(({ min, max }) => min < max).optional(),
    valueScale: z.enum(['shared', 'local', 'manual']).optional(),
    yAxis: z.object({ min: number.optional(), max: number.optional(), step: number.positive().optional() }).optional(),
    dateLabelFormat: z.enum(['auto', ...axisDateFormats.map(([value]) => value)]).optional(),
    backgroundColor: text.optional(),
    connector: z.boolean().optional(),
  }).refine(({ from, to }) => from < to).optional(),
  customFonts: z.array(z.object({ name: text, dataUrl: z.string().max(12_000_000).regex(/^data:(font\/|application\/)[\w.+-]+;base64,[A-Za-z0-9+/=]+$/), fileName: text.optional(), weight: number.optional(), style: z.enum(['normal', 'italic']).optional() })).max(20).optional(),
  directLabelPositions: record(point).optional(), treemapLeafOrder: record(strings).optional(),
  pieStartAngle: number.min(0).max(359).optional(),
  intervalShowMainValues: z.boolean().optional(), intervalShowBoundValues: z.boolean().optional(),
  intervalGroups: z.array(z.object({ main: text, lower: text, upper: text, showBounds: z.boolean().optional(), showBoundNames: z.boolean().optional() })).max(1000).optional(),
  legendItemOverrides: record(z.object({ label: text.optional(), visible: z.boolean().optional() })).optional(),
  categoryLabelOverrides: z.object({ x: record(text).optional(), y: record(text).optional() }).optional(),
  canvasTextOverrides: record(z.object({ text: text.optional(), style: z.object({ fontFamily: text.optional(), size: number.min(6).max(72).optional(), color: text.optional(), weight: number.min(100).max(1000).optional(), italic: z.boolean().optional(), lineHeight: number.min(80).max(250).optional(), align: z.enum(['left', 'center', 'right']).optional() }).optional() })).optional(),
  colorEncoding: z.object({ mode: z.enum(['single', 'categories', 'bins']), field: text.optional(), categories: z.array(z.object({ value: text, label: text.optional(), color: text, customColor: z.boolean().optional() })).optional(), thresholds: z.array(number).optional(), binColors: strings.optional(), binLabels: strings.optional(), lineTransition: z.enum(['smooth', 'hard']).optional(), barTransition: z.enum(['smooth', 'hard']).optional(), mapTransition: z.enum(['smooth', 'hard']).optional(), scatterTransition: z.enum(['smooth', 'hard']).optional(),
    numericScale: numericColorScaleSchema, mapScale: numericColorScaleSchema,
    missingColor: text.optional(), missingLabel: text.optional(), showMissingInLegend: z.boolean().optional(), missingPattern: z.enum(['none', 'diagonal']).optional() }).optional(),
  multiples: z.looseObject({ columns: number.int().min(1).max(16), rows: number.int().min(1).max(16), gap: number.min(0), columnWeights: z.array(number.positive().max(1_000_000)).max(256).optional(), rowWeights: z.array(number.positive().max(1_000_000)).max(256).optional(), trackHeadings: z.object({ rows: strings.max(16), columns: strings.max(16), hidden: z.boolean().optional() }).optional(), panels: z.array(z.object({ id: text, config: configSchema, matrixCell: z.object({ index: number.int().min(0).max(255), title: text }).optional() }).nullable()).max(256), usePanelMargins: z.boolean().optional(), alignPlots: z.boolean().optional(), sharedScaleLabels: z.enum(['all', 'left', 'bottom', 'outer']).optional(), sharedLegend: z.boolean().optional(), sharedHeatmapAppearance: z.object({ ...colorScaleSizeSchema, heatmapScaleMode: z.enum(['sequential', 'diverging', 'logarithmic']).optional(), heatmapScaleMin: number.nullable().optional(), heatmapScaleMax: number.nullable().optional(), heatmapMidpoint: number.optional(), heatmapLowColor: text.optional(), heatmapMidColor: text.optional(), heatmapHighColor: text.optional(), heatmapMissingColor: text.optional(), heatmapMissingLabel: text.optional() }).optional(), sharedLegendPosition: z.enum(['top', 'bottom', 'left', 'right']).optional(), sharedLegendMarker: z.enum(['auto', 'circle', 'square', 'line', 'diamond', 'triangle']).optional(), sharedLegendColorByCategory: z.boolean().optional(), sharedLegendItemOverrides: record(z.object({ label: text.optional(), visible: z.boolean().optional() })).optional(), sharedValueScale: z.boolean().optional(), sharedXScale: z.boolean().optional(), valueAxisLabelsAboveGrid: z.boolean().optional(), sharedCategoryLabels: z.boolean().optional(), equalCategorySpacing: z.boolean().optional() }).optional(),
}))
export const chartConfigShape = (configSchema as z.ZodLazy<z.ZodObject>).unwrap().shape

const projectSchema = z.object({
  format: z.literal('viiiz-project'), version: z.literal(1), updatedAt: z.string().datetime(), name: z.string().trim().min(1).max(120).optional(),
  table: tableSchema, types: record(z.enum(['text', 'number', 'date', 'boolean'])), config: configSchema,
  dataSelection: z.object({ rows: z.array(number.int().nonnegative()).max(1_000_000), columns: z.array(number.int().nonnegative()).max(10_000) }).optional(),
  dataRange: z.object({ firstRow: number.int().nonnegative(), lastRow: number.int().nonnegative(), firstColumn: number.int().nonnegative(), lastColumn: number.int().nonnegative() }).optional(),
  step: z.enum(['source', 'data', 'chart', 'design']), multiplesMode: z.boolean(),
}).refine((project) => project.table.columns.every((column) => Object.hasOwn(project.types, column)), 'Не заданы типы столбцов')
  .refine(({ table, dataRange: range }) => !range || (range.firstRow <= range.lastRow && range.lastRow < table.rows.length && range.firstColumn <= range.lastColumn && range.lastColumn < table.columns.length), 'Диапазон выходит за границы таблицы')
  .refine(({ table, dataSelection: selection }) => !selection || (selection.rows.every((index) => index < table.rows.length) && selection.columns.every((index) => index < table.columns.length)), 'Выбор выходит за границы таблицы')
  .refine((project) => !project.multiplesMode || Boolean((project.config as ChartConfig).multiples), 'Нет композиции')

function validateTree(value: unknown, depth = 0): void {
  if (depth > 32) throw new Error('Слишком сложная структура проекта')
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Некорректное число в проекте')
  if (!value || typeof value !== 'object' || value instanceof Date) return
  for (const [key, child] of Object.entries(value)) {
    if (key === '__proto__' || (key === 'constructor' || key === 'prototype') && child && typeof child === 'object') throw new Error('Недопустимое поле проекта')
    validateTree(child, depth + 1)
  }
}
function withDefaults(config: ChartConfig, legacyLabelsAboveGrid = false): ChartConfig {
  const next = { ...createDefaultChartConfig(), ...config, preferredDataSelection: config.preferredDataSelection }
  if (legacyLabelsAboveGrid && supportsValueLabelsAboveGrid(next)) {
    next.valueAxisLabelPlacement = 'above-grid'
    if (next.kind === 'dual-axis') {
      const dual = dualAxisSettings(next)
      next.dualAxis = {
        ...dual,
        left: { ...dual.left, axis: { ...dual.left.axis, valueAxisLabelPlacement: 'above-grid' } },
        right: { ...dual.right, axis: { ...dual.right.axis, valueAxisLabelPlacement: 'above-grid' } },
      }
    }
  }
  if (config.multiples) {
    const { valueAxisLabelsAboveGrid, ...grid } = config.multiples
    next.multiples = { ...grid, panels: grid.panels.map((panel) => panel ? { ...panel, config: withDefaults(panel.config, valueAxisLabelsAboveGrid) } : null) }
  }
  return next
}
function recoverAnnualPeriods(project: EditorProject): EditorProject {
  const changed = new Map<string, (key: string) => string>()
  const recover = (table: DataTable, types: Record<string, ColumnType>, fields?: Record<string, string>) => {
    let next = table
    const nextTypes = { ...types }
    for (const column of table.columns) {
      if (!isPeriodColumnName(column) || table.textColumns?.includes(column) || table.dateRules?.[column]) continue
      const type = types[column]
      if (type !== 'text' && (type !== 'number' || table.normalizations?.[column]?.kind !== 'number')) continue
      const currentValues = table.rows.map((row) => row[column])
      if (table.normalizations?.[column]?.kind === 'date' && !currentValues.some((value) => value instanceof Date)) continue
      const sourceValues = table.rawRows?.map((row) => row[column]) ?? currentValues
      if (!resemblesAnnualColumn(sourceValues)) continue
      next = convertColumn(next, column, 'date')
      const dateKeys = new Map<string, string>()
      next.rows.forEach((row, index) => {
        const key = chartDataValueKey(currentValues[index])
        if (row[column] instanceof Date) dateKeys.set(key, chartDataValueKey(row[column]))
      })
      nextTypes[column] = 'date'
      changed.set(fields?.[column] ?? column, (key) => dateKeys.get(key) ?? key)
    }
    return { table: next, types: nextTypes }
  }
  const primary = recover(project.table, project.types)
  const sources = project.table.sources?.map((source) => ({ ...source, ...recover(source.table, source.types, source.fields) }))
  if (!changed.size) return project
  for (const source of sources ?? []) for (const [column, type] of Object.entries(source.types)) primary.types[source.fields[column]] = type
  const remapPeriods = (config: ChartConfig): ChartConfig => {
    const remap = changed.get(config.xField)
    return {
      ...config,
      ...(remap && config.categoryOrder && { categoryOrder: config.categoryOrder.map(remap) }),
      ...(remap && config.slopeXValues && { slopeXValues: config.slopeXValues.map(remap) }),
      ...(remap && config.indexBaseXValue && { indexBaseXValue: remap(config.indexBaseXValue) }),
      ...(config.facetFilters && { facetFilters: config.facetFilters.map((filter) => ({ ...filter, key: changed.get(filter.field)?.(filter.key) ?? filter.key })) }),
      ...(config.multiples && { multiples: {
        ...config.multiples, panels: config.multiples.panels.map((panel) => panel && { ...panel, config: remapPeriods(panel.config) }),
      } }),
    }
  }
  return { ...project, ...primary, table: { ...primary.table, ...(sources && { sources }) }, config: remapPeriods(project.config) }
}

export function validateProject(value: unknown): EditorProject {
  validateTree(value)
  const result = projectSchema.safeParse(value)
  if (!result.success) throw new Error('Не удалось открыть проект: неверный формат или повреждённые данные')
  const { dataRange, ...data } = result.data
  const project = data as EditorProject
  const indices = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, offset) => first + offset)
  const savedSelection = project.dataSelection ?? (dataRange && {
    rows: indices(dataRange.firstRow, dataRange.lastRow),
    columns: indices(dataRange.firstColumn, dataRange.lastColumn),
  })
  const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)
  const dataSelection = savedSelection && (savedSelection.rows.length || savedSelection.columns.length)
    ? { rows: sorted(savedSelection.rows), columns: sorted(savedSelection.columns) }
    : undefined
  return recoverAnnualPeriods({ ...project, dataSelection, config: withDefaults(project.config) })
}
// Per-datum styles and arrow anchors use the ISO timestamp of the X value.
// Calendar dates travel without a timezone, so their references must travel with them.
function calendarKeys(config: ChartConfig, translate: (key: string) => string) {
  config.elementStyles = Object.fromEntries(Object.entries(config.elementStyles).map(([key,style]) => [translate(key), style]))
  for (const shape of config.decorations ?? []) {
    for (const anchor of [shape.startAnchor, shape.endAnchor]) {
      if (anchor?.elementKey) anchor.elementKey = translate(anchor.elementKey)
    }
  }
  for (const panel of config.multiples?.panels ?? []) if (panel) calendarKeys(panel.config, translate)
}

export function serializeProject(project: EditorProject, localCalendar = false): string {
  validateTree(project)
  if (localCalendar) {
    project = { ...project, config: structuredClone(project.config) }
    calendarKeys(project.config, key => key.replace(/\u001f(\d{4}-\d{2}-\d{2}T[\d:.]+Z)$/, (original, iso) => {
      const d = new Date(iso)
      if (!Number.isFinite(d.getTime()) || d.getHours() || d.getMinutes() || d.getSeconds() || d.getMilliseconds()) return original
      return '\u001f' + [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-') + 'T00:00:00'
    }))
  }
  const text = JSON.stringify(project, function (this: Record<string, unknown>, key, value) {
    const original = this[key]
    if (!(original instanceof Date)) return value
    // Calendar boundaries from a remote MCP server must stay on the same day in the reader's timezone.
    if (localCalendar && !original.getHours() && !original.getMinutes() && !original.getSeconds() && !original.getMilliseconds()) {
      const day = [original.getFullYear(), original.getMonth() + 1, original.getDate()].map(n => String(n).padStart(2, '0')).join('-')
      return { $viiizDate: day + 'T00:00:00' }
    }
    return { $viiizDate: original.toISOString() }
  })
  if (new TextEncoder().encode(text).byteLength > MAX_PROJECT_BYTES) throw new Error('Проект больше 64 МБ. Уменьшите объём данных перед сохранением.')
  return text
}
export function parseProject(text: string): EditorProject {
  if (new TextEncoder().encode(text).byteLength > MAX_PROJECT_BYTES) throw new Error('Файл проекта больше 64 МБ')
  try {
    const project = validateProject(JSON.parse(text, (_key, value) => {
      if (value && typeof value === 'object' && Object.keys(value).length === 1 && typeof value.$viiizDate === 'string') {
        const date = new Date(value.$viiizDate)
        if (!Number.isFinite(date.getTime())) throw new Error('Некорректная дата')
        return date
      }
      return value
    }))
    calendarKeys(project.config, key => key.replace(/\u001f(\d{4}-\d{2}-\d{2}T00:00:00)$/, (original, iso) => {
      const d = new Date(iso)
      return Number.isFinite(d.getTime()) ? '\u001f' + d.toISOString() : original
    }))
    return project
  } catch (cause) {
    if (cause instanceof SyntaxError) throw new Error('Не удалось прочитать файл проекта')
    throw cause
  }
}
