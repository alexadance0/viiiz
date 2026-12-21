import { dualAxisSchema } from '../chart-types/dual-axis/schema'
import { isMapChart } from '../chart-types/map/catalog'
import { isBarChart, isDistributionChart, isPointComparisonChart, usesHorizontalAxes } from '../../core/chartKinds'
import { dualAxisSettings } from '../chart-types/dual-axis/config'
import { z } from 'zod'
import type { ChartConfig, ChartKind, ChartSeriesStyle } from '../../core/types'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import { panelHeadingSizes } from '../editor/model/multiples'
import { colorCategoriesWithPalette } from '../../core/colorEncoding'

const commonKeys = [
  'canvasBackground', 'canvasTheme', 'canvasMarginTop', 'canvasMarginRight', 'canvasMarginBottom', 'canvasMarginLeft',
  'titleSubtitleGap', 'headerPlotGap', 'headerLegendGap', 'legendPlotGap', 'plotFooterGap', 'noteSourceGap',
  'titleText', 'subtitleText', 'noteText', 'sourceText', 'axisTitleText', 'axisLabelText', 'xAxisTitleText', 'yAxisTitleText', 'xAxisLabelText', 'yAxisLabelText', 'legendText', 'valueText', 'directLabelText',
  'showTitle', 'showSubtitle', 'showNote', 'showSource', 'showValues', 'showLegend', 'legendPosition', 'legendMarker', 'legendLabelColorByCategory',
  'showDirectLabels', 'directLabelWrap', 'directLabelMaxWidth', 'directLabelGap', 'showDirectLabelLines', 'directLabelLineWidth', 'directLabelLineType',
  'showXAxisTitle', 'showYAxisTitle', 'showXAxisLabels', 'showYAxisLabels', 'showXAxisLine', 'showYAxisLine',
  'xAxisTitleGap', 'yAxisTitleGap', 'xAxisLabelGap', 'yAxisLabelGap', 'xAxisPosition', 'yAxisPosition',
  'axisLineColor', 'axisLineWidth', 'axisLineType', 'showXTicks', 'showYTicks', 'tickLength',
  'showHorizontalGrid', 'showVerticalGrid', 'gridColor', 'gridWidth', 'gridType', 'showZeroLine', 'zeroLineColor', 'zeroLineWidth', 'zeroLineType',
  'xAxisLabelRotate', 'xAxisLabelOverflow', 'categoryAxisLabelAlignment', 'valueAxisLabelPlacement', 'valueLabelPosition', 'valueLabelMode', 'valueLabelCount', 'valueLabelEnds', 'showValueLabelMarkers', 'valueLabelColorBySeries', 'valueLabelAutoContrast', 'valueLabelHideOverlap',
  'palette', 'paletteName', 'paletteBaseColor', 'paletteReversed', 'paletteGradientColors', 'paletteGradientSteps', 'paletteMonoSteps', 'lineColorDistribution', 'color', 'customFonts',
] as const satisfies readonly (keyof ChartConfig)[]
const sizeKeys = ['canvasPreset', 'canvasWidth', 'canvasHeight'] as const
const specificGroups = {
  'dual-axis': ['dualAxis', 'barWidth', 'barFillColor', 'barValueLabelAbsorption', 'barValueLabelInsidePosition', 'barValueLabelOutsidePosition', 'barValueLabelAbsorptionPadding', 'stepPosition', 'barSeriesGap', 'barFillOpacity', 'barBorderColor', 'barBorderWidth', 'barBorderRadius', 'areaFillOpacity'],
  bar: ['showStackTotals', 'barWidth', 'barFillColor', 'barFillOpacity', 'barBorderColor', 'barBorderWidth', 'barBorderRadius', 'barSeriesGap', 'barValueLabelAbsorption', 'barValueLabelInsidePosition', 'barValueLabelOutsidePosition', 'barValueLabelAbsorptionPadding'],
  butterfly: ['butterflyLeftBarWidth', 'butterflyRightBarWidth'],
  marimekko: ['marimekkoColumnWidth'],
  waterfall: ['waterfallFocusChanges', 'waterfallTotalStyle', 'waterfallStartColor', 'waterfallIncreaseColor', 'waterfallDecreaseColor', 'waterfallTotalColor', 'waterfallConnectorColor', 'waterfallShowConnectors', 'waterfallConnectorWidth', 'waterfallConnectorType', 'waterfallConnectorOpacity', 'waterfallLabelGap'],
  bump: ['bumpSmooth', 'bumpShowStartLabels'],
  slope: ['slopeShowValues', 'slopeShowStartValue', 'slopeShowEndValue', 'slopeShowSeriesNames', 'slopeIncreaseColor', 'slopeDecreaseColor', 'slopeNeutralColor'],
  dumbbell: ['dumbbellShowStartValue', 'dumbbellShowEndValue', 'dumbbellConnectorColor', 'dumbbellConnectorWidth', 'dumbbellConnectorOpacity', 'dumbbellConnectorType', 'dumbbellIncreaseColor', 'dumbbellDecreaseColor', 'dumbbellNeutralColor'],
  movingAverage: ['movingAverageRawOpacity'],
  seasonal: ['seasonalMutedColor', 'seasonalMutedOpacity'],
  area: ['areaFillOpacity', 'streamSmooth', 'intervalFillOpacity', 'intervalFillMode', 'intervalFillColor', 'intervalShowMainValues', 'intervalShowBoundValues'],
  heatmap: ['heatmapLowColor', 'heatmapMidColor', 'heatmapHighColor', 'heatmapShowScale', 'heatmapScalePosition', 'heatmapCellGap', 'heatmapMissingColor'],
  treemap: ['treemapGap', 'treemapGroupGap', 'treemapShowGroupLabels', 'treemapShowLeafLabels', 'treemapShowGroupValues', 'treemapShowLeafValues', 'treemapGroupLabelPosition', 'treemapLabelPosition', 'treemapGroupText', 'treemapLeafText'],
  pie: ['pieInnerRadius', 'pieStartAngle', 'pieLabelPosition', 'pieShowNames'],
  waffle: ['waffleLabelPosition', 'waffleLabelColor', 'waffleLabelBackground', 'waffleShowValues', 'waffleShowUnitLegend', 'waffleUnitLegendPosition', 'waffleUnitLegendText', 'waffleDescriptionText', 'waffleColumns', 'waffleRows', 'waffleGap', 'waffleRadius'],
  map: ['mapShowNames', 'mapBorderColor', 'mapBorderWidth', 'mapTileGap'],
  sankey: ['sankeyNodeWidth', 'sankeyNodeGap', 'sankeyLinkOpacity', 'sankeyCurvature', 'sankeyLinkColor', 'sankeyUniformLinkColor', 'sankeyLabelPosition', 'sankeyCompactLabels', 'sankeyShowNames', 'sankeyLabelColorByCategory'],
  scatter: ['scatterPointSize', 'scatterSizeMin', 'scatterSizeMax', 'scatterOpacity', 'scatterBorderWidth', 'scatterHollow', 'scatterShowLabels', 'scatterLabelPosition', 'scatterConnectionWidth', 'scatterConnectionType', 'scatterConnectionOpacity', 'scatterTrendColor', 'scatterTrendWidth', 'scatterTrendType', 'scatterTrendBandOpacity', 'scatterReferenceColor', 'scatterReferenceWidth', 'scatterReferenceType', 'scatterDiagonalColor', 'scatterDiagonalWidth', 'scatterDiagonalType'],
  distribution: ['distributionHistogramLabels', 'distributionHistogramRangeDecimals', 'distributionPointSize', 'distributionPointOpacity', 'distributionTickWidth', 'distributionWidth', 'distributionSummaryWidth', 'distributionSummaryLength', 'distributionDensityFillOpacity', 'distributionShowLabels', 'distributionLabelPosition'],
} as const satisfies Record<string, readonly (keyof ChartConfig)[]>
function specificKeys(kind: string): readonly (keyof ChartConfig)[] {
  if (kind === 'marimekko' || kind === 'marimekko-absolute') return [...specificGroups.bar, ...specificGroups.marimekko]
  if (kind === 'bar' || kind.endsWith('-bar') || ['butterfly', 'lollipop', 'horizontal-lollipop', 'waterfall'].includes(kind)) return [...specificGroups.bar, ...(kind === 'waterfall' || kind === 'butterfly' ? specificGroups[kind] : [])]
  if (kind.includes('area') || ['stream-graph', 'range-line', 'step-range-line', 'confidence-line'].includes(kind)) return specificGroups.area
  if (kind === 'calendar-heatmap') return specificGroups.heatmap
  if (kind.includes('map') && kind !== 'heatmap' && kind !== 'treemap') return specificGroups.map
  if (['scatter', 'bubble', 'connected-scatter'].includes(kind)) return specificGroups.scatter
  if (kind.startsWith('moving-average-')) return specificGroups.movingAverage
  if (kind === 'seasonal-line') return specificGroups.seasonal
  if (['boxplot', 'violinplot', 'raincloud', 'histogram', 'kde-plot', 'ridgeline', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot', 'barcode-plot'].includes(kind)) return specificGroups.distribution
  if (kind === 'pie' || kind === 'donut') return specificGroups.pie
  return specificGroups[kind as keyof typeof specificGroups] ?? []
}
const appearanceKeys = ['valueLabelMode', 'valueLabelCount', 'valueLabelEnds', 'showValueLabels', 'distributionHistogramLabels', 'distributionHistogramRangeDecimals', 'distributionLabelField', 'distributionLabelPosition', 'scatterLabelField', 'scatterLabelPosition', 'valueLabelAutoContrast', 'barValueLabelAbsorption', 'barValueLabelInsidePosition', 'barValueLabelOutsidePosition', 'barValueLabelAbsorptionPadding', 'showValueLabelMarkers', 'valueLabelPosition', 'valueLabelColorBySeries', 'valueLabelHideOverlap', 'valueText', 'fillOpacity', 'borderColor', 'borderWidth', 'barWidth', 'lineWidth', 'lineType', 'showMarker', 'markerShape', 'markerSize', 'markerFill', 'markerBorder', 'markerBorderWidth'] as const satisfies readonly (keyof ChartSeriesStyle)[]
const textSchema = z.object({ fontFamily: z.string().max(300), size: z.number().min(1).max(500), color: z.string().max(100), weight: z.number().min(1).max(1000), italic: z.boolean(), lineHeight: z.number().min(1).max(500), align: z.enum(['left', 'center', 'right']) })
const number = z.number().finite().min(0).max(10000)
const string = z.string().max(300)
const defaults = createDefaultChartConfig()
const enums: Record<string, string[]> = {
  lineColorDistribution: ['first', 'last', 'direction', 'change'],
  stepPosition: ['start', 'end'], canvasTheme: ['light', 'dark'], legendPosition: ['top', 'bottom', 'left', 'right'], legendMarker: ['auto', 'circle', 'square', 'line', 'diamond', 'triangle'],
  xAxisPosition: ['top', 'bottom'], yAxisPosition: ['left', 'right'], xAxisLabelOverflow: ['auto', 'wrap', 'truncate'], categoryAxisLabelAlignment: ['plot', 'outer'], valueAxisLabelPlacement: ['outside', 'above-grid'],
  distributionHistogramLabels: ['none', 'count', 'range'],
  valueLabelMode: ['auto', 'all', 'ends', 'none'], valueLabelEnds: ['both', 'first', 'last', 'none'], waterfallTotalStyle: ['bar', 'faded'],
  valueLabelPosition: ['auto', 'top', 'inside-top', 'inside-center', 'inside-bottom', 'bottom'], barValueLabelInsidePosition: ['start', 'center', 'end'], barValueLabelOutsidePosition: ['start', 'end'],
  intervalFillMode: ['by-bound', 'custom'], pieLabelPosition: ['outside', 'inside'], sankeyLinkColor: ['source', 'target', 'single'], sankeyLabelPosition: ['outside', 'inside'],
  waffleLabelPosition: ['right', 'inside', 'legend'], waffleLabelColor: ['text', 'category', 'auto'], waffleUnitLegendPosition: ['top', 'bottom', 'left', 'right'], heatmapScalePosition: ['top', 'bottom', 'left', 'right'],
  scatterLabelPosition: ['auto', 'top', 'right', 'bottom', 'left'], distributionLabelPosition: ['top', 'right', 'bottom', 'left'],
  treemapGroupLabelPosition: ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right'],
  treemapLabelPosition: ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right'],
}
const allKeys = [...new Set([...commonKeys, ...sizeKeys, ...Object.values(specificGroups).flat()])]
const validators = Object.fromEntries(allKeys.map((key) => {
  const defaultValue = defaults[key]
  const schema = key === 'valueLabelCount' ? z.number().int().min(1).max(50) : key === 'waterfallTotalStyle' ? z.preprocess((value) => value === 'point' ? 'faded' : value, z.enum(['bar', 'faded'])) : key === 'waterfallFocusChanges' || key === 'waterfallShowConnectors' ? z.boolean() : key === 'dualAxis' ? dualAxisSchema : enums[key] ? z.enum(enums[key]) : key.endsWith('Type') ? z.enum(['solid', 'dashed', 'dotted']) : key.endsWith('Text') ? textSchema
    : key.endsWith('Opacity') ? z.number().min(0).max(1)
    : key === 'waffleColumns' || key === 'waffleRows' ? z.number().min(1).max(100)
    : key === 'paletteGradientSteps' || key === 'paletteMonoSteps' ? z.number().int().positive()
    : key === 'customFonts' ? z.array(z.object({ name: string, dataUrl: z.string().max(12_000_000).regex(/^data:(font\/|application\/)[\w.+-]+;base64,[A-Za-z0-9+/=]+$/), fileName: string.optional(), weight: number.optional(), style: z.enum(['normal', 'italic']).optional() })).max(20)
    : key === 'paletteGradientColors' ? z.union([z.tuple([string, string]), z.tuple([string, string, string])])
    : key === 'palette' ? z.array(z.string().max(100)).min(1)
    : key === 'xAxisLabelRotate' ? z.union([z.literal('auto'), z.union([z.literal(0), z.literal(30), z.literal(45), z.literal(60), z.literal(90)])])
    : typeof defaultValue === 'boolean' || /^(show|mapShow|pieShow|sankeyShow|treemapShow|waffleShow|distributionShow|slopeShow|dumbbellShow|bumpShow)/.test(key) || ['directLabelWrap', 'paletteReversed', 'legendLabelColorByCategory', 'sankeyLabelColorByCategory', 'streamSmooth', 'bumpSmooth', 'scatterHollow', 'scatterShowLabels', 'sankeyCompactLabels', 'waffleLabelBackground', 'barValueLabelAbsorption', 'valueLabelAutoContrast', 'valueLabelHideOverlap'].includes(key) ? z.boolean()
    : typeof defaultValue === 'number' || /(?:Width|Height|Gap|Size|Opacity|Radius|Steps|Columns|Rows|Length|Padding)$/.test(key) ? number
    : string
  return [key, schema.optional()]
}))
const appearanceSchema = z.object({ valueLabelMode: z.enum(['auto', 'all', 'ends', 'none']).optional(), valueLabelCount: z.number().int().min(1).max(50).optional(), fillOpacity: z.number().min(0).max(1).optional(), borderColor: string.optional(), borderWidth: number.optional(), barWidth: number.optional(), lineWidth: number.optional(), lineType: z.enum(['solid', 'dashed', 'dotted']).optional(), showMarker: z.boolean().optional(), markerShape: z.enum(['circle', 'rect', 'roundRect', 'triangle', 'diamond']).optional(), markerSize: number.optional(), markerFill: string.optional(), markerBorder: string.optional(), markerBorderWidth: number.optional() })
const fullAppearanceSchema = appearanceSchema.extend({
  valueLabelEnds: z.enum(['both', 'first', 'last', 'none']).optional(), showValueLabels: z.boolean().optional(),
  distributionHistogramLabels: z.enum(['none', 'count', 'range']).optional(), distributionHistogramRangeDecimals: z.number().int().min(0).max(6).optional(),
  distributionLabelField: string.optional(), distributionLabelPosition: z.enum(['top', 'right', 'bottom', 'left']).optional(),
  scatterLabelField: string.optional(), scatterLabelPosition: z.enum(['auto', 'top', 'right', 'bottom', 'left']).optional(),
  valueLabelAutoContrast: z.boolean().optional(), valueLabelColorBySeries: z.boolean().optional(), valueLabelHideOverlap: z.boolean().optional(),
  barValueLabelAbsorption: z.boolean().optional(), barValueLabelInsidePosition: z.enum(['start', 'center', 'end']).optional(), barValueLabelOutsidePosition: z.enum(['start', 'end']).optional(), barValueLabelAbsorptionPadding: number.optional(),
  showValueLabelMarkers: z.boolean().optional(), valueLabelPosition: z.enum(['auto', 'top', 'inside-top', 'inside-center', 'inside-bottom', 'bottom']).optional(), valueText: textSchema.partial().optional(),
})
const variantSchema = z.object({ sourceKind: z.string().min(1).max(80), style: z.object(validators), seriesAppearance: z.array(fullAppearanceSchema).max(1000) })
export const MAX_TEMPLATE_BYTES = 16_000_000
const templateSchema = z.object({ format: z.literal('viiiz-style-template'), version: z.literal(1), id: z.string().min(1).max(100), preset: z.literal(true).optional(), name: z.string().trim().min(1).max(80), sourceKind: z.string().min(1).max(80), includeSize: z.boolean(), createdAt: z.string().datetime(), updatedAt: z.string().datetime(), style: z.object(validators), seriesAppearance: z.array(fullAppearanceSchema).max(1000), variants: z.array(variantSchema).max(100).optional() })
  .refine((value) => !value.variants || new Set(value.variants.map((variant) => variant.sourceKind)).size === value.variants.length)
  .refine((value) => !value.includeSize || Number(value.style.canvasWidth) > 0 && Number(value.style.canvasHeight) > 0)
  .refine((value) => new TextEncoder().encode(JSON.stringify(value, null, 2)).byteLength <= MAX_TEMPLATE_BYTES)

export interface TemplateVariant { sourceKind: ChartKind; style: Partial<ChartConfig>; seriesAppearance: Partial<ChartSeriesStyle>[] }
export interface ChartTemplate extends TemplateVariant { format: 'viiiz-style-template'; version: 1; id: string; preset?: true; name: string; includeSize: boolean; createdAt: string; updatedAt: string; variants?: TemplateVariant[] }
export function parseTemplate(value: unknown): ChartTemplate { return templateSchema.parse(value) as ChartTemplate }
function appearance(config: ChartConfig, includeSize: boolean, seriesNames: string[]): TemplateVariant {
  const keys = [...commonKeys, ...specificKeys(config.kind), ...(includeSize ? sizeKeys : [])]
  if (config.kind === 'dual-axis') {
    const settings = dualAxisSettings(config)
    config = { ...config, dualAxis: { ...settings, ...Object.fromEntries((['left', 'right'] as const).map((side) => {
      const group = settings[side]
      const axis = Object.fromEntries(Object.entries(group.axis ?? {}).filter(([key]) => !['yAxisScaleType', 'yAxisMin', 'yAxisMax', 'yAxisStep', 'yAxisTitle', 'numberPrefix', 'numberSuffix', 'numberFactor', 'numberOperation', 'numberZeroLabel', 'valueLabelPrefix', 'valueLabelSuffix'].includes(key)))
      return [side, { ...group, axis }]
    })) } }
  }
  return { sourceKind: config.kind, style: Object.fromEntries(keys.filter((key) => config[key] !== undefined || sizeKeys.includes(key as typeof sizeKeys[number])).map((key) => [key, config[key] ?? defaults[key]])), seriesAppearance: seriesNames.map((name) => Object.fromEntries(appearanceKeys.filter((key) => config.seriesStyles[name]?.[key] !== undefined).map((key) => [key, config.seriesStyles[name][key]]))) }
}
export function createTemplate(config: ChartConfig, name: string, includeSize: boolean, seriesNames: string[] = config.yFields): ChartTemplate {
  const now = new Date().toISOString()
  return parseTemplate({ format: 'viiiz-style-template', version: 1, id: crypto.randomUUID(), name, includeSize, createdAt: now, updatedAt: now, ...appearance(config, includeSize, seriesNames) })
}
export type SeriesNamesFor = (config: ChartConfig) => string[]
function compositionAppearance(config: ChartConfig, includeSize: boolean, namesFor: SeriesNamesFor) {
  const seen = new Set<ChartKind>()
  const variants = config.multiples?.panels.flatMap((panel) => {
    if (!panel || seen.has(panel.config.kind)) return []
    seen.add(panel.config.kind)
    return [appearance(panel.config, false, namesFor(panel.config))]
  })
  return { ...appearance(config, includeSize, config.multiples ? [] : namesFor(config)), ...(variants ? { variants } : {}) }
}
export function createCompositionTemplate(config: ChartConfig, name: string, includeSize: boolean, namesFor: SeriesNamesFor): ChartTemplate {
  const base = createTemplate(config, name, includeSize, [])
  return parseTemplate({ ...base, ...compositionAppearance(config, includeSize, namesFor) })
}
export function templateAppearanceSignature(config: ChartConfig, includeSize: boolean, namesFor: SeriesNamesFor): string {
  return JSON.stringify({ ...compositionAppearance(config, includeSize, namesFor), ...(config.multiples ? { panels: config.multiples.panels.map((panel) => panel ? appearance(panel.config, false, namesFor(panel.config)) : null) } : {}) })
}
export function applyTemplate(config: ChartConfig, template: ChartTemplate, seriesNames: string[] = config.yFields, includeSize = template.includeSize): ChartConfig {
  const variant = template.variants?.find((item) => item.sourceKind === config.kind)
  if (variant) template = { ...template, ...variant, style: { ...template.style, ...variant.style } }
  const next = { ...config }
  const specific = specificKeys(config.kind)
  const presetSpecific = isMapChart(config.kind) ? [...specific, ...specificGroups.heatmap] : specific
  const presetResetKeys: (keyof ChartConfig)[] = ['barFillColor', 'barBorderColor', 'valueAxisLabelPlacement', 'showZeroLine', 'zeroLineColor', 'zeroLineWidth']
  const keys = [...commonKeys, ...(template.preset
    ? presetSpecific.filter((key) => template.style[key] !== undefined || presetResetKeys.includes(key))
    : template.sourceKind === config.kind ? specific : []), ...(includeSize && template.includeSize ? sizeKeys : [])]
  for (const key of keys) {
    if (key === 'dualAxis') {
      const current = dualAxisSettings(config), stored = template.style.dualAxis
      if (stored) next.dualAxis = { ...stored, left: { ...stored.left, axis: { ...current.left.axis, ...stored.left.axis } }, right: { ...stored.right, axis: { ...current.right.axis, ...stored.right.axis } } }
    } else if (!template.preset || template.style[key] !== undefined || presetResetKeys.includes(key)) {
      (next as unknown as Record<string, unknown>)[key] = structuredClone(template.style[key] ?? defaults[key])
    }
  }
  if (template.style.palette) {
    next.paletteOriginal = undefined
    if (config.colorEncoding?.mode === 'categories' && next.palette?.length) {
      next.colorEncoding = { ...config.colorEncoding, categories: colorCategoriesWithPalette(config, next.palette) }
    }
  }
  if (config.customFonts?.length || template.style.customFonts?.length) {
    const fonts = [...(config.customFonts ?? []), ...(template.style.customFonts ?? [])]
    next.customFonts = [...new Map(fonts.map((font) => [`${font.name}:${font.weight ?? 400}:${font.style ?? 'normal'}`, structuredClone(font)])).values()]
  }
  if (template.preset) {
    next.showLegend = config.showLegend || seriesNames.length > 1
    if (usesHorizontalAxes(config) && !isDistributionChart(config.kind) && (isBarChart(config.kind) || isPointComparisonChart(config.kind))) {
      next.yAxisPosition = 'left'
      ;[next.showHorizontalGrid, next.showVerticalGrid] = [next.showVerticalGrid, next.showHorizontalGrid]
    }
    if (config.colorEncoding && next.palette?.length) {
      next.colorEncoding = {
        ...(next.colorEncoding ?? config.colorEncoding),
        missingColor: template.style.heatmapMissingColor ?? config.colorEncoding.missingColor,
      }
    }
    if (config.kind === 'dual-axis') {
      const dual = dualAxisSettings(config)
      const scaleStyle = (group: typeof dual.left) => ({
        ...group, axis: { ...group.axis, yAxisLabelText: next.yAxisLabelText, yAxisTitleText: next.yAxisTitleText },
      })
      next.dualAxis = { ...dual, left: scaleStyle(dual.left), right: scaleStyle(dual.right) }
    }
  }
  if (template.preset || template.sourceKind === config.kind) {
    next.seriesStyles = { ...config.seriesStyles }
    seriesNames.forEach((name, index) => {
      const style = { ...config.seriesStyles[name] }
      if (template.preset) delete style.color
      for (const key of appearanceKeys) delete style[key]
      next.seriesStyles[name] = { ...style, ...structuredClone(template.seriesAppearance[index] ?? template.seriesAppearance[0] ?? {}) }
    })
  }
  return next
}
export function applyTemplateToPanel(config: ChartConfig, template: ChartTemplate, seriesNames: string[]): ChartConfig {
  const styled = applyTemplate(config, template, seriesNames, false)
  if (!template.preset && template.variants?.some((variant) => variant.sourceKind === config.kind)) return styled

  for (const key of ['titleText', 'subtitleText'] as const) {
    styled[key].size = Math.min(styled[key].size, config[key].size, panelHeadingSizes[key])
  }
  if (template.preset) {
    if (styled.subtitleText.size === panelHeadingSizes.subtitleText && styled.titleText.size >= 18) styled.subtitleText.size = 15
    for (const key of ['axisTitleText', 'axisLabelText', 'xAxisTitleText', 'yAxisTitleText', 'xAxisLabelText', 'yAxisLabelText', 'legendText', 'valueText', 'directLabelText'] as const) {
      if (styled[key]) styled[key].size = Math.min(styled[key].size, config[key]?.size ?? 12, 14)
    }
    styled.headerPlotGap = Math.min(styled.headerPlotGap ?? 10, config.headerPlotGap ?? 10, 12)
  }
  // A standalone chart's margins and visibility can expand a cell or hide its title.
  for (const key of ['canvasMarginTop', 'canvasMarginRight', 'canvasMarginBottom', 'canvasMarginLeft', 'showTitle', 'showSubtitle', 'showNote', 'showSource'] as const) styled[key] = config[key] as never
  return styled
}

export function applyTemplateToComposition(config: ChartConfig, template: ChartTemplate, namesFor: SeriesNamesFor, includeSize = template.includeSize): ChartConfig {
  if (!config.multiples) return applyTemplate(config, template, namesFor(config), includeSize)
  // Common headings and outer canvas use the document style, not a panel variant.
  const next = applyTemplate(config, { ...template, variants: undefined }, [], includeSize)
  next.multiples = { ...config.multiples, panels: config.multiples.panels.map((panel) => panel
    ? { ...panel, config: applyTemplateToPanel(panel.config, template, namesFor(panel.config)) }
    : null) }
  if (template.preset && next.multiples.sharedHeatmapAppearance) {
    next.multiples.sharedHeatmapAppearance = {
      ...next.multiples.sharedHeatmapAppearance,
      heatmapLowColor: template.style.heatmapLowColor,
      heatmapMidColor: template.style.heatmapMidColor,
      heatmapHighColor: template.style.heatmapHighColor,
      heatmapMissingColor: template.style.heatmapMissingColor,
    }
  }
  return next
}
type Preset = {
  id: string
  name: string
  kind: ChartKind
  fontFamily: string
  background: string
  ink: string
  secondary: string
  grid: string
  axis: string
  palette: string[]
  heatmap: [low: string, mid: string, high: string, missing: string]
  titleSize: number
  lineWidth: number
  style?: Partial<ChartConfig>
}

const presets: Preset[] = [
  {
    id: 'hse', name: 'Аналитика', kind: 'bar', fontFamily: 'HSE Sans, sans-serif',
    background: '#f8f9fb', ink: '#202a39', secondary: '#4d5b6d', grid: '#dbe2eb', axis: '#8c99ac',
    palette: ['#4d83cc', '#287e70', '#97618f', '#a3682d', '#547481', '#b25b60', '#6b64b0'],
    heatmap: ['#dce8f8', '#80a5d9', '#254f90', '#e5e9ef'],
    titleSize: 38, lineWidth: 3, style: { barWidth: 88, barBorderWidth: 1, barBorderColor: '#f8f9fb', showVerticalGrid: true },
  },
  {
    id: 'econs', name: 'Баланс', kind: 'line', fontFamily: 'Onest, sans-serif',
    background: '#edeae5', ink: '#211e1c', secondary: '#534c46', grid: '#c5bdb5', axis: '#80776f',
    palette: ['#4e1742', '#bc6b00', '#343d9b', '#00778d', '#005a46', '#b51e28', '#8a7100', '#ad357f'],
    heatmap: ['#d7e8e7', '#479399', '#005564', '#d9d4cc'],
    titleSize: 37, lineWidth: 3.4, style: { valueAxisLabelPlacement: 'above-grid', showZeroLine: true, zeroLineColor: '#827971', zeroLineWidth: 1 },
  },
  {
    id: 'economist', name: 'Редакционный', kind: 'horizontal-bar', fontFamily: 'Arial, sans-serif',
    background: '#f3f2ed', ink: '#252422', secondary: '#54524a', grid: '#d0cec5', axis: '#747168',
    palette: ['#d3262c', '#727972', '#be6453', '#387580', '#a16b25', '#626a92', '#8b4c72'],
    heatmap: ['#f4dfd7', '#e58676', '#b21924', '#dedbd1'],
    titleSize: 36, lineWidth: 3.2, style: { barWidth: 74 },
  },
  {
    id: 'night', name: 'Полночь', kind: 'line', fontFamily: 'Wix Madefor Text, sans-serif',
    background: '#171d28', ink: '#f1f4fa', secondary: '#b7c2d3', grid: '#394557', axis: '#8290a5',
    palette: ['#7cbdff', '#f4af75', '#68d3b7', '#c5a5ff', '#ef879d', '#dfca70', '#85c9dd'],
    heatmap: ['#273449', '#396d9d', '#a5e0fa', '#313a49'],
    titleSize: 38, lineWidth: 3, style: { canvasTheme: 'dark', barWidth: 72 },
  },
]

export const builtInTemplates = presets.map((preset): ChartTemplate => {
  const text = (style: ChartConfig['titleText'], size: number, color = preset.ink) => ({
    ...style, fontFamily: preset.fontFamily, size, color, align: 'left' as const,
  })
  const axisTitle = text(defaults.axisTitleText, 16)
  const axisLabel = text(defaults.axisLabelText, 15, preset.secondary)
  const [heatmapLowColor, heatmapMidColor, heatmapHighColor, heatmapMissingColor] = preset.heatmap
  const style = {
    canvasTheme: 'light', canvasBackground: preset.background,
    canvasMarginTop: 30, canvasMarginRight: 32, canvasMarginBottom: 27, canvasMarginLeft: 32,
    titleSubtitleGap: 7, headerPlotGap: 22, headerLegendGap: 14, legendPlotGap: 16, plotFooterGap: 18, noteSourceGap: 4,
    titleText: text(defaults.titleText, preset.titleSize), subtitleText: text(defaults.subtitleText, 21, preset.secondary),
    noteText: text(defaults.noteText, 13, preset.secondary), sourceText: text(defaults.sourceText, 13, preset.secondary),
    axisTitleText: axisTitle, xAxisTitleText: axisTitle, yAxisTitleText: axisTitle,
    axisLabelText: axisLabel, xAxisLabelText: axisLabel, yAxisLabelText: axisLabel,
    legendText: text(defaults.legendText, 15), valueText: text(defaults.valueText, 15),
    directLabelText: text(defaults.legendText, 15),
    showTitle: true, showSubtitle: true, showNote: true, showSource: true,
    xAxisPosition: 'bottom', yAxisPosition: 'left',
    legendPosition: 'top', legendMarker: 'auto', showDirectLabels: false,
    showXAxisLine: true, showYAxisLine: false, showXTicks: false, showYTicks: false,
    showHorizontalGrid: true, showVerticalGrid: false, gridColor: preset.grid, gridWidth: 1,
    xAxisLabelGap: 8, yAxisLabelGap: 8, xAxisLabelRotate: 'auto', xAxisLabelOverflow: 'auto',
    axisLineColor: preset.axis, axisLineWidth: 1,
    color: preset.palette[0], palette: preset.palette, paletteName: 'custom', paletteReversed: false,
    barWidth: 76, barBorderWidth: 0, barFillOpacity: 1, barSeriesGap: 16,
    areaFillOpacity: .68, intervalFillOpacity: .22, distributionDensityFillOpacity: .3,
    heatmapLowColor, heatmapMidColor, heatmapHighColor, heatmapMissingColor, heatmapCellGap: 1,
    mapBorderColor: preset.background, mapBorderWidth: .7,
    waterfallIncreaseColor: preset.palette[0], waterfallDecreaseColor: preset.palette[4],
    waterfallStartColor: preset.palette[1], waterfallTotalColor: preset.palette[1], waterfallConnectorColor: preset.axis,
    ...preset.style,
  } satisfies Partial<ChartConfig>
  const date = '2026-01-01T00:00:00.000Z'
  return parseTemplate({
    format: 'viiiz-style-template', version: 1, id: `builtin:${preset.id}`, name: preset.name, preset: true,
    sourceKind: preset.kind, includeSize: false, createdAt: date, updatedAt: date, style,
    seriesAppearance: [{ lineWidth: preset.lineWidth }],
  })
})
