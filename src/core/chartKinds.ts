import { isMapChart } from '../features/chart-types/map/catalog'
import type { ChartConfig, ChartKind, ColumnType } from './types'

export const heatmapGridDefaults = { showHorizontalGrid: false, showVerticalGrid: false } as const
export const heatmapAxisLineDefaults = { showXAxisLine: false, showYAxisLine: false, showXTicks: false, showYTicks: false } as const

const distributionKinds: ChartKind[] = ['boxplot', 'violinplot', 'raincloud', 'histogram', 'kde-plot', 'ridgeline', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot', 'barcode-plot']
export const isDistributionChart = (kind: ChartKind) => distributionKinds.includes(kind)
export const isObservationPlot = (kind: ChartKind) => kind === 'beeswarm' || kind === 'strip-plot' || kind === 'jitter-plot' || kind === 'counts-plot' || kind === 'barcode-plot'
const distributionWidths: Partial<Record<ChartKind, number>> = {
  boxplot: 48, violinplot: 72, raincloud: 82, ridgeline: 76,
  beeswarm: 72, 'strip-plot': 32, 'jitter-plot': 58, 'counts-plot': 44, 'barcode-plot': 56,
}
const distributionPointSizes: Partial<Record<ChartKind, number>> = {
  boxplot: 8, violinplot: 8, raincloud: 7, beeswarm: 8, 'strip-plot': 7, 'jitter-plot': 7, 'counts-plot': 8,
}
export const distributionVisualDefaults = (kind: ChartKind): Partial<ChartConfig> => ({
  distributionWidth: distributionWidths[kind] ?? 72,
  distributionPointSize: distributionPointSizes[kind] ?? 8,
  distributionShowMedian: !isObservationPlot(kind),
  distributionSummaryWidth: kind === 'violinplot' || kind === 'ridgeline' ? 2.5 : 3,
  distributionSummaryLength: 100,
  ...(kind === 'raincloud' ? { distributionRaincloudPointMode: 'overlay' as const } : {}),
})
export const isScatterChart = (kind: ChartKind): kind is 'scatter' | 'bubble' | 'connected-scatter' => kind === 'scatter' || kind === 'bubble' || kind === 'connected-scatter'
export const isLollipopChart = (kind: ChartKind) => kind === 'lollipop' || kind === 'horizontal-lollipop'
export const isMarimekkoChart = (kind: ChartKind) => kind === 'marimekko' || kind === 'marimekko-absolute'
export const isAbsoluteMarimekko = (config: Pick<ChartConfig, 'kind' | 'marimekkoMode'>) => config.kind === 'marimekko-absolute' || config.kind === 'marimekko' && config.marimekkoMode === 'absolute'
export const isHorizontalBarChart = (kind: ChartKind) => kind === 'horizontal-bar' || kind === 'butterfly' || kind === 'horizontal-stacked-bar' || kind === 'horizontal-normalized-stacked-bar' || kind === 'horizontal-lollipop'
export const isPairedComparisonChart = (kind: ChartKind) => kind === 'dumbbell' || kind === 'arrow-plot'
export const isPointComparisonChart = (kind: ChartKind) => kind === 'dot-plot' || isPairedComparisonChart(kind)
export const isHorizontalChart = (kind: ChartKind) => isPointComparisonChart(kind) || isHorizontalBarChart(kind)
export const usesHorizontalAxes = (config: Pick<ChartConfig, 'kind' | 'barOrientation' | 'dumbbellOrientation' | 'distributionOrientation'>) => isPointComparisonChart(config.kind)
  ? (config.dumbbellOrientation ?? 'horizontal') === 'horizontal'
  : isDistributionChart(config.kind)
    ? (config.distributionOrientation ?? 'horizontal') === 'horizontal'
  : isHorizontalChart(config.kind) || isBarChart(config.kind) && config.barOrientation === 'horizontal'
export const isBarChart = (kind: ChartKind) => isMarimekkoChart(kind) || kind === 'bar' || kind === 'stacked-bar' || kind === 'normalized-stacked-bar' || kind === 'waterfall' || kind === 'lollipop' || isHorizontalBarChart(kind)
export const isAreaChart = (kind: ChartKind) => kind === 'area' || kind === 'stacked-area' || kind === 'normalized-stacked-area' || kind === 'stream-graph'
export const supportsDateLineInset = (kind: ChartKind) => kind === 'line' || kind === 'spline' || kind === 'step-line'
export const isLineLikeChart = (kind: ChartKind) => kind === 'bump' || kind === 'indexed-line' || kind === 'seasonal-line' || kind === 'line' || kind === 'spline' || kind === 'step-line' || kind === 'moving-average-line' || kind === 'moving-average-scatter' || kind === 'slope' || kind === 'range-line' || kind === 'step-range-line' || kind === 'confidence-line' || isAreaChart(kind)
export const usesInlineLineVariantSettings = (kind: ChartKind) => kind === 'step-line' || kind === 'indexed-line' || kind === 'seasonal-line' || kind === 'bump'
export const supportsIrregularPointConnections = (kind: ChartKind) => ['line', 'spline', 'step-line', 'indexed-line', 'area', 'dual-axis'].includes(kind)
export const supportsValueLabelsAboveGrid = (config: ChartConfig) => config.kind === 'dual-axis' || isScatterChart(config.kind)
  || (config.kind === 'slope' ? config.yAxisScaleType !== 'log' : isLineLikeChart(config.kind))
  || config.kind === 'waterfall'
  || (isBarChart(config.kind) || isPointComparisonChart(config.kind)) && !usesHorizontalAxes(config)
  || config.kind === 'histogram' || config.kind === 'kde-plot'
  || isDistributionChart(config.kind) && !usesHorizontalAxes(config)
export const isStackedBarChart = (kind: ChartKind) => isMarimekkoChart(kind) || kind === 'stacked-bar' || kind === 'normalized-stacked-bar' || kind === 'butterfly' || kind === 'horizontal-stacked-bar' || kind === 'horizontal-normalized-stacked-bar'
export const isStackedAreaChart = (kind: ChartKind) => kind === 'stacked-area' || kind === 'normalized-stacked-area' || kind === 'stream-graph'
export const isStackedChart = (kind: ChartKind) => isStackedBarChart(kind) || isStackedAreaChart(kind)
export const isNormalizedStackedChart = (kind: ChartKind) => kind === 'marimekko' || kind === 'normalized-stacked-bar' || kind === 'horizontal-normalized-stacked-bar' || kind === 'normalized-stacked-area'
export const chartUsesAggregation = (kind: ChartKind) => !isMapChart(kind) && !isScatterChart(kind) && !isDistributionChart(kind)

export const isPieChart = (kind: ChartKind): kind is 'pie' | 'donut' => kind === 'pie' || kind === 'donut'

export const isCompositionChart = (kind: ChartKind) => isPieChart(kind) || kind === 'waffle'

// Bar and line charts bind X to the category even when rotated.
// Distribution charts bind X and Y to the physical screen axes.
type AxisConfig = Pick<ChartConfig, 'kind' | 'barOrientation' | 'dumbbellOrientation' | 'distributionOrientation'>
export function gridDefaults(config: AxisConfig) {
  const { kind } = config
  if (kind === 'heatmap' || kind === 'stream-graph') return heatmapGridDefaults
  if (isScatterChart(kind)) return { showHorizontalGrid: true, showVerticalGrid: true }
  // Histograms and density curves encode frequency perpendicular to the sample axis.
  const horizontal = kind === 'histogram' || kind === 'kde-plot' ? !usesHorizontalAxes(config) : usesHorizontalAxes(config)
  if (isMarimekkoChart(kind) && !horizontal) return heatmapGridDefaults
  return { showHorizontalGrid: !horizontal, showVerticalGrid: horizontal }
}

export function axisDefaults(config: AxisConfig, xType?: ColumnType) {
  const { kind } = config
  if (kind === 'heatmap') return heatmapAxisLineDefaults
  if (isDistributionChart(kind)) {
    const horizontal = usesHorizontalAxes(config)
    return { showXAxisLine: horizontal, showYAxisLine: !horizontal, showXTicks: horizontal, showYTicks: !horizontal }
  }
  const continuous = xType === 'date' || xType === 'number'
  return {
    showXAxisLine: true, showYAxisLine: isScatterChart(kind),
    showXTicks: isScatterChart(kind) || (continuous && !isMarimekkoChart(kind)),
    showYTicks: false,
  }
}
