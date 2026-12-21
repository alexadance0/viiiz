import { DUAL_AXIS_SETTING_KEYS, type ChartConfig, type ChartKind, type ChartSeriesStyle, type DataTable, type DualAxisGroup } from '../../../core/types'
import { isAreaChart, isBarChart, isDistributionChart, isLineLikeChart, isLollipopChart, isMarimekkoChart, isPairedComparisonChart, isScatterChart } from '../../../core/chartKinds'
import { dualAxisLayerKind, dualAxisSettings } from '../../chart-types/dual-axis/config'
import { isMapChart, isTileMapChart } from '../../chart-types/map/catalog'
import { compilePanel, type Multiples } from './multiples'

export const panelAppearanceGroups = {
  marks: { label: 'Размеры и форма элементов', keys: [] },
  text: { label: 'Шрифты и оформление текста', keys: ['titleText', 'subtitleText', 'noteText', 'sourceText', 'axisTitleText', 'axisLabelText', 'xAxisTitleText', 'yAxisTitleText', 'xAxisLabelText', 'yAxisLabelText', 'legendText', 'valueText', 'directLabelText'] },
  colors: { label: 'Палитра и цвета рядов', keys: ['palette', 'paletteName', 'paletteBaseColor', 'paletteReversed', 'paletteGradientColors', 'paletteGradientSteps', 'paletteMonoSteps', 'paletteOriginal', 'color', 'barFillColor'] },
  grid: { label: 'Линии сетки и осей', keys: ['showHorizontalGrid', 'showVerticalGrid', 'gridColor', 'gridWidth', 'gridType', 'showZeroLine', 'zeroLineColor', 'zeroLineWidth', 'zeroLineType', 'axisLineColor', 'axisLineWidth', 'axisLineType', 'showXAxisLine', 'showYAxisLine', 'showXTicks', 'showYTicks', 'tickLength'] },
  numbers: { label: 'Формат чисел и аффиксы', keys: ['numberLocale', 'numberDecimals', 'numberOperation', 'numberFactor', 'numberGrouping', 'numberZeroLabel', 'numberPrefix', 'numberSuffix', 'yAxisAffixScope', 'xAxisNumberPrefix', 'xAxisNumberSuffix', 'xAxisAffixScope', 'valueLabelAffixesLinked', 'valueLabelPrefix', 'valueLabelSuffix'] },
} satisfies Record<string, { label: string; keys: (keyof ChartConfig)[] }>

export type PanelAppearanceGroup = keyof typeof panelAppearanceGroups

