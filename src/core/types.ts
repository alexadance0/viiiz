export type DataValue = string | number | boolean | Date | null
export type DataRow = Record<string, DataValue>

export interface SourceMapping {
  xField: string
  aggregation?: 'none' | 'sum' | 'average' | 'min' | 'max' | 'count'
}
export interface DataSource {
  id: string
  name: string
  table: Omit<DataTable, 'sources'>
  types: Record<string, ColumnType>
  fields: Record<string, string>
  selection?: { rows: number[]; columns: number[] }
}
export interface DataTable {
  /** Chart-only observation keys distinguish another series’ dates from real missing cells. */
  sourceObservations?: Record<string, string[]>
  sources?: DataSource[]
  name: string
  columns: string[]
  rows: DataRow[]
  headerRow?: Record<string, string | null>
  textColumns?: string[]
  importWarnings?: string[]
  rawRows?: DataRow[]
  cellEdits?: Record<string, Record<number, { value: DataValue; raw: DataValue }>>
  headerEdits?: Record<string, string | null>
  normalizations?: Record<string, NormalizationSummary>
  observationFlags?: Record<string, Record<number, string[]>>
  timeProfiles?: Record<string, TimeProfile>
  dateRules?: Record<string, DateParseRule>
  imputedCells?: Record<string, Record<number, ImputationInfo>>
}

export interface ImputationInfo {
  method: 'linear' | 'forward' | 'seasonal' | 'empty'
  generatedPeriod: boolean
}

export interface DateParseRule {
  format: string
  twoDigitYearPivot: number
  invalid: 'keep' | 'null'
}

export type TimeFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'irregular'
export interface TimeProfile {
  frequency: TimeFrequency
  label: string
  confidence: number
  source: 'notation' | 'intervals'
}

export interface NormalizationSummary {
  kind: 'number' | 'date' | 'boolean' | 'missing'
  format: string
  confidence: number
  converted: number
  ambiguous: number
}

export type ColumnType = 'text' | 'number' | 'date' | 'boolean'
export type IssueSeverity = 'info' | 'warning' | 'critical'

export interface DataIssue {
  column: string
  severity: IssueSeverity
  message: string
  count: number
  kind?: 'import' | 'missing' | 'invalid' | 'ambiguous' | 'quality-flag' | 'duplicate' | 'time-gap'
  examples?: string[]
}

export type ChartKind = 'dual-axis' | 'bar' | 'stacked-bar' | 'normalized-stacked-bar' | 'waterfall'
  | 'horizontal-bar' | 'butterfly' | 'horizontal-stacked-bar' | 'horizontal-normalized-stacked-bar'
  | 'lollipop' | 'horizontal-lollipop' | 'dumbbell' | 'dot-plot' | 'arrow-plot'
  | 'bump' | 'line' | 'spline' | 'step-line' | 'indexed-line' | 'seasonal-line' | 'slope' | 'range-line' | 'step-range-line' | 'confidence-line'
  | 'map-russia' | 'map-usa' | 'map-europe' | 'map-world' | 'tilemap-russia' | 'tilemap-usa' | 'tilemap-europe' | 'tilemap-world' | 'moving-average-line' | 'moving-average-scatter' | 'heatmap' | 'calendar-heatmap' | 'treemap' | 'sankey' | 'pie' | 'donut' | 'waffle' | 'marimekko' | 'marimekko-absolute'
  | 'area' | 'stacked-area' | 'normalized-stacked-area' | 'stream-graph' | 'scatter' | 'bubble' | 'connected-scatter'
  | 'boxplot' | 'violinplot' | 'raincloud' | 'histogram' | 'kde-plot' | 'ridgeline' | 'beeswarm' | 'strip-plot' | 'jitter-plot' | 'counts-plot' | 'barcode-plot'
