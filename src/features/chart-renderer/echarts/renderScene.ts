import { isMarimekkoChart } from '../../../core/chartKinds'
import { containNativeValueLabels } from '../../chart-layout/valueLabelBounds'
import { resolveDualAxisScene, type ResolvedDualAxisScene } from '../../chart-types/dual-axis/layout'
import { renderDualAxisScene } from './renderDualAxisScene'
import type { NativeDualAxisScene } from '../../../entities/chart/model/ChartScene'
import { styleChartTooltip } from './chartTooltip'
import { applyCanvasTextOverrides } from './canvasTextOverrides'
import { renderAxisRules } from './renderAxisRules'
import { renderStreamScene } from './renderStreamScene'
import { prepareDirectLabelLayout } from '../../chart-layout/directLabelLayout'
import { resolveNativeMapScene } from '../../chart-types/map/layout'
import { renderMapScene } from './renderMapScene'
import type { NativeMapChartScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativeSankeyScene } from '../../chart-types/sankey/layout'
import { renderSankeyScene } from './renderSankeyScene'
import type { NativeSankeyChartScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativeWaffleScene, renderWaffleScene } from './renderWaffleScene'
import type { NativeWaffleChartScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativePieScene } from '../../chart-types/pie/layout'
import { renderPieScene } from './renderPieScene'
import type { NativePieChartScene } from '../../../entities/chart/model/ChartScene'
import type { ChartScene, NativeButterflyChartScene, NativeComparisonStemChartScene, NativeDistributionChartScene, NativeHeatmapChartScene, NativeSlopeChartScene, NativeTreemapChartScene, NativeWaterfallChartScene, NativeXYChartScene, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativeCartesianScene } from '../../chart-types/bar/layout'
import { renderNativeBarScene } from './renderBarScene'
import { renderMarimekkoScene } from './renderMarimekkoScene'
import { renderNativePointScene } from './renderLineAreaScene'
import type { ResolvedNativeBarScene } from './renderBarScene'
import type { ResolvedPointScene } from './renderLineAreaScene'
import { resolveNativeSlopeScene } from '../../chart-types/slope/layout'
import { renderNativeSlopeScene } from './renderSlopeScene'
import { renderSmoothingScene, type ResolvedSmoothingScene } from './renderSmoothingScene'
import { renderIntervalScene, type ResolvedIntervalScene } from './renderIntervalScene'
import { resolveNativeXYScene } from '../../chart-types/xy/layout'
import { renderXYScene } from './renderXYScene'
import { resolveNativeDistributionScene } from '../../chart-types/distribution/layout'
import { renderDistributionScene } from './renderDistributionScene'
import { resolveNativeComparisonStemScene } from '../../chart-types/comparison-stem/layout'
import { renderComparisonStemScene } from './renderComparisonStemScene'
import { resolveNativeWaterfallScene } from '../../chart-types/waterfall/layout'
import { renderWaterfallScene } from './renderWaterfallScene'
import { resolveNativeButterflyScene } from '../../chart-types/butterfly/layout'
import { renderButterflyScene } from './renderButterflyScene'
import { resolveNativeHeatmapScene } from '../../chart-types/heatmap/layout'
import { renderHeatmapScene } from './renderHeatmapScene'
import { resolveNativeTreemapScene } from '../../chart-types/treemap/layout'
import { renderTreemapScene } from './renderTreemapScene'

export function resolveNativeScene(scene: ChartScene | ResolvedScene): ResolvedScene {
  if (scene.plot.kind === 'dual-axis') return 'geometry' in scene ? scene : resolveDualAxisScene(scene as NativeDualAxisScene)
  scene = prepareDirectLabelLayout(scene)
  return 'geometry' in scene ? scene : scene.plot.kind === 'map' ? resolveNativeMapScene(scene as NativeMapChartScene) : scene.plot.kind === 'sankey' ? resolveNativeSankeyScene(scene as NativeSankeyChartScene) : scene.plot.kind === 'waffle' ? resolveNativeWaffleScene(scene as NativeWaffleChartScene) : scene.plot.kind === 'pie' ? resolveNativePieScene(scene as NativePieChartScene) : scene.plot.kind === 'slope' ? resolveNativeSlopeScene(scene as NativeSlopeChartScene) : scene.plot.kind === 'xy' ? resolveNativeXYScene(scene as NativeXYChartScene) : scene.plot.kind === 'distribution' ? resolveNativeDistributionScene(scene as NativeDistributionChartScene) : scene.plot.kind === 'comparison-stem' ? resolveNativeComparisonStemScene(scene as NativeComparisonStemChartScene) : scene.plot.kind === 'waterfall' ? resolveNativeWaterfallScene(scene as NativeWaterfallChartScene) : scene.plot.kind === 'butterfly' ? resolveNativeButterflyScene(scene as NativeButterflyChartScene) : scene.plot.kind === 'heatmap' ? resolveNativeHeatmapScene(scene as NativeHeatmapChartScene) : scene.plot.kind === 'treemap' ? resolveNativeTreemapScene(scene as NativeTreemapChartScene) : resolveNativeCartesianScene(scene)
}