// These options control a chart's presentation or calculation. Field bindings,
// category selections and explicit axis ranges belong to the target panel.
const variantAppearance: Array<{ kinds: ChartKind[]; keys: Array<keyof ChartConfig> }> = [
  { kinds: ['bump'], keys: ['bumpMode', 'bumpRankDirection', 'bumpSmooth', 'bumpShowStartLabels'] },
  { kinds: ['slope'], keys: ['slopeShowValues', 'slopeShowStartValue', 'slopeShowEndValue', 'slopeShowSeriesNames', 'slopeShowChange', 'slopeChangeFormat', 'slopeChangePosition', 'slopeChangePercentDecimals', 'slopeColorByChange', 'slopeIncreaseColor', 'slopeDecreaseColor', 'slopeNeutralColor'] },
  { kinds: ['step-line', 'step-range-line'], keys: ['stepPosition'] },
  { kinds: ['range-line', 'step-range-line', 'confidence-line'], keys: ['intervalFillOpacity', 'intervalFillMode', 'intervalFillColor', 'intervalShowMainValues', 'intervalShowBoundValues'] },
  { kinds: ['stream-graph'], keys: ['streamBaseline', 'streamOrder', 'streamSmooth'] },
  { kinds: ['seasonal-line'], keys: ['seasonalMutedColor', 'seasonalMutedOpacity'] },
  { kinds: ['moving-average-line', 'moving-average-scatter'], keys: ['movingAverageWindow', 'movingAverageMinObservations', 'movingAverageDayOfYear', 'movingAverageRawOpacity'] },
  { kinds: ['butterfly'], keys: ['butterflyCategoryPosition', 'butterflyLeftBarWidth', 'butterflyRightBarWidth'] },
  { kinds: ['marimekko', 'marimekko-absolute'], keys: ['marimekkoColumnWidth'] },
  { kinds: ['waterfall'], keys: ['waterfallShowTotal', 'waterfallFocusChanges', 'waterfallTotalStyle', 'waterfallTotalLabel', 'waterfallStartColor', 'waterfallIncreaseColor', 'waterfallDecreaseColor', 'waterfallTotalColor', 'waterfallConnectorColor', 'waterfallShowConnectors', 'waterfallConnectorWidth', 'waterfallConnectorType', 'waterfallConnectorOpacity', 'waterfallLabelContent', 'waterfallSignMode', 'waterfallPositivePrefix', 'waterfallNegativePrefix', 'waterfallShowTotalValue', 'waterfallLabelGap'] },
  { kinds: ['dumbbell', 'dot-plot', 'arrow-plot'], keys: ['dumbbellOrientation', 'dumbbellShowDifference', 'dumbbellDifferenceFormat', 'dumbbellDifferencePosition', 'dumbbellPercentDecimals', 'dumbbellShowStartValue', 'dumbbellShowEndValue', 'dumbbellConnectorColor', 'dumbbellColorByChange', 'dumbbellIncreaseColor', 'dumbbellDecreaseColor', 'dumbbellNeutralColor', 'dumbbellSort', 'dumbbellSortDirection'] },
  { kinds: ['heatmap'], keys: ['heatmapRowSort', 'heatmapRowSortDirection'] },
  { kinds: ['calendar-heatmap'], keys: ['calendarHeatmapLayout'] },
  { kinds: ['waffle'], keys: ['waffleColumns', 'waffleRows', 'waffleCellValue', 'waffleFillDirection', 'waffleCorner', 'waffleShowValues', 'waffleLabelPosition', 'waffleLabelColor', 'waffleLabelBackground', 'waffleShowUnitLegend', 'waffleUnitLegendPosition', 'waffleUnitLabel', 'waffleUnitLegendText', 'waffleDescriptionText'] },
  { kinds: ['pie', 'donut'], keys: ['pieLabelPosition', 'pieValueFormat', 'pieShowNames'] },
  { kinds: ['sankey'], keys: ['sankeyOrientation', 'sankeyNodeAlign', 'sankeyLinkColor', 'sankeyUniformLinkColor', 'sankeyLabelPosition', 'sankeyCompactLabels', 'sankeyShowNames', 'sankeyPercentBase', 'sankeyValueFormat', 'sankeyLabelColorByCategory'] },
  { kinds: ['treemap'], keys: ['treemapShowGroupLabels', 'treemapShowLeafLabels', 'treemapShowGroupValues', 'treemapShowLeafValues', 'treemapGroupLabelPosition', 'treemapLabelPosition', 'treemapGroupText', 'treemapLeafText', 'treemapValueFormat'] },
  { kinds: ['bubble'], keys: ['scatterSizeLegend', 'scatterSizeLegendTitle', 'scatterSizeLegendPosition'] },
  { kinds: ['connected-scatter'], keys: ['scatterOrderDirection'] },
  { kinds: ['histogram'], keys: ['distributionHistogramUnit', 'distributionBinCount', 'distributionHistogramLabels', 'distributionHistogramRangeDecimals'] },
  { kinds: ['violinplot'], keys: ['distributionViolinMode', 'distributionViolinSummaryMode', 'distributionViolinShowWhiskers', 'distributionViolinHalfSide'] },
  { kinds: ['raincloud'], keys: ['distributionRaincloudPointMode'] },
  { kinds: ['ridgeline'], keys: ['distributionRidgelineOverlap'] },
  { kinds: ['jitter-plot'], keys: ['distributionJitter'] },
]