export interface ChartTextStyle {
  underline?: boolean
  backgroundColor?: string
  fontFamily: string
  size: number
  color: string
  weight: number
  italic: boolean
  lineHeight: number
  align: 'left' | 'center' | 'right'
}
export type MarkerShape = 'circle' | 'rect' | 'roundRect' | 'triangle' | 'diamond'
export type LineColorDistribution = 'first' | 'last' | 'direction' | 'change'
export interface PaletteSnapshot {
  colors: string[]
  name?: string
  reversed?: boolean
  baseColor?: string
  monoSteps?: number
  gradientSteps?: number
  gradientColors?: [string, string] | [string, string, string]
}
export interface MarkerStyle { showMarker?: boolean; markerShape?: MarkerShape; markerSize?: number; markerFill?: string; markerBorder?: string; markerBorderWidth?: number }
export type TreemapLabelPosition = 'top-left' | 'top-center' | 'top-right' | 'center-left' | 'center' | 'center-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
export interface ChartElementStyle extends MarkerStyle { color?: string; fillOpacity?: number; borderColor?: string; borderWidth?: number; barWidth?: number; showLabel?: boolean; showName?: boolean; showValue?: boolean; labelAutoContrast?: boolean; label?: string; labelPosition?: 'top' | 'right' | 'bottom' | 'left'; barLabelPosition?: ChartConfig['valueLabelPosition']; waterfallLabelPosition?: ChartConfig['valueLabelPosition']; treemapLabelPosition?: TreemapLabelPosition; valueText?: ChartTextStyle; lineWidth?: number; lineType?: 'solid' | 'dashed' | 'dotted' }
export interface ChartSeriesStyle extends MarkerStyle {
  repeatInPanels?: boolean
  connectIrregularPoints?: boolean
  missingMode?: 'gap' | 'zero' | 'connect'
  valueLabelMode?: 'auto' | 'all' | 'ends' | 'none'
  valueLabelCount?: number
  showValueLabels?: boolean
  valueLabelAutoContrast?: boolean
  scatterLabelField?: string
  scatterLabelPosition?: ChartConfig['scatterLabelPosition']
  distributionLabelField?: string
  distributionLabelPosition?: ChartConfig['distributionLabelPosition']
  distributionHistogramLabels?: ChartConfig['distributionHistogramLabels']
  distributionHistogramRangeDecimals?: number
  barValueLabelAbsorption?: boolean
  barValueLabelInsidePosition?: ChartConfig['barValueLabelInsidePosition']
  barValueLabelOutsidePosition?: ChartConfig['barValueLabelOutsidePosition']
  barValueLabelAbsorptionPadding?: number
  valueLabelEnds?: ChartConfig['valueLabelEnds']
  showValueLabelMarkers?: boolean
  valueLabelPosition?: ChartConfig['valueLabelPosition']
  valueLabelColorBySeries?: boolean
  valueLabelHideOverlap?: boolean
  valueText?: Partial<ChartTextStyle>
  dualAxisSide?: 'left' | 'right'
  color?: string
  paletteColorIndex?: number
  automaticColorIndex?: number
  linkedPaletteColor?: true
  fillOpacity?: number
  borderColor?: string
  borderWidth?: number
  barWidth?: number
  lineWidth?: number
  lineType?: 'solid' | 'dashed' | 'dotted'
  legendLabel?: string
  showLegendItem?: boolean
  legendNote?: string
  showDirectLabel?: boolean
  directLabelText?: ChartTextStyle
  showLegendLine?: boolean
  scatterTrendline?: boolean
  scatterTrendBand?: boolean
  scatterTrendColor?: string
  scatterTrendWidth?: number
  scatterTrendType?: 'solid' | 'dashed' | 'dotted'
  scatterTrendBandOpacity?: number
  distributionSummaryColor?: string
  distributionSummaryWidth?: number
  distributionSummaryLength?: number
}
export interface LegendItemOverride { label?: string; visible?: boolean }
export interface NumericColorScale {
  mode: 'linear' | 'log' | 'symlog'
  min?: number | null
  max?: number | null
  count?: number
  legacy?: 'sequential' | 'diverging' | 'logarithmic'
}
export interface ChartElementSelection { key: string; seriesName: string; category: string; value: string; label?: string; color?: string; target?: 'element' | 'value-label' | 'category-label' | 'guide'; axis?: 'x' | 'y' }
export interface ChartSeriesSelection { name: string; color: string }
export interface AnnotationFragment { id: string; text: string; color: string; bold: boolean; italic: boolean; underline?: boolean; backgroundColor?: string }
export interface ChartAnnotation {
  repeatInPanels?: boolean
  id: string
  name?: string
  hidden?: boolean
  locked?: boolean
  x: number
  y: number
  width: number
  height?: number
  fontFamily: string
  fontSize: number
  backgroundColor: string
  borderColor: string
  textStrokeColor?: string
  textStrokeWidth?: number
  textAlign: 'left' | 'center' | 'right'
  fragments: AnnotationFragment[]
  html?: string
}
export type DecorationAnchor = { annotationId: string; side: 'auto' | 'left' | 'right' | 'top' | 'bottom'; position?: { x: number; y: number }; elementKey?: never } | { elementKey: string; annotationId?: never; side?: never; position?: never }

