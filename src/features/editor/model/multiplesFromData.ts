import { chartDataValueKey, chartTableForConfig } from '../../../core/chartData'
import { isNormalizedStackedChart } from '../../../core/chartKinds'
import { calendarDay } from '../../chart-types/heatmap/calendar'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { ChartConfig, ChartKind, DataTable, DataValue } from '../../../core/types'
import { createPanelConfig, MAX_MULTIPLES_COLUMNS, type Multiples } from './multiples'

export const gridChartKinds = [
  'bar', 'horizontal-bar', 'stacked-bar', 'normalized-stacked-bar', 'line', 'area',
  'stacked-area', 'normalized-stacked-area', 'butterfly', 'histogram', 'waffle', 'calendar-heatmap',
] as const satisfies readonly ChartKind[]
export type GridChartKind = typeof gridChartKinds[number]
export type GridMode = 'measures' | 'groups' | 'matrix'

export interface GridRequest {
  mode: GridMode
  kind: GridChartKind
  xField: string
  measures: string[]
  rowField: string
  columnField: string
  columns?: number
}

type Filter = NonNullable<ChartConfig['facetFilters']>[number]
type PanelPlan = { title: string; measures: string[]; filters?: Filter[] }
export type GridPlan = { columns: number; rows: number; panels: Array<PanelPlan | null>; trackHeadings?: Multiples['trackHeadings'] }
const MAX_ROWS = 6
const singleMeasure = (kind: GridChartKind) => kind === 'histogram' || kind === 'waffle' || kind === 'calendar-heatmap'

function levels(table: DataTable, field: string, limit: number) {
  const values = new Map<string, DataValue>()
  for (const row of table.rows) {
    const value = row[field] ?? null
    values.set(chartDataValueKey(value), value)
    if (values.size > limit) throw new Error(`В столбце «${field}» больше ${limit} групп. Выберите столбец с меньшим числом значений.`)
  }
  const sorted = [...values]
  if (sorted.every(([, value]) => value === null || typeof value === 'number' || value instanceof Date)) {
    sorted.sort(([, a], [, b]) => (a == null ? Infinity : Number(a)) - (b == null ? Infinity : Number(b)))
  }
  const years = table.timeProfiles?.[field]?.frequency === 'annual' || sorted.every(([, value]) =>
    value === null || value instanceof Date && value.getMonth() === 0 && value.getDate() === 1)
  return sorted.map(([key, value]) => ({
    field, key,
    label: value instanceof Date ? years ? String(value.getFullYear()) : value.toLocaleDateString('ru-RU')
      : value == null || value === '' ? 'Без значения' : String(value),
  }))
}