const markStyles: Array<{ matches(kind: ChartConfig['kind']): boolean; keys: Array<keyof ChartConfig>; series: Array<keyof ChartSeriesStyle> }> = [
  { matches: (kind: ChartConfig['kind']) => kind === 'butterfly' || isBarChart(kind) && !isLollipopChart(kind),
    keys: ['showStackTotals', 'valueLabelPosition', 'valueLabelColorBySeries', 'valueLabelAutoContrast', 'valueLabelHideOverlap', 'barBorderRadius', 'barBorderWidth', 'barBorderColor', 'barFillOpacity', 'barValueLabelAbsorption', 'barValueLabelInsidePosition', 'barValueLabelOutsidePosition', 'barValueLabelAbsorptionPadding'], series: ['borderWidth', 'borderColor', 'fillOpacity', 'showValueLabels', 'barValueLabelAbsorption', 'barValueLabelInsidePosition', 'barValueLabelOutsidePosition', 'barValueLabelAbsorptionPadding', 'valueText', 'valueLabelPosition', 'valueLabelColorBySeries', 'valueLabelAutoContrast', 'valueLabelHideOverlap'] },
  { matches: (kind) => !isMarimekkoChart(kind) && kind !== 'waterfall' && (kind === 'butterfly' || isBarChart(kind) && !isLollipopChart(kind)),
    keys: ['barSeriesGap', 'barOrientation', 'barCategorySort'], series: ['barWidth'] },
  { matches: (kind) => !isMarimekkoChart(kind) && (kind === 'butterfly' || isBarChart(kind) && !isLollipopChart(kind)),
    keys: ['barWidth'], series: [] },
  { matches: (kind) => isLineLikeChart(kind) || kind === 'connected-scatter',
    keys: ['valueLabelMode', 'valueLabelCount', 'valueLabelEnds', 'showValueLabelMarkers', 'valueLabelColorBySeries', 'valueLabelPosition', 'valueLabelHideOverlap'], series: ['showValueLabels', 'valueLabelHideOverlap', 'valueLabelMode', 'valueLabelCount', 'valueLabelEnds', 'showValueLabelMarkers', 'valueLabelColorBySeries', 'valueLabelPosition', 'valueText', 'lineWidth', 'lineType'] },
  { matches: (kind) => isLineLikeChart(kind) || isScatterChart(kind) || isLollipopChart(kind) || isPairedComparisonChart(kind) || kind === 'dot-plot',
    keys: [], series: ['markerShape', 'markerBorderWidth', 'markerFill', 'markerBorder'] },
  { matches: (kind) => kind !== 'slope' && kind !== 'moving-average-scatter' && isLineLikeChart(kind),
    keys: [], series: ['showMarker'] },
  { matches: (kind) => kind !== 'bubble' && (isLineLikeChart(kind) || isScatterChart(kind) || isLollipopChart(kind) || isPairedComparisonChart(kind) || kind === 'dot-plot'),
    keys: [], series: ['markerSize'] },
  { matches: isLollipopChart, keys: [], series: ['lineWidth'] },
  { matches: isAreaChart, keys: ['areaFillOpacity'], series: ['fillOpacity'] },
  { matches: isScatterChart, keys: ['scatterPointSize', 'scatterOpacity', 'scatterBorderWidth', 'scatterHollow', 'scatterShowLabels', 'scatterLabelPosition', 'scatterTrendline', 'scatterTrendColor', 'scatterTrendWidth', 'scatterTrendType', 'scatterTrendBand', 'scatterTrendBandOpacity', 'scatterReferenceColor', 'scatterReferenceWidth', 'scatterReferenceType', 'scatterQuadrants', 'scatterQuadrantColors', 'scatterQuadrantLabels', 'scatterDiagonal', 'scatterDiagonalColor', 'scatterDiagonalWidth', 'scatterDiagonalType'],
    series: ['fillOpacity', 'scatterTrendline', 'scatterTrendBand', 'scatterTrendColor', 'scatterTrendWidth', 'scatterTrendType', 'scatterTrendBandOpacity'] },
  { matches: (kind) => kind === 'bubble', keys: ['scatterSizeMin', 'scatterSizeMax'], series: [] },
  { matches: (kind) => kind === 'connected-scatter', keys: ['scatterConnectionWidth', 'scatterConnectionType', 'scatterConnectionOpacity'], series: [] },
  { matches: (kind) => isPairedComparisonChart(kind) || isLollipopChart(kind) || kind === 'dot-plot',
    keys: ['dumbbellConnectorWidth', 'dumbbellConnectorOpacity', 'dumbbellConnectorType'], series: [] },
  { matches: isDistributionChart, keys: ['distributionOrientation', 'distributionPointSize', 'distributionPointOpacity', 'distributionWidth', 'distributionBandwidth', 'distributionSummaryWidth', 'distributionSummaryLength', 'distributionSummaryStatistic', 'distributionDensityFillOpacity', 'distributionShowPoints', 'distributionShowAllPoints', 'distributionShowMedian', 'distributionShowOutliers', 'distributionShowLabels', 'distributionLabelPosition'],
    series: ['showValueLabels', 'valueText', 'valueLabelColorBySeries', 'distributionHistogramLabels', 'distributionHistogramRangeDecimals', 'distributionLabelField', 'distributionLabelPosition', 'markerSize', 'markerShape', 'markerBorderWidth', 'markerFill', 'markerBorder', 'distributionSummaryWidth', 'distributionSummaryLength', 'distributionSummaryColor'] },
  { matches: (kind) => kind === 'barcode-plot', keys: ['distributionTickWidth'], series: [] },
  { matches: (kind) => kind === 'heatmap' || kind === 'calendar-heatmap', keys: ['heatmapCellGap', 'heatmapScaleMode', 'heatmapLowColor', 'heatmapMidColor', 'heatmapHighColor', 'heatmapMissingColor', 'heatmapMissingLabel', 'heatmapShowScale', 'heatmapScalePosition'], series: [] },
  { matches: isMapChart, keys: ['mapShowNames', 'mapLabelFormat', 'mapBorderColor', 'mapBorderWidth'], series: [] },
  { matches: isTileMapChart, keys: ['mapTileGap'], series: [] },
  { matches: (kind) => kind === 'waffle', keys: ['waffleGap', 'waffleRadius'], series: [] },
  { matches: (kind) => kind === 'pie', keys: ['pieStartAngle'], series: [] },
  { matches: (kind) => kind === 'donut', keys: ['pieInnerRadius'], series: [] },
  { matches: (kind) => kind === 'sankey', keys: ['sankeyNodeWidth', 'sankeyNodeGap', 'sankeyLinkOpacity', 'sankeyCurvature'], series: [] },
  { matches: (kind) => kind === 'treemap', keys: ['treemapGap', 'treemapGroupGap'], series: [] },
  ...variantAppearance.map(({ kinds, keys }) => ({ matches: (kind: ChartKind) => kinds.includes(kind), keys, series: [] })),
]