export interface ChartDecoration {
  repeatInPanels?: boolean
  id: string
  name?: string
  hidden?: boolean
  locked?: boolean
  type: 'area' | 'line' | 'horizontal-line' | 'vertical-line' | 'arrow' | 'curved-line'
  x: number
  y: number
  width: number
  height: number
  color: string
  opacity: number
  lineWidth: number
  lineType: 'solid' | 'dashed' | 'dotted'
  endGap?: number
  endArrow?: boolean
  arrowPlacement?: 'none' | 'start' | 'end' | 'both'
  arrowHead?: 'open' | 'filled' | 'circle' | 'bar'
  curvature?: number
  fitToPlot?: boolean
  fitToPlotWidth?: boolean
  // Optional position is normalized within the annotation box (0–1).
  startAnchor?: DecorationAnchor
  endAnchor?: DecorationAnchor
  controlPoints?: { first: { x: number; y: number }; second: { x: number; y: number } }
}

export type DualAxisSide = 'left' | 'right'
export const DUAL_AXIS_SETTING_KEYS = ['yAxisScaleType', 'yAxisMin', 'yAxisMax', 'yAxisStep', 'yAxisTitle', 'showYAxisTitle', 'showYAxisLabels', 'valueAxisLabelPlacement', 'showYAxisLine', 'showYTicks', 'yAxisTitleText', 'yAxisLabelText', 'yAxisTitleGap', 'yAxisLabelGap', 'numberLocale', 'numberDecimals', 'numberOperation', 'numberFactor', 'numberGrouping', 'numberZeroLabel', 'numberPrefix', 'numberSuffix', 'yAxisAffixScope', 'valueLabelAffixesLinked', 'valueLabelPrefix', 'valueLabelSuffix'] as const
export type DualAxisOverrides = Partial<Pick<ChartConfig, typeof DUAL_AXIS_SETTING_KEYS[number]>>
export interface DualAxisGroup {
  type: 'line' | 'bar' | 'area'
  stacking: 'none' | 'stacked' | 'normalized'
  interpolation: 'linear' | 'spline' | 'step'
  stepPosition?: 'start' | 'end'
  axis?: DualAxisOverrides
}
export interface DualAxisConfig {
  left: DualAxisGroup
  right: DualAxisGroup
  tickAlignment: 'independent' | 'aligned'
  gridSide: DualAxisSide
  matchColors: boolean
  legendSideLabels: boolean
  axisTitlePosition?: 'top' | 'side'
  legendLayout?: 'split' | 'combined'
  legendLabels?: 'none' | 'series' | 'groups'
}
export type SharedHeatmapAppearance = Pick<ChartConfig,
  'colorScaleLengthPercent' | 'colorScaleThickness' |
  'heatmapScaleMode' | 'heatmapScaleMin' | 'heatmapScaleMax' | 'heatmapMidpoint' |
  'heatmapLowColor' | 'heatmapMidColor' | 'heatmapHighColor' | 'heatmapMissingColor' | 'heatmapMissingLabel'>

export const LINE_INSET_RIGHT_WIDTH = { min: 25, max: 65, default: 42 } as const

export interface LineInset {
  xField: string
  from: number
  to: number
  frame: { x: number; y: number; width: number; height: number }
  placement?: 'overlay' | 'right'
  rightWidthPercent?: number
  snapToObservations?: boolean
  valueRange?: { min: number; max: number }
  valueScale?: 'shared' | 'local' | 'manual'
  yAxis?: { min?: number; max?: number; step?: number }
  dateLabelFormat?: DateLabelFormat
  backgroundColor?: string
  connector?: boolean
}

