import { z } from 'zod'
import { isCompositionChart, isDistributionChart, isMarimekkoChart, isPairedComparisonChart, isScatterChart } from '../core/chartKinds'
import { isMapChart } from '../features/chart-types/map/catalog'
import type { ChartConfig, ChartKind } from '../core/types'

const field = z.string().trim().min(1).max(100).refine(name => !['__proto__', 'constructor', 'prototype'].includes(name), 'Reserved column name')
const fields = z.array(field).min(1).max(20)
const cell = z.union([z.number().finite(), z.string().max(2000), z.boolean(), z.null()])
export const tableInput = z.strictObject({
  columns: z.array(z.strictObject({ name: field, type: z.enum(['auto','number','text','date','year','boolean']).default('auto').describe('Use auto or date for time periods, year for years. Explicit text preserves literal categories and IDs.') })).min(1).max(64),
  rows: z.array(z.array(cell).min(1).max(64)).min(1).max(1000),
})
export const rolesInput = z.strictObject({
  x: field.optional(), y: fields.optional(), series: field.optional(),
  size: field.optional(), color: field.optional(), label: field.optional(), order: field.optional(),
  group: field.optional(), subcategory: field.optional(), target: field.optional(), width: field.optional(),
  start: field.optional(), end: field.optional(), lower: field.optional(), upper: field.optional(),
  left: fields.optional(), right: fields.optional(),
  intervals: z.array(z.strictObject({ main: field, lower: field, upper: field, showBounds: z.boolean().optional(), showBoundNames: z.boolean().optional() })).min(1).max(20).optional(),
})
export type Roles = z.infer<typeof rolesInput>
export type TableInput = z.infer<typeof tableInput>
type Role = keyof Roles
export const roleDescriptions: Record<Role, string> = {
  x: 'Категория, период, регион, начало потока или координата X',
  y: 'Массив названий числовых показателей', series: 'Категории рядов в длинной таблице с одним показателем',
  size: 'Числовой размер пузырька', color: 'Категория цвета точек', label: 'Подпись наблюдения',
  order: 'Порядок соединения точек', group: 'Группа наблюдений или этапов', subcategory: 'Второй уровень дерева',
  target: 'Получатель потока', width: 'Числовая ширина группы', start: 'Начальный показатель', end: 'Конечный показатель',
  lower: 'Нижняя граница', upper: 'Верхняя граница', left: 'Массив показателей слева', right: 'Массив показателей справа',
  intervals: 'Массив групп {main, lower, upper} из трёх числовых столбцов',
}
export function roleSpec(kind: ChartKind) {
  let required: Role[] = ['x', 'y']
  const optional: Role[] = []
  const single = isCompositionChart(kind) || isMapChart(kind) || ['sankey','treemap','calendar-heatmap','seasonal-line','waterfall'].includes(kind)
  if (isDistributionChart(kind)) {
    required = ['y']
    optional.push('group', 'label', 'x')
  } else if (isScatterChart(kind)) {
    optional.push('color', 'label')
    if (kind === 'bubble') required.push('size')
    if (kind === 'connected-scatter') optional.push('order')
  } else if (kind === 'sankey') required.push('target')
  else if (kind === 'treemap') optional.push('subcategory')
  else if (kind === 'waterfall') optional.push('group')
  else if (kind === 'dual-axis' || kind === 'butterfly') required = ['x', 'left', 'right']
  else if (isPairedComparisonChart(kind)) required = ['x', 'start', 'end']
  else if (kind === 'range-line' || kind === 'step-range-line') required = ['x', 'lower', 'upper']
  else if (kind === 'confidence-line') required = ['x', 'intervals']
  else if (!single && kind !== 'heatmap') {
    optional.push('series')
    if (kind === 'marimekko-absolute') required.push('width')
    else if (isMarimekkoChart(kind)) optional.push('width')
  }
  return { required, optional, ...(required.includes('y') && { maxY: single ? 1 : 20 }) }
}

