import { z } from 'zod'
import type { ChartConfig, ChartKind } from '../core/types'
import { supportsDateLineInset, supportsIrregularPointConnections } from '../core/chartKinds'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { roleParameters, roleSpec } from './roles'
import { descriptions } from './descriptions'
import generated from './catalog.generated.json' with { type: 'json' }

export const createKinds = z.enum(Object.keys(generated.charts) as [ChartKind, ...ChartKind[]])
type Field = { schema: z.core.JSONSchema.JSONSchema; description?: string; deprecated?: boolean }
const catalog: Record<string, Field> = (generated.catalog satisfies Record<keyof ChartConfig, unknown>) as unknown as Record<string, Field>
const charts = generated.charts satisfies Record<ChartKind, unknown>
const defaults = createDefaultChartConfig()
const parameters: Record<string, string> = {
  ...Object.fromEntries(Object.entries(roleParameters).map(([field, role]) => [field, 'roles.' + role])),
  kind: 'kind', title: 'title', source: 'source', xField: 'xLabel', yField: 'yLabel', yFields: 'yLabels',
}
const internal = new Set(['heatmapYField', 'preferredDataSelection', 'minimumPlotInsets', 'sharedXPointInset',
  'waffleCellLayout', 'distributionFrequencyDomain', 'paletteOriginal', 'annotationLayout'])
const editorOnly = new Set(['panelReferenceLines', 'multiples', 'dataSourceIds', 'seriesMappings', 'sourceMappings',
  'facetFilters', 'facetSharedX', 'customFonts', 'titleHtml', 'subtitleHtml', 'noteHtml', 'sourceHtml'])

function groupFor(key: string) {
  const special = key.match(/^(waterfall|marimekko|butterfly|stream|dumbbell|slope|bump|seasonal|movingAverage|heatmap|waffle|pie|map|sankey|treemap|scatter|distribution|interval|dualAxis)/)
  if (special) return special[1]
  if (/^(calendar|colorScale)/.test(key)) return 'heatmap'
  if (/^(rangeLower|rangeUpper)/.test(key)) return 'interval'
  if (/^(canvas|autoFit|minimumPlot|titleSubtitleGap|headerPlotGap|headerLegendGap|legendPlotGap|plotFooterGap|noteSourceGap)/.test(key)) return 'canvas'
  if (/directLabel/i.test(key)) return 'directLabels'
  if (/legend/i.test(key)) return 'legend'
  if (/^(bar|area|line)/.test(key)) return key.match(/^(bar|area|line)/)![1]
  if (/^(annotation|decoration)/.test(key)) return 'annotations'
  if (/grid|zeroLine/i.test(key)) return 'grid'
  if (/^number|Affix|^xAxisNumber|^valueLabel(Prefix|Suffix)/.test(key)) return 'numbers'
  if (/axis|ticks|tickLength|^date|categoryLabel/i.test(key)) return 'axes'
  if (/^palette|^color/.test(key)) return 'colors'
  if (/valueLabel|^showValues|^valueText|^showStackTotals/i.test(key)) return 'values'
  if (/Styles$|^seriesOrder/.test(key)) return 'series'
  if (/title|note|source$|customFonts/i.test(key)) return 'text'
  return 'data'
}

// These are chart families, not a claim that every control is visible with every data binding.
function applies(key: string, group: string, kind: ChartKind) {
  const { features } = charts[kind]
  const role = roleParameters[key as keyof ChartConfig]
  if (role) {
    const { required, optional } = roleSpec(kind)
    if (![...required, ...optional].includes(role)) return false
  }
  if (key === 'connectIrregularPoints') return supportsIrregularPointConnections(kind)
  if (key === 'stepPosition') return kind === 'step-line' || kind === 'step-range-line'
  if (key === 'indexBaseXValue') return kind === 'indexed-line'
  if (key === 'lineInset') return supportsDateLineInset(kind)
  if (key === 'showStackTotals') return kind.includes('stacked')
  if (/^scatterSize/.test(key)) return kind === 'bubble'
  if (/^scatter(Order|Connection)/.test(key)) return kind === 'connected-scatter'
  if (key.startsWith('calendar')) return kind === 'calendar-heatmap'
  switch (group) {
    case 'directLabels': return features.directLabels
    case 'bar': return features.barLayout
    case 'area': return features.areaLayout
    case 'scatter': return features.scatterLayout
    case 'distribution': return features.distributionLayout
    case 'dualAxis': return kind === 'dual-axis'
    case 'movingAverage': return kind.startsWith('moving-average')
    case 'interval': return kind.includes('range-line') || kind === 'confidence-line'
    case 'pie': return kind === 'pie' || kind === 'donut'
    case 'heatmap': return kind.includes('heatmap') || kind.includes('map-')
    case 'map': return kind.includes('map-')
    case 'dumbbell': return ['dumbbell','arrow-plot','dot-plot'].includes(kind)
    case 'waterfall': case 'marimekko': case 'stream': case 'butterfly': case 'bump':
    case 'slope': case 'seasonal': case 'treemap': case 'sankey': case 'waffle': return kind.startsWith(group)
    default: return true
  }
}