export interface ChartConfig {
  lineInset?: LineInset
  dataSourceIds?: string[]
  seriesMappings?: Record<string, SourceMapping>
  connectIrregularPoints?: boolean
  timeAlignment?: 'original' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual'
  sourceMappings?: Record<string, SourceMapping>
  panelReferenceLines?: Array<{ id: string; name: string; source: ChartConfig; style: ChartSeriesStyle }>
  dualAxis?: DualAxisConfig
  colorEncoding?: {
    mode: 'single' | 'categories' | 'bins'
    field?: string
    categories?: Array<{ value: string; label?: string; color: string; customColor?: boolean }>
    thresholds?: number[]
    binColors?: string[]
    binLabels?: string[]
    lineTransition?: 'smooth' | 'hard'
    barTransition?: 'smooth' | 'hard'
    mapTransition?: 'smooth' | 'hard'
    numericScale?: NumericColorScale
    mapScale?: NumericColorScale
    scatterTransition?: 'smooth' | 'hard'
    missingColor?: string
    missingLabel?: string
    showMissingInLegend?: boolean
    missingPattern?: 'none' | 'diagonal'
  }
  multiples?: {
    columns: number
    rows: number
    gap: number
    columnWeights?: number[]
    rowWeights?: number[]
    trackHeadings?: { rows: string[]; columns: string[]; hidden?: boolean }
    usePanelMargins?: boolean
    alignPlots?: boolean
    sharedLegend?: boolean
    sharedHeatmapAppearance?: SharedHeatmapAppearance
    sharedLegendPosition?: ChartConfig['legendPosition']
    sharedLegendMarker?: ChartConfig['legendMarker']
    sharedLegendColorByCategory?: boolean
    sharedLegendItemOverrides?: ChartConfig['legendItemOverrides']
    sharedValueScale?: boolean
    sharedXScale?: boolean
    sharedScaleLabels?: 'all' | 'left' | 'bottom' | 'outer'
    /** Legacy composition setting migrated to each chart on load. */
    valueAxisLabelsAboveGrid?: boolean
    equalCategorySpacing?: boolean
    sharedCategoryLabels?: boolean
    valueMin?: number | null
    valueMax?: number | null
    valueStep?: number | null
    panels: Array<{ id: string; config: ChartConfig; matrixCell?: { index: number; title: string } } | null>
  }
  /** Plot alignment supplied by the multiples renderer. */
  minimumPlotInsets?: { top: number; right: number; bottom: number; left: number }
  categoryOrder?: string[]
  customFonts?: Array<{ name: string; dataUrl: string; fileName?: string; weight?: number; style?: 'normal' | 'italic' }>
  paletteName?: string
  paletteOriginal?: PaletteSnapshot
  lineColorDistribution?: LineColorDistribution
  palette?: string[]
  paletteBaseColor?: string
  paletteReversed?: boolean
  paletteGradientSteps?: number
  paletteMonoSteps?: number
  paletteGradientColors?: [string, string] | [string, string, string]
  canvasPreset?: 'square' | 'portrait' | 'presentation-wide' | 'presentation-standard' | 'custom'
  canvasWidth?: number
  canvasHeight?: number
  canvasTheme?: 'light' | 'dark'
  canvasBackground?: string
  autoFitCanvas?: boolean
  canvasMarginTop?: number
  canvasMarginRight?: number
  canvasMarginBottom?: number
  canvasMarginLeft?: number
  titleSubtitleGap?: number
  headerPlotGap?: number
  headerLegendGap?: number
  legendPlotGap?: number
  plotFooterGap?: number
  noteSourceGap?: number
  kind: ChartKind
  /** User-selected roles retained while a chart kind temporarily narrows its effective mapping. */
  facetFilters?: Array<{ field: string; key: string }>
  /** Runtime inset for the common X domain, including space for endpoint labels. */
  sharedXPointInset?: number
  centerXAxisLabels?: boolean
  facetSharedX?: boolean
  preferredDataSelection?: { xField: string; yFields: string[]; seriesField: string; adaptedFor?: ChartKind }
  xField: string
  /** Two X positions shown by a slope chart. Values use `slopePositionKey`. */
  slopeXValues?: string[]
  yField: string
  yFields: string[]
  seriesField: string
  aggregation: 'none' | 'sum' | 'average' | 'min' | 'max' | 'count'
  valueMode: 'absolute' | 'percent'
  missingMode: 'gap' | 'zero' | 'connect'
  title: string
  subtitle: string
  note: string
  source: string
  titleHtml?: string
  subtitleHtml?: string
  noteHtml?: string
  sourceHtml?: string
  showTitle?: boolean
  showSubtitle?: boolean
  showNote?: boolean
  showSource?: boolean
  titleText: ChartTextStyle
  subtitleText: ChartTextStyle
  axisTitleText: ChartTextStyle
  axisLabelText: ChartTextStyle
  xAxisTitleText?: ChartTextStyle
  yAxisTitleText?: ChartTextStyle
  xAxisLabelText?: ChartTextStyle
  yAxisLabelText?: ChartTextStyle
  legendText: ChartTextStyle
  valueText: ChartTextStyle
  noteText: ChartTextStyle
  sourceText: ChartTextStyle
  showValues: boolean
  numberLocale?: 'ru-RU' | 'en-US'
  numberDecimals?: number | null
  numberOperation?: 'none' | 'divide' | 'multiply'
  numberFactor?: number
  numberPrefix?: string
  numberSuffix?: string
  yAxisAffixScope?: 'all' | 'first' | 'last' | 'edges'
  xAxisNumberPrefix?: string
  xAxisNumberSuffix?: string
  xAxisAffixScope?: 'all' | 'first' | 'last' | 'edges'
  valueLabelAffixesLinked?: boolean
  valueLabelPrefix?: string
  valueLabelSuffix?: string
  numberGrouping?: boolean
  numberZeroLabel?: string
  /** @deprecated Use xAxisNumberPrefix/xAxisNumberSuffix for every numeric X tick. */
  xAxisStartLabel?: string
  /** @deprecated Use xAxisNumberPrefix/xAxisNumberSuffix for every numeric X tick. */
  xAxisEndLabel?: string
  valueLabelPosition?: 'auto' | 'top' | 'inside-top' | 'inside-center' | 'inside-bottom' | 'bottom'
  valueLabelMode?: 'auto' | 'all' | 'ends' | 'none'
  valueLabelCount?: number
  valueLabelEnds?: 'both' | 'first' | 'last' | 'none'
  showValueLabelMarkers?: boolean
  showStackTotals?: boolean
  valueLabelColorBySeries?: boolean
  valueLabelAutoContrast?: boolean
  valueLabelHideOverlap?: boolean
  barValueLabelAbsorption?: boolean
  barValueLabelInsidePosition?: 'start' | 'center' | 'end'
  barValueLabelOutsidePosition?: 'start' | 'end'
  barValueLabelAbsorptionPadding?: number
  barCategorySort?: 'none' | 'value-asc' | 'value-desc' | 'name-asc' | 'name-desc'
  barCategorySortSeries?: string
  waterfallShowTotal?: boolean
  waterfallInput?: 'changes' | 'totals'
  waterfallGroupField?: string
  waterfallSubtotals?: boolean
  waterfallFocusChanges?: boolean
  waterfallTotalStyle?: 'bar' | 'faded'
  waterfallTotalLabel?: string
  waterfallStartColor?: string
  waterfallIncreaseColor?: string
  waterfallDecreaseColor?: string
  waterfallTotalColor?: string
  waterfallConnectorColor?: string
  waterfallShowConnectors?: boolean
  waterfallConnectorWidth?: number
  waterfallConnectorType?: 'solid' | 'dashed' | 'dotted'
  waterfallConnectorOpacity?: number
  waterfallLabelContent?: 'change' | 'cumulative' | 'both'
  waterfallSignMode?: 'negative-only' | 'plus-minus' | 'none' | 'custom'
  waterfallPositivePrefix?: string
  waterfallNegativePrefix?: string
  waterfallShowTotalValue?: boolean
  waterfallLabelGap?: number
  xAxisTitle: string
  yAxisTitle: string
  xAxisTitleGap: number
  yAxisTitleGap: number
  xAxisLabelGap?: number
  yAxisLabelGap?: number
  xAxisPosition: 'top' | 'bottom'
  yAxisPosition: 'left' | 'right'
  xAxisMin?: string
  xAxisMax?: string
  xAxisStep?: number | null
  dateAxisStepUnit?: 'auto' | 'day' | 'week' | 'month' | 'quarter' | 'half' | 'year'
  dateAxisAnchor?: string
  yAxisMin?: number | null
  yAxisMax?: number | null
  yAxisStep?: number | null
  dateLabelFormat?: DateLabelFormat
  showXAxisTitle: boolean
  showYAxisTitle: boolean
  showXAxisLabels?: boolean
  showYAxisLabels?: boolean
  showXAxisLine: boolean
  showYAxisLine: boolean
  axisLineColor: string
  axisLineWidth: number
  axisLineType: 'solid' | 'dashed' | 'dotted'
  showXTicks: boolean
  showYTicks: boolean
  tickLength: number
  elementStyles: Record<string, ChartElementStyle>
  seriesStyles: Record<string, ChartSeriesStyle>
  seriesOrder?: string[]
  annotationLayout?: { width: number; height: number; plot: { x: number; y: number; width: number; height: number } }
  annotations: ChartAnnotation[]
  decorations?: ChartDecoration[]
  color: string
  barFillColor?: string
  barWidth?: number
  barFillOpacity?: number
  barBorderColor?: string
  barBorderWidth?: number
  barBorderRadius?: number
  barSeriesGap?: number
  marimekkoMode?: 'normalized' | 'absolute'
  marimekkoWidthField?: string
  marimekkoColumnWidth?: number
  barOrientation?: 'vertical' | 'horizontal'
  butterflyLeftFields?: string[]
  butterflyRightFields?: string[]
  butterflyCategoryPosition?: 'center' | 'left' | 'right'
  butterflyLeftBarWidth?: number
  butterflyRightBarWidth?: number
  categoryAxisInverse?: boolean
  areaFillOpacity?: number
  streamBaseline?: 'wiggle' | 'centered'
  streamOrder?: 'inside-out' | 'data'
  streamSmooth?: boolean
  directLabelWrap?: boolean
  directLabelMaxWidth?: number
  directLabelPositions?: Record<string, { x: number; y: number }>
  stepPosition?: 'start' | 'end'
  intervalFillOpacity?: number
  /** Use the colour of the boundary that is above, or one chosen colour for the whole interval. */
  intervalFillMode?: 'by-bound' | 'custom'
  intervalFillColor?: string
  intervalShowMainValues?: boolean
  intervalShowBoundValues?: boolean
  rangeLowerField?: string
  rangeUpperField?: string
  dumbbellStartField?: string
  dumbbellEndField?: string
  dumbbellOrientation?: 'vertical' | 'horizontal'
  dumbbellShowDifference?: boolean
  dumbbellDifferenceFormat?: 'absolute' | 'percent'
  dumbbellDifferencePosition?: 'start' | 'middle' | 'end'
  dumbbellPercentDecimals?: number
  dumbbellShowStartValue?: boolean
  dumbbellShowEndValue?: boolean
  dumbbellConnectorColor?: string
  dumbbellConnectorWidth?: number
  dumbbellConnectorOpacity?: number
  dumbbellConnectorType?: 'solid' | 'dashed' | 'dotted'
  dumbbellColorByChange?: boolean
  dumbbellIncreaseColor?: string
  dumbbellDecreaseColor?: string
  dumbbellNeutralColor?: string
  dumbbellSort?: 'none' | 'difference' | 'start' | 'end'
  dumbbellSortDirection?: 'asc' | 'desc'
  slopeShowValues?: boolean
  slopeShowStartValue?: boolean
  slopeShowEndValue?: boolean
  slopeShowSeriesNames?: boolean
  /** @deprecated Older projects used this field. Y-axis labels now follow showYAxisLabels. */
  slopeShowYAxis?: boolean
  slopeShowChange?: boolean
  slopeChangeFormat?: 'absolute' | 'percent'
  slopeChangePosition?: 'start' | 'middle' | 'end'
  slopeChangePercentDecimals?: number
  slopeColorByChange?: boolean
  slopeIncreaseColor?: string
  slopeDecreaseColor?: string
  slopeNeutralColor?: string
  bumpMode?: 'rank' | 'value'
  bumpRankDirection?: 'desc' | 'asc'
  bumpShowStartLabels?: boolean
  bumpSmooth?: boolean
  indexBaseXValue?: string
  seasonalAccentYears?: string[]
  seasonalMutedColor?: string
  seasonalMutedOpacity?: number
  movingAverageWindow?: number
  movingAverageMinObservations?: number
  movingAverageDayOfYear?: boolean
  movingAverageRawOpacity?: number
  heatmapYField?: string
  calendarHeatmapLayout?: 'weeks' | 'month-days' | 'month-years'
  calendarSquareCells?: boolean
  heatmapLowColor?: string
  heatmapMidColor?: string
  heatmapHighColor?: string
  heatmapScaleMode?: 'sequential' | 'diverging' | 'logarithmic'
  heatmapMidpoint?: number
  heatmapShowScale?: boolean
  colorScaleLengthPercent?: number
  colorScaleThickness?: number
  heatmapScalePosition?: 'right' | 'left' | 'top' | 'bottom'
  heatmapScaleMin?: number | null
  heatmapScaleMax?: number | null
  heatmapCellGap?: number
  heatmapRowSort?: 'none' | 'average' | 'min' | 'max' | 'last'
  heatmapRowSortDirection?: 'ascending' | 'descending'
  heatmapMissingColor?: string
  heatmapMissingLabel?: string
  waffleLabelPosition?: 'right' | 'inside' | 'legend'
  waffleLabelColor?: 'text' | 'category' | 'auto'
  waffleLabelBackground?: boolean
  waffleShowValues?: boolean
  waffleFillDirection?: 'bottom' | 'top' | 'corner'
  waffleCorner?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  waffleCellValue?: number
  /** Resolved by the composition layout for its rendered panels. */
  waffleCellLayout?: { pitch: number; gap: number; top: number }
  waffleShowUnitLegend?: boolean
  waffleUnitLegendPosition?: 'top' | 'bottom' | 'left' | 'right'
  waffleUnitLabel?: string
  waffleUnitLegendText?: ChartTextStyle
  waffleDescriptionText?: ChartTextStyle
  waffleColumns?: number
  waffleRows?: number
  waffleGap?: number
  waffleRadius?: number
  pieInnerRadius?: number
  pieStartAngle?: number
  pieLabelPosition?: 'outside' | 'inside'
  pieValueFormat?: 'absolute' | 'percent' | 'both'
  pieShowNames?: boolean
  mapShowNames?: boolean
  mapLabelFormat?: 'name' | 'code'
  mapBorderColor?: string
  mapBorderWidth?: number
  mapTileGap?: number
  sankeyTargetField?: string
  sankeyOrientation?: 'horizontal' | 'vertical'
  sankeyNodeWidth?: number
  sankeyNodeGap?: number
  sankeyLinkOpacity?: number
  sankeyCurvature?: number
  sankeyLinkColor?: 'source' | 'target' | 'single'
  sankeyUniformLinkColor?: string
  sankeyLabelPosition?: 'outside' | 'inside'
  sankeyCompactLabels?: boolean
  sankeyShowNames?: boolean
  sankeyPercentBase?: 'total' | 'parent'
  sankeyValueFormat?: 'absolute' | 'percent' | 'both'
  sankeyLabelColorByCategory?: boolean
  sankeyNodeAlign?: 'left' | 'justify'
  treemapSubcategoryField?: string
  treemapGap?: number
  treemapGroupGap?: number
  treemapShowGroupLabels?: boolean
  treemapShowLeafLabels?: boolean
  treemapShowGroupValues?: boolean
  treemapShowLeafValues?: boolean
  treemapGroupLabelPosition?: TreemapLabelPosition
  treemapLabelPosition?: TreemapLabelPosition
  treemapGroupText?: ChartTextStyle
  treemapLeafText?: ChartTextStyle
  treemapGroupOrder?: string[]
  treemapLeafOrder?: Record<string, string[]>
  treemapHiddenCategories?: string[]
  treemapValueFormat?: 'absolute' | 'percent'
  intervalGroups?: Array<{ main: string; lower: string; upper: string; showBounds?: boolean; showBoundNames?: boolean }>
  scatterOrderField?: string
  scatterOrderDirection?: 'asc' | 'desc'
  scatterConnectionWidth?: number
  scatterConnectionType?: 'solid' | 'dashed' | 'dotted'
  scatterConnectionOpacity?: number
  scatterLabelField?: string
  scatterSizeField?: string
  scatterColorField?: string
  scatterPointSize?: number
  scatterSizeMin?: number
  scatterSizeMax?: number
  scatterSizeLegend?: boolean
  scatterSizeLegendTitle?: string
  scatterSizeLegendPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  scatterOpacity?: number
  scatterBorderWidth?: number
  scatterHollow?: boolean
  scatterShowLabels?: boolean
  scatterLabelPosition?: 'auto' | 'top' | 'right' | 'bottom' | 'left'
  distributionLabelField?: string
  distributionShowLabels?: boolean
  distributionLabelPosition?: 'top' | 'right' | 'bottom' | 'left'
  scatterTrendline?: boolean
  scatterTrendColor?: string
  scatterTrendWidth?: number
  scatterTrendType?: 'solid' | 'dashed' | 'dotted'
  scatterTrendBand?: boolean
  scatterTrendBandOpacity?: number
  scatterXReference?: number | null
  scatterYReference?: number | null
  scatterReferenceColor?: string
  scatterReferenceWidth?: number
  scatterReferenceType?: 'solid' | 'dashed' | 'dotted'
  scatterQuadrants?: boolean
  scatterQuadrantColors?: [string, string, string, string]
  scatterQuadrantLabels?: [string, string, string, string]
  distributionGroupField?: string
  distributionLayoutMode?: 'measures' | 'categories'
  distributionCategoryOrder?: string[]
  distributionCategoryStyles?: Record<string, { color?: string; label?: string; visible?: boolean }>
  distributionOrientation?: 'horizontal' | 'vertical'
  distributionPointSize?: number
  distributionPointOpacity?: number
  distributionTickWidth?: number
  distributionJitter?: number
  distributionWidth?: number
  distributionBandwidth?: number
  distributionViolinMode?: 'full' | 'half' | 'split'
  distributionViolinSummaryMode?: 'box' | 'lines'
  distributionViolinShowWhiskers?: boolean
  distributionViolinHalfSide?: 'first' | 'second'
  distributionViolinSplitFirst?: string
  distributionViolinSplitSecond?: string
  distributionRaincloudPointMode?: 'overlay' | 'separate'
  distributionShowPoints?: boolean
  distributionShowAllPoints?: boolean
  distributionShowMedian?: boolean
  distributionSummaryStatistic?: 'median' | 'mean'
  distributionSummaryWidth?: number
  distributionSummaryLength?: number
  distributionShowOutliers?: boolean
  distributionHistogramUnit?: 'count' | 'percent'
  /** Resolved by the composition layout for histogram panels. */
  distributionFrequencyDomain?: { min: number; max: number; step: number }
  distributionBinCount?: number
  distributionHistogramMin?: number | null
  distributionHistogramMax?: number | null
  distributionHistogramLabels?: 'none' | 'count' | 'range'
  distributionHistogramRangeDecimals?: number
  distributionDensityFillOpacity?: number
  distributionRidgelineOverlap?: number
  scatterDiagonal?: boolean
  scatterDiagonalColor?: string
  scatterDiagonalWidth?: number
  scatterDiagonalType?: 'solid' | 'dashed' | 'dotted'
  axisTitleMode?: 'standard' | 'editorial'
  showLegend: boolean
  legendPosition?: 'top' | 'bottom' | 'left' | 'right'
  legendItemOverrides?: Record<string, LegendItemOverride>
  showDirectLabels?: boolean
  directLabelText?: ChartTextStyle
  directLabelGap?: number
  showDirectLabelLines?: boolean
  directLabelLineWidth?: number
  directLabelLineType?: 'solid' | 'dashed' | 'dotted'
  showHorizontalGrid: boolean
  showVerticalGrid: boolean
  gridColor: string
  gridWidth: number
  gridType: 'solid' | 'dashed' | 'dotted'
  yAxisScaleType?: 'linear' | 'log'
  showZeroLine?: boolean
  zeroLineColor?: string
  zeroLineWidth?: number
  zeroLineType?: 'solid' | 'dashed' | 'dotted'
  xAxisLabelRotate?: 0 | 30 | 45 | 60 | 90 | 'auto'
  xAxisLabelOverflow?: 'auto' | 'wrap' | 'truncate'
  categoryAxisLabelAlignment?: 'plot' | 'outer'
  valueAxisLabelPlacement?: 'outside' | 'above-grid'
  categoryLabelOverrides?: { x?: Record<string, string>; y?: Record<string, string> }
  canvasTextOverrides?: Record<string, { text?: string; style?: Partial<ChartTextStyle> }>
  legendMarker?: 'auto' | 'circle' | 'square' | 'line' | 'diamond' | 'triangle'
  legendLabelColorByCategory?: boolean
}