function markKinds(config: ChartConfig) {
  if (config.kind !== 'dual-axis') return [config.kind]
  const { left, right } = dualAxisSettings(config)
  return [dualAxisLayerKind(left), dualAxisLayerKind(right)]
}

export function canCopyMarkAppearance(source: ChartConfig, target: ChartConfig) {
  const sourceKinds = markKinds(source), targetKinds = markKinds(target)
  return source.kind === 'dual-axis' && target.kind === 'dual-axis' ||
    markStyles.some(({ matches }) => sourceKinds.some(matches) && targetKinds.some(matches))
}

function appearanceSeries(table: DataTable, config: ChartConfig) {
  const plot = compilePanel(table, config)?.plot
  if (!plot) return []
  const layers = plot.kind === 'dual-axis' ? plot.layers.map(({ compatibilityConfig, plot }) => ({
    kind: compatibilityConfig.kind, series: plot.series,
  })) : [{ kind: config.kind, series: 'series' in plot ? plot.series : 'slices' in plot ? plot.slices : [] }]
  return layers.flatMap(({ kind, series }) => series.flatMap((item) => 'name' in item && 'color' in item && typeof item.color === 'string' ? [{ kind, name: item.name, color: item.color }] : []))
}

export function copyMultiplesAppearance(table: DataTable, grid: Multiples, sourceId: string, targets: string[], groups: PanelAppearanceGroup[]): Multiples {
  const source = grid.panels.find((panel) => panel?.id === sourceId)?.config
  if (!source || !targets.length || !groups.length) return grid
  const keys = groups.flatMap<keyof ChartConfig>((group) => panelAppearanceGroups[group].keys)
  const appearance = Object.fromEntries(keys.map((key) => [key, source[key]]))
  const axisKeys = DUAL_AXIS_SETTING_KEYS.filter((key) => keys.includes(key))
  const sourceAxes = source.kind === 'dual-axis' ? dualAxisSettings(source) : null
  const copyColors = groups.includes('colors'), copyMarks = groups.includes('marks')
  const sourceKinds = markKinds(source)
  const sourceShapes = copyMarks ? markStyles.filter(({ matches }) => sourceKinds.some(matches)) : []
  const sourceSeries = copyColors || sourceShapes.some(({ series }) => series.length) ? appearanceSeries(table, source) : []
  const targetSet = new Set(targets)
  const panels = grid.panels.map((panel) => {
    if (!panel || panel.id === sourceId || !targetSet.has(panel.id)) return panel
    const targetKinds = markKinds(panel.config)
    const shapes = sourceShapes.filter(({ matches }) => targetKinds.some(matches))
    const copyDualAxisAppearance = copyMarks && panel.config.kind === 'dual-axis' ? sourceAxes : null
    if (!keys.length && !shapes.length && !copyDualAxisAppearance) return panel
    const marks = new Set(shapes.flatMap(({ keys }) => keys))
    const markAppearance = Object.fromEntries([...marks].flatMap((key) => {
      const value = source[key], previous = panel.config[key]
      if (Object.is(previous, value) || value && typeof value === 'object' && JSON.stringify(previous) === JSON.stringify(value)) return []
      return [[key, structuredClone(value)]]
    }))
    const config = { ...panel.config, ...structuredClone(appearance), ...markAppearance }
    if (groups.includes('text') && source.customFonts?.length) {
      const fonts = [...(config.customFonts ?? []), ...source.customFonts]
      config.customFonts = [...new Map(fonts.map((font) => [JSON.stringify([font.name, font.weight ?? 400, font.style ?? 'normal']), font])).values()]
    }
    if (config.kind === 'dual-axis' && axisKeys.length) {
      const axes = dualAxisSettings(config)
      const copyAxis = (side: 'left' | 'right') => ({
        ...axes[side],
        axis: { ...axes[side].axis, ...structuredClone(Object.fromEntries(axisKeys.map((key) => [key, sourceAxes?.[side].axis?.[key] ?? source[key]]))) },
      })
      config.dualAxis = { ...axes, left: copyAxis('left'), right: copyAxis('right') }
    }
    if (copyDualAxisAppearance) {
      const target = dualAxisSettings(config)
      const { left, right, ...common } = copyDualAxisAppearance
      const copyLayer = (before: DualAxisGroup, from: DualAxisGroup) => before.type === from.type
        ? { ...before, stacking: from.stacking, interpolation: from.interpolation, stepPosition: from.stepPosition }
        : before
      config.dualAxis = { ...target, ...common, left: copyLayer(target.left, left), right: copyLayer(target.right, right) }
    }
    if (sourceSeries.length && (copyColors || shapes.some(({ series }) => series.length))) {
      const setStyle = (name: string, style: ChartSeriesStyle) => {
        if (config.seriesStyles === panel.config.seriesStyles) config.seriesStyles = { ...config.seriesStyles }
        config.seriesStyles[name] = style
      }
      const items = appearanceSeries(table, panel.config)
      if (copyColors) {
        const byName = new Map(sourceSeries.map((item) => [item.name, item]))
        items.forEach(({ name }, index) => {
          const sample = byName.get(name) ?? sourceSeries[index]
          if (sample) setStyle(name, { ...config.seriesStyles[name], color: sample.color, paletteColorIndex: undefined, linkedPaletteColor: undefined })
        })
      }
      for (const { matches, series } of shapes) {
        if (!series.length) continue
        const samples = sourceSeries.filter(({ kind }) => matches(kind))
        const byName = new Map(samples.map((item) => [item.name, item]))
        items.filter(({ kind }) => matches(kind)).forEach(({ name }, index) => {
          const sample = byName.get(name) ?? samples[index]
          if (!sample) return
          const style = config.seriesStyles[name], mark = source.seriesStyles[sample.name]
          if (series.some((key) => style?.[key] !== mark?.[key])) {
            setStyle(name, { ...style, ...Object.fromEntries(series.map((key) => [key, mark?.[key]])) })
          }
        })
      }
    }
    if (!keys.length && !copyDualAxisAppearance && config.seriesStyles === panel.config.seriesStyles && !Object.keys(markAppearance).length) return panel
    return { ...panel, config }
  })
  return panels.some((panel, index) => panel !== grid.panels[index]) ? { ...grid, panels } : grid
}