export function renderScene(scene: ChartScene | ResolvedScene): Record<string, unknown> {
  const resolved = resolveNativeScene(scene)
  const option = renderResolvedScene(resolved)
  // Grid alignment already reserves labels; ECharts must preserve those shared bounds.
  if (resolved.compatibilityConfig.minimumPlotInsets && option.grid) {
    for (const grid of (Array.isArray(option.grid) ? option.grid : [option.grid]) as Array<Record<string, unknown>>) grid.outerBoundsMode = 'none'
  }
  containNativeValueLabels(option, resolved.geometry.plot, resolved.compatibilityConfig.valueLabelHideOverlap ?? true)
  renderAxisRules(option, resolved)
  styleChartTooltip(option)
  if (resolved.compatibilityConfig.legendLabelColorByCategory) {
    const legends = (Array.isArray(option.legend) ? option.legend : [option.legend]) as Array<{ data?: Array<{ itemStyle?: { color?: string }; textStyle?: Record<string, unknown> }> } | undefined>
    for (const legend of legends) if (legend?.data) legend.data = legend.data.map((item) => ({ ...item, textStyle: { ...item.textStyle, color: item.itemStyle?.color } }))
  }
  applyCanvasTextOverrides(option, resolved)
  return option
}

function renderResolvedScene(resolved: ResolvedScene): Record<string, unknown> {
  if (resolved.plot.kind === 'dual-axis') return renderDualAxisScene(resolved as ResolvedDualAxisScene)
  if (resolved.plot.kind === 'map') return renderMapScene(resolved as ReturnType<typeof resolveNativeMapScene>)
  if (resolved.plot.kind === 'sankey') return renderSankeyScene(resolved as ReturnType<typeof resolveNativeSankeyScene>)
  if (resolved.plot.kind === 'waffle') return renderWaffleScene(resolved as ResolvedScene & NativeWaffleChartScene)
  if (resolved.plot.kind === 'pie') return renderPieScene(resolved as ResolvedScene & NativePieChartScene)
  if (resolved.plot.kind === 'bar') return isMarimekkoChart(resolved.compatibilityConfig.kind) ? renderMarimekkoScene(resolved as ResolvedNativeBarScene) : renderNativeBarScene(resolved as ResolvedNativeBarScene)
  if (resolved.compatibilityConfig.kind === 'stream-graph') return renderStreamScene(resolved as ResolvedPointScene)
  if (resolved.plot.kind === 'line' || resolved.plot.kind === 'area') return renderNativePointScene(resolved as ResolvedPointScene)
  if (resolved.plot.kind === 'smoothing') return renderSmoothingScene(resolved as ResolvedSmoothingScene)
  if (resolved.plot.kind === 'interval') return renderIntervalScene(resolved as ResolvedIntervalScene)
  if (resolved.plot.kind === 'slope') return renderNativeSlopeScene(resolved as ReturnType<typeof resolveNativeSlopeScene>)
  if (resolved.plot.kind === 'xy') return renderXYScene(resolved as ReturnType<typeof resolveNativeXYScene>)
  if (resolved.plot.kind === 'distribution') return renderDistributionScene(resolved as ReturnType<typeof resolveNativeDistributionScene>)
  if (resolved.plot.kind === 'comparison-stem') return renderComparisonStemScene(resolved as ReturnType<typeof resolveNativeComparisonStemScene>)
  if (resolved.plot.kind === 'waterfall') return renderWaterfallScene(resolved as ReturnType<typeof resolveNativeWaterfallScene>)
  if (resolved.plot.kind === 'butterfly') return renderButterflyScene(resolved as ReturnType<typeof resolveNativeButterflyScene>)
  if (resolved.plot.kind === 'heatmap') return renderHeatmapScene(resolved as ReturnType<typeof resolveNativeHeatmapScene>)
  if (resolved.plot.kind === 'treemap') return renderTreemapScene(resolved as ReturnType<typeof resolveNativeTreemapScene>)
  return resolved.plot satisfies never
}