export type DateLabelFormat = 'auto' | 'year-full' | 'year-short' | 'year-first-full'
  | 'half-only' | 'half-only-ru' | 'half-year-en' | 'year-half-en' | 'half-year-ru' | 'year-half-ru'
  | 'quarter-only' | 'quarter-only-ru' | 'quarter-year' | 'year-quarter' | 'quarter-year-en' | 'year-quarter-en' | 'quarter-context-en' | 'quarter-context-ru'
  | 'month-year' | 'month-short-year' | 'year-month' | 'month-only-ru' | 'month-full-ru' | 'month-number' | 'month-number-year' | 'month-only-en' | 'month-en-year' | 'year-month-en' | 'year-month-ru' | 'month-context-ru' | 'month-context-en'
  | 'day-month' | 'day-month-year' | 'date-dmy-slash' | 'date-mdy-slash' | 'date-dmy-en' | 'date-dmy-ru' | 'date-mdy-en' | 'day-context-month-ru' | 'day-context-month-en' | 'iso'
  | 'week-only' | 'week-only-ru' | 'week-year' | 'week-year-en' | 'year-week-en' | 'year-week-ru' | 'week-context-en' | 'week-context-ru'

export interface ChartPlugin {
  id: ChartKind
  label: string
  category: 'dual-axis' | 'point-comparison' | 'comparison' | 'bar-horizontal' | 'trend' | 'smoothing' | 'area' | 'relationship' | 'distribution' | 'heatmap' | 'hierarchy' | 'composition' | 'geography'
  capabilities: ChartCapabilities
  settings: ChartSettingsCapabilities
  defaultConfig: Partial<ChartConfig>
  inferMapping(table: DataTable): Pick<ChartConfig, 'xField' | 'yField' | 'yFields'>
  validate(table: DataTable, config: ChartConfig): ChartValidationResult
  compile(table: DataTable, config: ChartConfig): import('../entities/chart/model/ChartScene').ChartScene
  /** @deprecated Compatibility boundary for consumers not migrated to ChartScene yet. */
  buildOption(table: DataTable, config: ChartConfig): Record<string, unknown>
}