const examples: Record<string, unknown> = {
  seriesStyles: { 'Доллар США': { color: '#0072B2', showMarker: true, markerShape: 'diamond', markerSize: 8, lineType: 'dashed', lineWidth: 3 } },
  legendItemOverrides: { 'Доллар США': { label: 'USD', visible: true } },
  annotations: [{ id: 'a1', x: 100, y: 80, width: 180, fontFamily: 'Arial', fontSize: 16, backgroundColor: '#ffffff', borderColor: '#ffffff', textAlign: 'left', fragments: [{ id: 'f1', text: 'Рост', color: '#222222', bold: true, italic: false }] }],
  decorations: [{ id: 'd1', type: 'arrow', x: 80, y: 80, width: 60, height: 40, color: '#222222', opacity: 1, lineWidth: 2, lineType: 'solid' }],
  numberSuffix: '%', xAxisStep: 5, legendMarker: 'circle', legendPosition: 'bottom', showDirectLabels: true,
  lineInset: { xField: 'Дата', from: 1704067200000, to: 1711929600000, frame: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 } },
}
export const inventory = Object.entries(catalog).map(([key, field]) => {
  const name = key as keyof ChartConfig
  const group = groupFor(key)
  const kinds = createKinds.options.filter(kind => applies(key, group, kind))
  const access = Object.hasOwn(parameters, key) ? 'parameter' : field.deprecated ? 'deprecated' :
    internal.has(key) ? 'internal' : editorOnly.has(key) || !kinds.length ? 'editor' : 'settings'
  return { key, group, access, createKinds: access === 'settings' || access === 'parameter' ? kinds : [], description: descriptions[name] ?? field.description ?? key.replace(/([A-Z])/g, ' $1'),
    parameter: parameters[key], editorDefault: defaults[name], example: examples[key], schema: field.schema }
})
const byKey = new Map(inventory.map(item => [item.key, item]))
const validators = new Map<string, z.ZodType>()

export function validateSettings(settings: Record<string, unknown>, kind: ChartKind) {
  for (const [key, value] of Object.entries(settings)) {
    const item = byKey.get(key)
    if (!item || item.access !== 'settings' || !applies(key, item.group, kind)) {
      throw new Error('Unsupported or protected chart setting: ' + key + (item?.parameter ? '. Use ' + item.parameter : ' for ' + kind))
    }
    const validator = validators.get(key) ?? z.fromJSONSchema(item.schema)
    validators.set(key, validator)
    const result = validator.safeParse(value)
    if (!result.success) {
      const issue = result.error.issues[0]
      throw new Error([key, ...issue.path].join('.') + ': ' + issue.message)
    }
  }
}

export const settingsInput = {
  kind: createKinds.optional().describe('Editor chart family. Only createKinds can be created.'),
  group: z.string().min(1).max(80).optional(),
  query: z.string().trim().min(1).max(100).optional().describe('Russian or English name, including nested fields such as markerShape'),
  keys: z.array(z.string().min(1).max(100)).min(1).max(20).optional().describe('Exact top-level keys, e.g. seriesStyles'),
  access: z.enum(['settings','parameter','editor','internal','deprecated']).optional(),
  offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(30).optional(),
}
type Query = z.infer<z.ZodObject<typeof settingsInput>>
const hints = 'Use only access=settings for create_chart.settings. parameter uses a separate argument. With table, use list_chart_types(kind) for roles instead of xLabel or yLabel(s). editor, internal and deprecated are reference only. editorDefault is the base editor value before data and MCP overrides. Missing default means unset. Kinds indicate families, visibility also depends on data. Nested ChartConfig refers to this catalog.'
export function lookupSettings({ kind, group, query, keys, access, offset = 0, limit = 12 }: Query) {
  const term = query?.toLowerCase()
  const matches = inventory.filter(item => (!kind || applies(item.key, item.group, kind)) &&
    (!group || item.group === group) && (!keys || keys.includes(item.key)) && (!access || item.access === access) &&
    (!term || [item.key, item.description, item.group, JSON.stringify(item.schema)].join(' ').toLowerCase().includes(term)))
  const groups: Record<string, number> = {}
  for (const item of matches) groups[item.group] = (groups[item.group] ?? 0) + 1
  const page: typeof inventory = []
  let size = 0
  for (const item of matches.slice(offset, offset + limit)) {
    size += JSON.stringify(item).length
    if (size > 16000 && page.length) break
    page.push(item)
  }
  return { total: matches.length, groups, createKinds: createKinds.options, chart: kind && { ...charts[kind], roles: roleSpec(kind) }, hints,
    unknownKeys: keys?.filter(key => !byKey.has(key)), offset, nextOffset: offset + page.length < matches.length ? offset + page.length : null, items: page }
}