// Map role names to the same fields used by ChartDataMapping. Keep data bindings
// out of settings so an override cannot bypass validation or silently replace a role.
export const roleParameters: Partial<Record<keyof ChartConfig, Role>> = {
  seriesField: 'series', scatterSizeField: 'size', scatterColorField: 'color', scatterLabelField: 'label',
  scatterOrderField: 'order', distributionGroupField: 'group', distributionLabelField: 'label',
  treemapSubcategoryField: 'subcategory', sankeyTargetField: 'target', marimekkoWidthField: 'width',
  waterfallGroupField: 'group', rangeLowerField: 'lower', rangeUpperField: 'upper',
  dumbbellStartField: 'start', dumbbellEndField: 'end', butterflyLeftFields: 'left', butterflyRightFields: 'right', intervalGroups: 'intervals',
}
export function bindRoles(kind: ChartKind, roles: Roles, table: TableInput, styles: ChartConfig['seriesStyles']) {
  const { required, optional, maxY } = roleSpec(kind)
  for (const key of required) if (!roles[key]) throw Error(kind + ': missing roles.' + key)
  const columns = new Map(table.columns.map(c => [c.name, c.type]))
  function check(name: string, key: Role, numeric: boolean) {
    if (!columns.has(name)) throw Error('roles.' + key + ': unknown column ' + name)
    if (numeric && columns.get(name) !== 'number') throw Error('roles.' + key + ': expected numeric column ' + name)
  }
  for (const key of Object.keys(roles) as Role[]) {
    if (![...required, ...optional].includes(key)) throw Error(kind + ': incompatible roles.' + key)
    if (key === 'intervals') {
      for (const { main, lower, upper } of roles.intervals!) {
        if (new Set([main, lower, upper]).size !== 3) throw Error('Each interval needs three distinct columns')
        for (const name of [main, lower, upper]) check(name, key, true)
      }
    } else {
      const value = roles[key]!
      for (const name of Array.isArray(value) ? value : [value]) check(name, key, ['y','left','right','size','width','lower','upper','start','end'].includes(key))
    }
  }
  const measures = roles.y ?? (roles.left ? [...roles.left, ...roles.right!] :
    roles.intervals ? [...new Set(roles.intervals.flatMap(g => [g.main, g.lower, g.upper]))] :
    roles.start ? [roles.start, roles.end!] : [roles.lower!, roles.upper!])
  if (new Set(measures).size !== measures.length || measures.length > 20 || measures.length > (roles.series ? 1 : maxY ?? 20)) throw Error(kind + ': invalid number of measures or duplicate columns')
  if (roles.series && (roles.series === roles.x || measures.includes(roles.series))) throw Error('roles.series must be a separate column')
  const xField = roles.x ?? roles.group ?? roles.label ?? measures[0]
  if (isScatterChart(kind) && !['number','date'].includes(columns.get(xField)!)) throw Error('Scatter charts require numeric x values or dates')
  if (roles.x && measures.includes(roles.x)) throw Error('roles.x must be separate from measures')
  if (roles.group && measures.includes(roles.group)) throw Error('roles.group must be separate from measures')
  const selection = { xField, yFields: measures, seriesField: roles.series ?? '' }
  const config: Partial<ChartConfig> = { ...selection, yField: measures[0], preferredDataSelection: selection }
  if (kind === 'dual-axis') {
    config.seriesStyles = { ...styles }
    for (const side of ['left','right'] as const) {
      for (const name of roles[side]!) config.seriesStyles[name] = { ...styles[name], dualAxisSide: side }
    }
  }
  for (const [field, role] of Object.entries(roleParameters)) {
    if (!roles[role] || (kind === 'dual-axis' && field.startsWith('butterfly'))) continue
    if (field.startsWith('scatter') && !isScatterChart(kind)) continue
    if (field.startsWith('distribution') && !isDistributionChart(kind)) continue
    if (field === 'waterfallGroupField' && kind !== 'waterfall') continue
    Object.assign(config, { [field]: roles[role] })
  }
  return { config, measures, xField }
}
