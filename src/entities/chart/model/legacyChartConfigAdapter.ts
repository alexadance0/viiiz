import { barSeriesGap } from '../../../core/chartLabels'
import type { ChartConfig, DataTable } from '../../../core/types'
import { isMapChart, isTileMapChart, mapPresetForKind } from '../../../features/chart-types/map/catalog'
import { isScatterChart, isPointComparisonChart, isAreaChart, isDistributionChart, isHorizontalChart, isMarimekkoChart, isAbsoluteMarimekko, isNormalizedStackedChart, isStackedChart } from '../../../core/chartKinds'
import { DEFAULT_CANVAS } from './defaults'
import { compositionSpacing } from '../../../features/chart-layout/spacing'
import type { ChartSpec } from './ChartSpec'
import type { ChartDocument } from './ChartDocument'

export function chartSpecFromLegacy(config: ChartConfig): ChartSpec {
  if (config.kind === 'dual-axis') return { family: 'dual-axis', kind: config.kind }
  if (isMarimekkoChart(config.kind)) return { family: 'bar', kind: config.kind, orientation: config.barOrientation ?? 'vertical', stacking: isAbsoluteMarimekko(config) ? 'stacked' : 'normalized', width: 100, seriesGap: 0 }
  if (config.kind === 'waffle') return { family: 'waffle', kind: config.kind, columns: Math.min(100, Math.max(1, Math.round(config.waffleColumns ?? 10))), rows: Math.min(100, Math.max(1, Math.round(config.waffleRows ?? 10))) }
  if (config.kind === 'pie' || config.kind === 'donut') return { family: 'pie', kind: config.kind, innerRadius: config.kind === 'pie' ? 0 : Math.min(85, Math.max(10, config.pieInnerRadius ?? 55)) / 100 }
  if (config.kind === 'waterfall') return { family: 'waterfall', kind: config.kind, showTotal: config.waterfallShowTotal ?? true, labelContent: config.waterfallLabelContent ?? 'change' }
  if (config.kind === 'butterfly') return { family: 'butterfly', kind: config.kind, categoryPlacement: config.butterflyCategoryPosition ?? 'center' }
  if (config.kind === 'lollipop' || config.kind === 'horizontal-lollipop') return { family: 'lollipop', kind: config.kind, orientation: config.kind === 'horizontal-lollipop' ? 'horizontal' : 'vertical' }
  if (isPointComparisonChart(config.kind)) return { family: config.kind as 'dumbbell' | 'dot-plot' | 'arrow-plot', kind: config.kind, orientation: config.dumbbellOrientation ?? 'horizontal', startField: config.dumbbellStartField, endField: config.dumbbellEndField }
  if (config.kind === 'heatmap' || config.kind === 'calendar-heatmap') return { family: 'heatmap', kind: config.kind, scale: config.heatmapScaleMode ?? 'diverging', scalePosition: config.heatmapScalePosition ?? 'right' }
  if (isMapChart(config.kind)) return { family: 'map', kind: config.kind, preset: mapPresetForKind(config.kind), showNames: config.mapShowNames ?? isTileMapChart(config.kind) }
  if (config.kind === 'sankey') return { family: 'sankey', kind: config.kind, targetField: config.sankeyTargetField, nodeWidth: config.sankeyNodeWidth ?? 10, nodeGap: config.sankeyNodeGap ?? 24, linkOpacity: config.sankeyLinkOpacity ?? .45, curvature: config.sankeyCurvature ?? .5 }
  if (config.kind === 'treemap') return { family: 'treemap', kind: config.kind, subcategoryField: config.treemapSubcategoryField, groupGap: config.treemapGroupGap ?? 5, leafGap: config.treemapGap ?? 2 }
  if (isDistributionChart(config.kind)) return { family: 'distribution', kind: config.kind, orientation: config.distributionOrientation ?? 'horizontal', layout: config.distributionLayoutMode ?? 'measures' }
  if (isScatterChart(config.kind)) return { family: 'scatter', kind: config.kind, bubble: config.kind === 'bubble', sizeField: config.scatterSizeField, colorField: config.scatterColorField, ...(config.kind === 'connected-scatter' ? { orderField: config.scatterOrderField, orderDirection: config.scatterOrderDirection ?? 'asc' } : {}) }
  if (config.kind === 'slope') return { family: 'slope', kind: config.kind, showValues: config.slopeShowValues ?? true, ...(config.slopeShowStartValue !== undefined && { showStartValue: config.slopeShowStartValue }), ...(config.slopeShowEndValue !== undefined && { showEndValue: config.slopeShowEndValue }), showSeriesNames: config.slopeShowSeriesNames ?? true, showInternalValueLabels: config.showYAxisLabels ?? true }
  if (isAreaChart(config.kind)) return { family: 'area', kind: config.kind, stacking: isNormalizedStackedChart(config.kind) ? 'normalized' : isStackedChart(config.kind) ? 'stacked' : 'none', fillOpacity: config.areaFillOpacity ?? 1 }
  if (config.kind === 'range-line' || config.kind === 'step-range-line' || config.kind === 'confidence-line') return { family: 'interval', kind: config.kind, variant: config.kind }
  if (config.kind === 'moving-average-line' || config.kind === 'moving-average-scatter') return { family: 'smoothing', kind: config.kind, variant: config.kind }
  if (config.kind === 'bump') return { family: 'line', kind: config.kind, variant: config.kind, missing: config.missingMode, rankMode: config.bumpMode ?? 'value', rankDirection: config.bumpRankDirection ?? 'desc' }
  if (config.kind.includes('line')) return { family: 'line', kind: config.kind, variant: config.kind, missing: config.missingMode }
  if (config.kind.includes('bar')) return { family: 'bar', kind: config.kind, orientation: isHorizontalChart(config.kind) || config.barOrientation === 'horizontal' ? 'horizontal' : 'vertical', stacking: isNormalizedStackedChart(config.kind) ? 'normalized' : isStackedChart(config.kind) ? 'stacked' : 'none', width: config.barWidth ?? 68, seriesGap: barSeriesGap(config.barSeriesGap) }
  return { family: 'custom', kind: config.kind }
}

export function chartDocumentFromLegacy(table: DataTable, config: ChartConfig): ChartDocument {
  return {
    version: 1,
    canvas: { width: config.canvasWidth ?? DEFAULT_CANVAS.width, height: config.canvasHeight ?? DEFAULT_CANVAS.height, background: config.canvasBackground ?? DEFAULT_CANVAS.background },
    composition: compositionSpacing(config),
    theme: { palette: config.palette ?? [config.color], fontFamily: config.titleText.fontFamily },
    data: { table, xField: config.xField, yFields: config.yFields, seriesField: config.seriesField },
    chart: chartSpecFromLegacy(config),
    annotations: config.annotations,
    decorations: config.decorations ?? [],
    overrides: { elementStyles: config.elementStyles, seriesStyles: config.seriesStyles, categoryLabelOverrides: config.categoryLabelOverrides, canvasTextOverrides: config.canvasTextOverrides },
  }
}