export interface ChartCapabilities {
  coordinateSystem: 'cartesian' | 'hierarchy' | 'matrix' | 'custom' | 'radial'
  axes: false | { category?: { placements: Array<'side' | 'internal'> }; lane?: { placements: Array<'side'> }; value?: { scaleTypes: Array<'linear' | 'log' | 'date'> }; x?: { scaleTypes: Array<'linear' | 'date'> }; y?: { scaleTypes: Array<'linear' | 'log'> } }
  guides: Array<'legend' | 'direct-series' | 'color-scale' | 'size-scale'>
  endpointLabels?: boolean
  valueLabels?: boolean
  markers?: boolean
  orientation?: Array<'vertical' | 'horizontal'>
  stacking?: Array<'none' | 'stacked' | 'normalized'>
}

export interface ChartValidationResult {
  ok: boolean
  errors: Array<{ field: string; message: string }>
}

export interface ChartSettingsCapabilities {
  sections: Array<'series' | 'annotations' | 'grid' | 'text' | 'headings' | 'axes' | 'legend-values' | 'credits'>
  series: Array<'color' | 'line' | 'markers'>
  features: {
    directLabels: boolean
    barLayout: boolean
    dataPreparation: boolean
    normalizedStack: boolean
    areaLayout: boolean
    scatterLayout: boolean
    distributionLayout: boolean
    lineVariant: boolean
  }
}