export function planGridFromData(table: DataTable, request: GridRequest): GridPlan {
  const { mode, kind, measures, xField, rowField, columnField } = request
  const splitFields = mode === 'measures' ? [] : mode === 'groups' ? [rowField] : [rowField, columnField]
  if (splitFields.some((field) => !table.columns.includes(field)) || new Set(splitFields).size !== splitFields.length) {
    throw new Error('Выберите разные столбцы для разбиения сетки.')
  }
  if (kind !== 'histogram' && (!table.columns.includes(xField) || splitFields.includes(xField))) throw new Error('Выберите отдельный столбец для оси X или категорий.')
  if (kind === 'calendar-heatmap' && !table.rows.some((row) => calendarDay(row[xField]) != null)) throw new Error('Для календарной теплокарты выберите столбец с датами.')
  if (!measures.length || measures.some((field) => !table.columns.includes(field) || splitFields.includes(field) || kind !== 'histogram' && xField === field)) {
    throw new Error('Выберите числовые показатели.')
  }
  if (kind === 'butterfly' && (mode === 'measures' || measures.length !== 2 || measures[0] === measures[1])) throw new Error('Для Butterfly нужны разные показатели слева и справа.')
  if (mode !== 'measures' && singleMeasure(kind) && measures.length !== 1) throw new Error('Для этого типа выберите один показатель.')
  if (mode !== 'measures' && isNormalizedStackedChart(kind) && measures.length < 2) throw new Error('Для накопления до 100% выберите хотя бы два показателя.')

  if (mode === 'matrix') {
    const rowLevels = levels(table, rowField, MAX_ROWS)
    const columnLevels = levels(table, columnField, MAX_MULTIPLES_COLUMNS)
    const populated = new Set<string>()
    for (const row of table.rows) populated.add(JSON.stringify(splitFields.map((field) => chartDataValueKey(row[field] ?? null))))
    if (!populated.size) throw new Error('В таблице нет строк для построения сетки.')
    return {
      columns: columnLevels.length, rows: rowLevels.length,
      trackHeadings: { rows: rowLevels.map(({ label }) => label), columns: columnLevels.map(({ label }) => label) },
      panels: rowLevels.flatMap((row) => columnLevels.map((column) => populated.has(JSON.stringify([row.key, column.key])) ? {
        title: `${row.label} · ${column.label}`, measures, filters: [{ field: row.field, key: row.key }, { field: column.field, key: column.key }],
      } : null)),
    }
  }

  const limit = MAX_MULTIPLES_COLUMNS * MAX_ROWS
  const panels = mode === 'measures' ? measures.map((field) => ({ title: field, measures: [field] }))
    : levels(table, rowField, limit).map(({ field, key, label }) => ({ title: label, measures, filters: [{ field, key }] }))
  if (panels.length > limit) throw new Error(`Выберите не больше ${limit} показателей.`)
  const automatic = panels.length === 4 ? 2 : panels.length <= 5 ? panels.length : Math.max(3, Math.ceil(panels.length / MAX_ROWS))
  const columns = Math.min(MAX_MULTIPLES_COLUMNS, panels.length, request.columns ?? automatic)
  const rows = Math.ceil(panels.length / columns)
  if (!Number.isInteger(columns) || columns < 1 || rows > MAX_ROWS) throw new Error('Увеличьте число колонок, чтобы графики поместились в шесть рядов.')
  return { columns, rows, panels: [...panels, ...Array<null>(columns * rows - panels.length).fill(null)] }
}

export function createGridFromData(table: DataTable, base: ChartConfig, request: GridRequest, plan: GridPlan, modeDefaults: Partial<ChartConfig> = {}): ChartConfig {
  const { kind, xField } = request
  const normalized = isNormalizedStackedChart(kind)
  const histogram = kind === 'histogram'
  const calendar = kind === 'calendar-heatmap'
  const horizontal = kind === 'horizontal-bar' || kind === 'butterfly'
  const plugin = getChartPlugin(kind)
  let minimum = Infinity, maximum = -Infinity
  if (histogram) for (const row of table.rows) for (const field of request.measures) {
    const value = row[field]
    if (typeof value === 'number' && Number.isFinite(value)) { minimum = Math.min(minimum, value); maximum = Math.max(maximum, value) }
  }
  const { columns, rows } = plan
  const gap = 24
  const sharedLegend = request.mode !== 'measures' && request.measures.length > 1
  const panels: Multiples['panels'] = plan.panels.map((panel, index) => {
    if (!panel) return null
    const [yField] = panel.measures
    const fields = { xField: histogram ? yField : xField, yField, yFields: panel.measures, seriesField: '' }
    const config: ChartConfig = {
      ...createPanelConfig({ ...base, multiples: undefined }, panel.title), ...plugin.defaultConfig, ...modeDefaults,
      ...fields, kind, preferredDataSelection: { ...fields }, facetFilters: panel.filters,
      elementStyles: {}, seriesOrder: [], categoryOrder: undefined, categoryLabelOverrides: undefined, barCategorySort: 'none',
      directLabelPositions: undefined, canvasTextOverrides: undefined, minimumPlotInsets: undefined,
      colorEncoding: undefined, distributionGroupField: undefined, annotationLayout: undefined,
      aggregation: base.aggregation === 'none' ? normalized || kind === 'stacked-bar' || kind === 'stacked-area' || kind === 'butterfly' ? 'sum' : 'average' : base.aggregation,
      xAxisMin: undefined, xAxisMax: undefined, yAxisMin: null, yAxisMax: null, yAxisStep: null,
      yAxisScaleType: 'linear', valueMode: 'absolute', showXAxisTitle: false, showYAxisTitle: false,
      showXAxisLabels: true, showYAxisLabels: true, showDirectLabels: false, showValues: false, showLegend: kind === 'waffle' || sharedLegend,
      barOrientation: kind === 'horizontal-bar' ? 'horizontal' : 'vertical',
      numberSuffix: normalized ? '' : base.numberSuffix,
      ...(kind === 'butterfly' ? { butterflyLeftFields: [yField], butterflyRightFields: [panel.measures[1]], butterflyCategoryPosition: 'center' as const } : {}),
      ...(histogram ? {
        distributionOrientation: 'horizontal' as const, distributionFrequencyDomain: undefined, distributionLayoutMode: 'measures' as const, distributionHistogramUnit: 'percent' as const,
        distributionHistogramMin: Number.isFinite(minimum) ? minimum === maximum ? minimum - .5 : minimum : null,
        distributionHistogramMax: Number.isFinite(maximum) ? minimum === maximum ? maximum + .5 : maximum : null, distributionShowMedian: false,
        numberSuffix: '', numberPrefix: '', xAxisNumberSuffix: '', xAxisNumberPrefix: '',
      } : {}),
    }
    const subset = chartTableForConfig(table, config)
    if (!panel.measures.some((field) => subset.rows.some((row) => typeof row[field] === 'number' && Number.isFinite(row[field])))) return null
    const result = plugin.validate(table, config)
    if (!result.ok) throw new Error(`«${panel.title}». ${result.errors[0]?.message ?? 'Проверьте поля графика.'}`)
    return { id: crypto.randomUUID(), config, ...(plan.trackHeadings ? { matrixCell: { index, title: panel.title } } : {}) }
  })
  if (!panels.some(Boolean)) throw new Error('В выбранных группах нет числовых данных.')
  const multiples: Multiples = {
    columns, rows, gap, panels, trackHeadings: plan.trackHeadings, alignPlots: kind !== 'waffle' && !calendar, sharedValueScale: kind !== 'waffle' && !calendar,
    sharedXScale: kind !== 'waffle' && !calendar, sharedScaleLabels: histogram ? 'outer' : horizontal ? 'all' : 'left',
    sharedLegend, equalCategorySpacing: kind === 'waffle',
    ...(normalized ? {
      valueMin: table.rows.some((row) => request.measures.some((field) => typeof row[field] === 'number' && row[field] < 0)) ? -100 : 0,
      valueMax: 100, valueStep: 25,
    } : {}),
  }
  const canvasWidth = Math.max(base.canvasWidth ?? 1000, columns * 200 + (columns - 1) * gap + (base.canvasMarginLeft ?? 40) + (base.canvasMarginRight ?? 40))
  const canvasHeight = Math.max(base.canvasHeight ?? 750, rows * 185 + (rows - 1) * gap + (base.canvasMarginTop ?? 40) + (base.canvasMarginBottom ?? 40) + 100)
  const placeholderTitle = !base.title || base.title === 'Заголовок графика'
  return {
    ...base, multiples, canvasWidth, canvasHeight,
    ...(canvasWidth !== base.canvasWidth || canvasHeight !== base.canvasHeight ? { canvasPreset: 'custom' as const } : {}),
    ...(placeholderTitle ? { title: table.name.replace(/\.[a-z\d]+$/i, ''), titleHtml: undefined, showTitle: true } : {}),
    ...(base.subtitle === 'Подзаголовок графика' ? { showSubtitle: false } : {}),
    ...(base.note === 'Комментарий к графику' ? { showNote: false } : {}),
  }
}
