import { annotationPlaceholder } from './core/textPlaceholders'
import { resolveCalendarLayout } from './features/chart-types/heatmap/calendar'
import type { AxisScaleReadout } from './features/chart-renderer/echarts/axisScaleReadout'
import { butterflyFields } from './features/chart-types/butterfly/compiler'
import { DEFAULT_MULTIPLES_SETTINGS } from './features/editor/model/multiples'
import { measureTextWidth } from './core/textMetrics'
import { panelSourceColumns, panelSourceIds, selectPanelSources, sourceFieldLabel, sourceGroups, PRIMARY_SOURCE, createDataSource, scopeSourceMetric, sourceCatalog, sourceTypes } from './core/dataSources'
import { inheritPanelSeriesColors, panelReferenceConfig, syncRepeatedPanelItems } from './features/editor/model/repeatedPanelItems'
import { canvasObjectFrame, projectCanvasObjects, reflowCanvasObjects, type ObjectLayoutFrame } from './features/editor/model/canvasObjectLayout'
import { RichTextSelectionContext, type RichTextSelection } from './components/RichTextSelectionContext'
import { defaultDecorationColor, updateChartTextStyle, updateChartTextContent } from './core/chartTextStyle'
import { isCanvasTextSection, mergeCanvasTextChanges } from './features/editor/model/canvasTextEditing'
import { createPerthClimateDemoConfig, perthClimateDemoTable } from './features/editor/model/perthClimateDemo'
import { DualAxisAppearanceSettings, type DualAxisTarget } from './components/DualAxisSettings'
import { dualAxisLayerConfig, dualAxisSettings, dualAxisSide } from './features/chart-types/dual-axis/config'
import { SankeySettings } from './components/SankeySettings'
import { detachDecorationText } from './components/decorationGeometry'
import { samePlotConfig } from './core/chartPlotConfig'
import { AnnotationSettings, type AnnotationTool, type AnnotationPlacement } from './components/AnnotationSettings'
import { WaffleSettings } from './components/WaffleSettings'
import { heatmapAxisLineDefaults, heatmapGridDefaults, isScatterChart, isPairedComparisonChart, isCompositionChart, isHorizontalChart, isMarimekkoChart, isPieChart, supportsDateLineInset, usesHorizontalAxes } from './core/chartKinds'
import { PieSettings } from './components/PieSettings'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction, type Ref } from 'react'
import './App.css'
import './components/SeriesOrder.css'
import type { ChartCanvasHandle, ChartSettingsSection } from './components/ChartCanvas'
import { NumberInput } from './components/NumberInput'
import { DataReview } from './components/DataReview'
import { tableForSelection, type DataSelection } from './core/dataSelection'
import { StyleTransferActions } from './components/StyleTransferActions'
import { MarkerSettings } from './components/MarkerSettings'
import { ChartTemplates } from './components/ChartTemplates'
import { SettingsCategoryTabs, type SettingsCategory } from './components/SettingsCategoryTabs'
import { SettingsCheckbox } from './components/SettingsCheckbox'
import { BarSelectionControls } from './components/BarSelectionControls'
import { SeriesOrderList } from './components/SeriesOrderList'
import { ElementSelectionParent, ValueLabelFields, ValueLabelSelectionControls } from './components/ValueLabelSelectionControls'
import { TextStyleEditor } from './components/TextStyleEditor'
import { ColorControl } from './components/PickerControls'
import { ChartSettingsPanel } from './components/ChartSettingsPanel'
import { LineAppearanceFields, LineAppearanceSettings } from './components/LineAppearanceSettings'
import { HeroSymbolTrail } from './components/HeroSymbolTrail'
import './components/FileDropEffect.css'
import { CanvasSettings } from './components/CanvasSettings'
import type { SpacingKey } from './features/editor/model/canvasSpacing'
import { NumberAffixSettings, NumberFormatSettings } from './components/NumberFormatSettings'
import { ScatterSeriesDefaults, ScatterSettings } from './components/ScatterSettings'
import { isNativeBarKind } from './features/chart-types/bar/compiler'
import { isNativeLineKind } from './features/chart-types/line/compiler'
import { MapSettings } from './components/MapSettings'
import { inferMapRegionField, isMapChart, isTileMapChart, mapPresetForKind, mapChartPresets } from './features/chart-types/map/catalog'
import { HeatmapSettings } from './components/HeatmapSettings'
import { prepareHeatmapData } from './features/chart-types/heatmap/compiler'
import { TreemapSettings } from './components/TreemapSettings'
import { LollipopSettings } from './components/LollipopSettings'
import { DistributionSettings, usesDistributionSettingsGroups } from './components/DistributionSettings'
import { LineVariantSettings, SeasonalLineOpacity } from './components/LineVariantSettings'
import { configuredIntervalGroups, isNativeIntervalKind, orderIntervalLegendItems } from './features/chart-types/interval/compiler'
import { chartTableForConfig, prepareChartData } from './core/chartData'
import { createGridFromData, type GridPlan, type GridRequest } from './features/editor/model/multiplesFromData'
import { MultiplesFromDataDialog } from './features/editor/ui/MultiplesFromDataDialog'
import { orderChartSeries, slopePositionKey } from './core/chartScale'
import { getSeriesColor, seriesPalette } from './core/seriesColor'
import { activeLineColorDistribution } from './core/lineSeriesColors'
import { SeriesColorSettings } from './components/SeriesColorSettings'
import { convertColumn, editCell, inferTypes, profileData, renameColumn } from './core/dataProfile'
import { categoricalDemoTable, demoTable, distributionDemoTable, dumbbellDemoTable, entrepreneurshipDifficultiesDemoTable } from './core/demoData'
import { normalizeInWorker } from './core/workerClient'
import { removeColumns, removeDuplicateRows, removeReviewRows, transposeTable } from './core/dataQuality'
import type { ChartAnnotation, ChartConfig, ChartDecoration, ChartElementSelection, ChartKind, ChartPlugin, ChartSeriesSelection, ColumnType, DataTable } from './core/types'
import { distributionVisualDefaults, isBarChart, isDistributionChart as isDistributionKind, isLineLikeChart, isLollipopChart, isAreaChart, isStackedChart, usesInlineLineVariantSettings } from './core/chartKinds'
import { createDefaultChartConfig } from './entities/chart/model/defaultChartConfig'
import { useEditorHistory } from './features/editor/model/useEditorHistory'
import { EditorHeader } from './features/editor/ui/EditorHeader'
import { MAX_PROJECT_BYTES, parseProject, serializeProject, type EditorProject } from './features/projects/project'
import { useProjectAutosave } from './features/projects/useProjectAutosave'
import { useNavigate } from 'react-router-dom'
import { EditorStepper, type EditorStep } from './features/editor/ui/EditorStepper'
import { MultiplesControls } from './features/editor/ui/MultiplesControls'
import { MultiplesCanvas } from './features/editor/ui/MultiplesCanvas'
import { sharedHeatmapReference, createPanelConfig, resizeMultiples, type Multiples } from './features/editor/model/multiples'
import { createRespondentGroupsDemoConfig, respondentGroupsDemoTable } from './features/editor/model/respondentGroupsDemo'
import { gridExampleNames } from './features/editor/model/gridExampleNames'
import { createZywooDemoConfig, zywooDemoTable } from './features/editor/model/zywooDemo'
import { createRussiaTurnoutDemoConfig, russiaTurnoutDemoTable } from './features/editor/model/russiaTurnoutDemo'
import { createUsBornInSameStateDemoConfig, usBornInSameStateDemoTable } from './features/editor/model/usBornInSameStateDemo'
import { createPutinVisitsEuropeDemoConfig, putinVisitsEuropeDemoTable } from './features/editor/model/putinVisitsEuropeDemo'
import { createF1ConstructorsDemoConfig, f1ConstructorsDemoTable } from './features/editor/model/f1ConstructorsDemo'
import { ChartTypePicker } from './features/editor/ui/ChartTypePicker'
import { inferScatterOrderField, inferBubbleSizeField } from './features/chart-types/xy/inference'
import { ArrowLeft, ArrowRight, CircleAlert, CircleX, ClipboardPaste, FileUp, Grid2x2Plus, History, Minus, Plus, RotateCcw, RotateCw, Sheet, SlidersHorizontal } from 'lucide-react'

import './components/SettingsPanel.css'
import './components/DataSettings.css'

const loadChartCanvas = () => import('./components/ChartCanvas')
const loadChartRegistry = () => import('./core/chartRegistry')
const preloadChartEditor = () => Promise.all([
  loadChartCanvas(),
  loadChartRegistry(),
  import('./components/echarts/loadEchartsForKind').then(({ preloadAllEcharts }) => preloadAllEcharts()),
])
const ChartCanvas = lazy(() => loadChartCanvas().then(({ ChartCanvas }) => ({ default: ChartCanvas })))
const DateFormatDialog = lazy(() => import('./components/DateFormatDialog').then(({ DateFormatDialog }) => ({ default: DateFormatDialog })))
const DataTransformDialog = lazy(() => import('./components/DataTransformDialog').then(({ DataTransformDialog }) => ({ default: DataTransformDialog })))
const ExcelSheetDialog = lazy(() => import('./components/ExcelSheetDialog').then(({ ExcelSheetDialog }) => ({ default: ExcelSheetDialog })))

interface HistorySnapshot { table: DataTable; dataSelection?: DataSelection; types: Record<string, ColumnType>; config: ChartConfig; label: string; time: number }
interface Workbook { fileName: string; sheets: Array<{ name: string; table: DataTable }>; source?: string }
interface WorkbookSelection { workbook: Workbook; index: number }
type CopiedStyle = { kind: 'series'; style: ChartConfig['seriesStyles'][string] } | { kind: 'element'; style: ChartConfig['elementStyles'][string] }
type ChartModeState = Pick<ChartConfig, 'showXAxisTitle' | 'showYAxisTitle' | 'showXAxisLine' | 'showYAxisLine' | 'showXTicks' | 'showYTicks' | 'showHorizontalGrid' | 'showVerticalGrid' | 'showValues' | 'showLegend' | 'showDirectLabels'>
const chartModeKeys = ['showXAxisTitle', 'showYAxisTitle', 'showXAxisLine', 'showYAxisLine', 'showXTicks', 'showYTicks', 'showHorizontalGrid', 'showVerticalGrid', 'showValues', 'showLegend', 'showDirectLabels'] as const
export const chartModeState = (config: ChartConfig) => Object.fromEntries(chartModeKeys.map((key) => [key, config[key]])) as ChartModeState
const axisGridDefaults = (kind: ChartKind): Partial<ChartModeState> => isScatterChart(kind)
  ? { showXAxisLine: true, showYAxisLine: true, showHorizontalGrid: true, showVerticalGrid: true }
  : isHorizontalChart(kind)
  ? { showXAxisLine: true, showYAxisLine: false, showHorizontalGrid: false, showVerticalGrid: true }
  : isDistributionKind(kind)
  ? { showXAxisLine: true, showYAxisLine: false, showXTicks: true, showYTicks: false, showHorizontalGrid: true, showVerticalGrid: false }
  : { showXAxisLine: true, showYAxisLine: false, showHorizontalGrid: true, showVerticalGrid: false }
const defaultChartMode = chartModeState(createDefaultChartConfig())
const createInitialChartConfig = (): ChartConfig => ({ ...createDefaultChartConfig(), kind: 'line' })
export const chartModeDefaults = (kind: ChartKind): ChartModeState => ({
  ...defaultChartMode,
  ...axisGridDefaults(kind),
  ...(kind === 'dual-axis' ? { showLegend: true, showDirectLabels: false, showYAxisTitle: true } : {}),
  ...(kind === 'histogram' || kind === 'kde-plot' ? { showLegend: true } : {}),
  ...(kind === 'slope' ? { showValues: true, showLegend: false, showDirectLabels: false, showYAxisTitle: false, showYAxisLabels: true, showYAxisLine: false, showYTicks: false } : {}),
  ...(isMarimekkoChart(kind) ? { showValues: true, showLegend: true, showDirectLabels: false, showXAxisTitle: false, showYAxisTitle: false, showXTicks: false, showHorizontalGrid: false } : {}),
  ...(kind === 'stream-graph' ? { showLegend: false, showDirectLabels: true, showValues: false, showYAxisLabels: false, showYAxisTitle: false, showYAxisLine: false, showYTicks: false, showHorizontalGrid: false } : {}),
  ...(kind === 'bump' ? { showLegend: false, showDirectLabels: true, showValues: false } : {}),
  ...(kind === 'heatmap' ? { showYAxisTitle: false, ...heatmapGridDefaults, ...heatmapAxisLineDefaults } : {}),
  ...(isMapChart(kind) || kind === 'treemap' || kind === 'sankey' ? { showXAxisTitle: false, showYAxisTitle: false, showXAxisLine: false, showYAxisLine: false, showXTicks: false, showYTicks: false, showHorizontalGrid: false, showVerticalGrid: false, showValues: !isMapChart(kind), showLegend: false, showDirectLabels: false } : {}),
})
// A chart switch keeps document colors while resetting chart-specific layout and marks.
export function resetChartPresentation(previous: ChartConfig): ChartConfig {
  const next = createDefaultChartConfig()
  const documentKeys = [
    'canvasPreset', 'canvasWidth', 'canvasHeight', 'canvasBackground', 'canvasTheme', 'autoFitCanvas',
    'axisLineColor', 'gridColor', 'zeroLineColor',
    'canvasMarginTop', 'canvasMarginRight', 'canvasMarginBottom', 'canvasMarginLeft',
    'title', 'subtitle', 'note', 'source', 'titleHtml', 'subtitleHtml', 'noteHtml', 'sourceHtml',
    'titleText', 'subtitleText', 'noteText', 'sourceText', 'showTitle', 'showSubtitle', 'showNote', 'showSource',
    'titleSubtitleGap', 'headerPlotGap', 'headerLegendGap', 'legendPlotGap', 'plotFooterGap', 'noteSourceGap',
    'palette', 'paletteName', 'paletteBaseColor', 'paletteGradientColors', 'paletteGradientSteps', 'paletteMonoSteps', 'paletteReversed', 'paletteOriginal', 'color', 'customFonts',
    'xField', 'yField', 'yFields', 'seriesField', 'preferredDataSelection', 'aggregation', 'distributionGroupField', 'facetFilters',
    'dataSourceIds', 'sourceMappings', 'seriesMappings', 'timeAlignment', 'connectIrregularPoints',
  ] as const
  const textColors = [
    ['axisTitleText', 'axisTitleText'], ['axisLabelText', 'axisLabelText'],
    ['xAxisTitleText', 'axisTitleText'], ['yAxisTitleText', 'axisTitleText'],
    ['xAxisLabelText', 'axisLabelText'], ['yAxisLabelText', 'axisLabelText'],
    ['legendText', 'legendText'], ['valueText', 'valueText'], ['directLabelText', 'legendText'],
    ['waffleUnitLegendText', 'legendText'], ['treemapGroupText', 'valueText'], ['treemapLeafText', 'valueText'],
  ] as const
  const styles = Object.fromEntries(textColors.map(([key, fallback]) => [key, {
    ...(next[key] ?? next[fallback]), color: (previous[key] ?? previous[fallback]).color,
  }]))
  return { ...next, ...Object.fromEntries(documentKeys.map((key) => [key, previous[key]])), ...styles, xAxisTitle: previous.xField, yAxisTitle: previous.yField } as ChartConfig
}
export const shouldHideXAxisTitle = (kind: ChartKind, xFieldType: ColumnType | undefined) => xFieldType === 'date' && !isScatterChart(kind)
export const compatibleMeasureSelection = (selected: string[], available: string[], fallback: string) => {
  const compatible = selected.filter((field) => available.includes(field))
  return compatible.length ? compatible : [available[0] ?? fallback]
}
export const rememberDataSelection = (previous: ChartConfig, next: ChartConfig): ChartConfig => {
  if (previous.kind !== next.kind) return next
  const measuresChanged = previous.yFields.length !== next.yFields.length || previous.yFields.some((field, index) => field !== next.yFields[index])
  if (!measuresChanged && previous.xField === next.xField && previous.seriesField === next.seriesField) return next
  const preferred = next.preferredDataSelection === previous.preferredDataSelection
    ? preferredChartMapping(previous)
    : next.preferredDataSelection ?? { xField: next.xField, yFields: next.yFields, seriesField: next.seriesField }
  return { ...next, preferredDataSelection: {
    ...preferred,
    xField: previous.xField !== next.xField ? next.xField : preferred.xField,
    yFields: measuresChanged ? [...next.yFields] : preferred.yFields,
    seriesField: previous.seriesField !== next.seriesField ? next.seriesField : preferred.seriesField,
  } }
}

function preferredChartMapping(config: ChartConfig): NonNullable<ChartConfig['preferredDataSelection']> {
  const saved = config.preferredDataSelection
  const limited = isCompositionChart(config.kind) || isPairedComparisonChart(config.kind)
    || ['treemap', 'sankey', 'waterfall', 'seasonal-line', 'calendar-heatmap', 'range-line', 'step-range-line', 'confidence-line'].includes(config.kind)
    || isMapChart(config.kind)
  if (saved && (saved.adaptedFor === config.kind || limited && config.yFields.every((field) => saved.yFields.includes(field)))) return saved
  return { xField: config.xField, yFields: config.yFields, seriesField: config.seriesField }
}

export const moveTreemapItem = (items: string[], source: string, target?: string, placement: 'before' | 'after' = 'before') => {
  if (!items.includes(source) || source === target) return items
  const next = items.filter((item) => item !== source)
  const targetIndex = target ? next.indexOf(target) : -1
  next.splice(targetIndex < 0 ? next.length : targetIndex + (placement === 'after' ? 1 : 0), 0, source)
  return next
}
const changedKeys = (before: Record<string, unknown> = {}, after: Record<string, unknown> = {}) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => before[key] !== after[key])

export const designChangeKey = (before: ChartConfig, after: ChartConfig): string => changedKeys(before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>).flatMap((key) => {
  if (key === 'annotationLayout') return []
  if (key === 'multiples' && before.multiples && after.multiples && !changedKeys(before.multiples as unknown as Record<string, unknown>, after.multiples as unknown as Record<string, unknown>).some((key) => key !== 'panels') && before.multiples.panels.length === after.multiples.panels.length && before.multiples.panels.every((panel, index) => {
    const next = after.multiples!.panels[index]
    return panel === next || panel && next && panel.id === next.id && designChangeKey(panel.config, next.config) === ''
  })) return []
  if (key !== 'elementStyles' && key !== 'seriesStyles' && key !== 'treemapLeafOrder') return [key]
  const previous = before[key] as Record<string, Record<string, unknown> | string[] | undefined> | undefined
  const next = after[key] as Record<string, Record<string, unknown> | string[] | undefined> | undefined
  return changedKeys(previous, next).flatMap((item) => {
    const previousItem = previous?.[item], nextItem = next?.[item]
    if (Array.isArray(previousItem) || Array.isArray(nextItem)) return [`${key}:${item}`]
    const properties = changedKeys(previousItem, nextItem)
    return properties.length ? properties.map((property) => `${key}:${item}:${property}`) : [`${key}:${item}`]
  })
}).sort().join('|')

const AddDataSourcesDialog = lazy(() => import('./components/AddDataSourcesDialog').then((module) => ({ default: module.AddDataSourcesDialog })))

function App() {
  const [step, setVisibleStep] = useState<EditorStep>('source')
  const [projectStep, setProjectStep] = useState<Exclude<EditorStep, 'source'>>('data')
  const setStep = (next: EditorStep) => {
    setVisibleStep(next)
    if (next !== 'source') setProjectStep(next)
  }
  const [hasData, setHasData] = useState(false)
  const [sourceTable, setTable] = useState<DataTable>(demoTable)
  const [reviewSourceId, setReviewSourceId] = useState(PRIMARY_SOURCE)
  const [showAddSources, setShowAddSources] = useState(false)
  const [dataSelection, setDataSelection] = useState<DataSelection>()
  const chartStep = step === 'chart' || step === 'design'
  const table = useMemo(() => sourceCatalog(chartStep ? tableForSelection(sourceTable, dataSelection) : sourceTable), [chartStep, sourceTable, dataSelection])
  const [storedTypes, setTypes] = useState<Record<string, ColumnType>>(inferTypes(demoTable))
  const types = useMemo(() => sourceTypes(sourceTable, storedTypes), [sourceTable, storedTypes])
  const reviewSource = sourceTable.sources?.find((source) => source.id === reviewSourceId)
  const reviewTable = reviewSource?.table ?? sourceTable
  const reviewTypes = reviewSource?.types ?? types
  const reviewSelection = reviewSource ? reviewSource.selection : dataSelection
  const [documentConfig, setDocumentConfigState] = useState(createInitialChartConfig)
  const setDocumentConfig: Dispatch<SetStateAction<ChartConfig>> = useCallback((action) => setDocumentConfigState((current) => {
    const next = typeof action === 'function' ? action(current) : action
    return reflowCanvasObjects(table, current, next)
  }), [table])
  const [wantsMultiples, setMultiplesMode] = useState(false)
  const [showGridBuilder, setShowGridBuilder] = useState(false)
  const multiplesMode = wantsMultiples && !!documentConfig.multiples
  const [selectedPanel, setSelectedPanel] = useState<number | null>(null)
  const lastSelectedPanel = useRef<string | null>(null)
  const [panelCanvasSize, setPanelCanvasSize] = useState<{ width: number; height: number; frame?: ObjectLayoutFrame }>({ width: 1000, height: 563 })
  const activePanel = multiplesMode && (step === 'chart' || step === 'design') && selectedPanel !== null ? documentConfig.multiples?.panels[selectedPanel] : null
  const activePanelId = activePanel?.id
  useEffect(() => {
    if (activePanelId) lastSelectedPanel.current = activePanelId
  }, [activePanelId])
  const config = useMemo(() => {
    if (!activePanel) return documentConfig
    const source = panelReferenceConfig(documentConfig.multiples!, selectedPanel!, table)
    return projectCanvasObjects(table, source, { ...source, canvasWidth: panelCanvasSize.width, canvasHeight: panelCanvasSize.height }, panelCanvasSize.frame)
  }, [activePanel, documentConfig, selectedPanel, table, panelCanvasSize])
  const chartTable = chartTableForConfig(table, config)
  const plotConfigRef = useRef(config)
  if (!samePlotConfig(plotConfigRef.current, config)) plotConfigRef.current = config
  const plotConfig = plotConfigRef.current
  const editingPanelIndex = activePanel ? selectedPanel : null
  const setConfig: Dispatch<SetStateAction<ChartConfig>> = useCallback((action) => setDocumentConfig((current) => {
    const panel = editingPanelIndex !== null ? current.multiples?.panels[editingPanelIndex] : null
    if (!panel || editingPanelIndex === null || !current.multiples) {
      const requested = typeof action === 'function' ? action(current) : action
      return rememberDataSelection(current, scopeSourceMetric(table, current, requested))
    }
    const source = panelReferenceConfig(current.multiples, editingPanelIndex, table)
    const view = projectCanvasObjects(table, source, { ...source, canvasWidth: panelCanvasSize.width, canvasHeight: panelCanvasSize.height }, panelCanvasSize.frame)
    const requested = typeof action === 'function' ? action(view) : action
    if (requested === view) return current
    const edited = reflowCanvasObjects(table, view, rememberDataSelection(view, scopeSourceMetric(table, view, requested)))
    const next = edited.annotations.length || edited.decorations?.length ? { ...edited, annotationLayout: (view.annotations.length || view.decorations?.length ? edited.annotationLayout : undefined) ?? panelCanvasSize.frame ?? canvasObjectFrame(table, edited) } : edited
    return { ...current, multiples: syncRepeatedPanelItems(table, current.multiples, editingPanelIndex, next) }
  }), [editingPanelIndex, setDocumentConfig, table, panelCanvasSize])
  const rememberObjectLayouts = useCallback((frames: Record<string, ObjectLayoutFrame>) => setDocumentConfig((current) => {
    if (!current.multiples) return current
    const panels = current.multiples.panels.map((panel) => panel && !panel.config.annotationLayout && frames[panel.id] ? { ...panel, config: { ...panel.config, annotationLayout: frames[panel.id] } } : panel)
    return panels.some((panel, index) => panel !== current.multiples!.panels[index]) ? { ...current, multiples: { ...current.multiples, panels } } : current
  }), [setDocumentConfig])
  const [sheetUrl, setSheetUrl] = useState('')
  const [pastedTable, setPastedTable] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [processingProgress, setProcessingProgress] = useState(0)
  const [dateFormatColumn, setDateFormatColumn] = useState<string | null>(null)
  const [showTransformDialog, setShowTransformDialog] = useState<{ column?: string; operation?: 'fill' | 'change' } | null>(null)
  const [excelWorkbook, setExcelWorkbook] = useState<Workbook | null>(null)
  const [activeSheet, setActiveSheet] = useState<(WorkbookSelection & { originalTable: DataTable; originalConfig: ChartConfig }) | null>(null)
  const [directLabelControlsHost, setDirectLabelControlsHost] = useState<HTMLDivElement | null>(null)
  const [fileDragging, setFileDragging] = useState(false)
  const fileDragDepth = useRef(0)
  const fileDragOrigin = useRef<{ x: number; y: number } | null>(null)
  const [fileDropBurst, setFileDropBurst] = useState(false)
  const fileDropBurstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (fileDropBurstTimer.current) clearTimeout(fileDropBurstTimer.current) }, [])
  const [selectedElement, setSelectedElement] = useState<ChartElementSelection | null>(null)
  const [selectedSeries, setSelectedSeries] = useState<ChartSeriesSelection | null>(null)
  const [selectedAnnotation, setSelectedAnnotation] = useState<string | null>(null)
  const [decorationLayouts, setDecorationLayouts] = useState<ChartDecoration[]>([])
  const updateDecorationLayouts = useCallback((layouts: ChartDecoration[]) => setDecorationLayouts((current) => JSON.stringify(current) === JSON.stringify(layouts) ? current : layouts), [])
  const [pickingDecorationEndpoint, setPickingDecorationEndpoint] = useState<'start' | 'end'>('end')
  const [pickingDecorationAnchor, setPickingDecorationAnchor] = useState<'text' | 'data' | null>(null)
  const [annotationTool, setAnnotationTool] = useState<AnnotationTool | null>(null)
  const [insetMode, setInsetMode] = useState<'range' | 'selected' | null>(null)
  const canEditInset = (!multiplesMode || activePanel) && supportsDateLineInset(config.kind) && types[config.xField] === 'date'
  const updatePanelCanvasSize = useCallback((width: number, height: number, frame?: ObjectLayoutFrame) => setPanelCanvasSize((current) => current.width === width && current.height === height && JSON.stringify(current.frame) === JSON.stringify(frame) ? current : { width, height, frame }), [])
  const annotationCanvasWidth = activePanel ? panelCanvasSize.width : (config.canvasWidth ?? 1000)
  const annotationCanvasHeight = activePanel ? panelCanvasSize.height : (config.canvasHeight ?? 563)
  const [selectedDecoration, setSelectedDecoration] = useState<string | null>(null)
  const [richTextSelection, setRichTextSelection] = useState<RichTextSelection | null>(null)
  const richTextContext = useMemo(() => ({ selection: richTextSelection, setSelection: setRichTextSelection }), [richTextSelection])
  const [selectedSettingsSection, setSelectedSettingsSection] = useState<ChartSettingsSection | null>(null)
  const [dualAxisTarget, setDualAxisTarget] = useState<DualAxisTarget>('common')
  const [spacingFocus, setSpacingFocus] = useState<SpacingKey | null>(null)
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory>('chart')
  useEffect(() => { if (settingsCategory !== 'annotations' || step !== 'design') { setAnnotationTool(null); setPickingDecorationAnchor(null) } }, [settingsCategory, step])
  useEffect(() => {
    const decoration = config.decorations?.find((item) => item.id === selectedDecoration)
    if (pickingDecorationAnchor && (!decoration || decoration.hidden || decoration.locked || pickingDecorationAnchor === 'text' && !config.annotations.some((item) => !item.hidden))) setPickingDecorationAnchor(null)
  }, [config.annotations, config.decorations, selectedDecoration, pickingDecorationAnchor])
  const [copiedStyle, setCopiedStyle] = useState<CopiedStyle | null>(null)
  const [canvasZoom, setCanvasZoom] = useState(1)
  const [chartModule, setChartModule] = useState<typeof import('./core/chartRegistry') | null>(null)
  const dataHistory = useEditorHistory<HistorySnapshot>(20)
  const designHistory = useEditorHistory<ChartConfig>(100)
  const { past, future } = dataHistory
  const { past: designPast, future: designFuture } = designHistory
  const { push: pushDesignHistory, discardFuture: discardDesignFuture } = designHistory
  const previousDesignConfig = useRef(documentConfig)
  const skipDesignHistory = useRef(false)
  const lastDesignCommit = useRef(0)
  const lastDesignChange = useRef('')
  const processingController = useRef<AbortController | null>(null)
  const importSequence = useRef(0)
  const chartRef = useRef<ChartCanvasHandle>(null)
  const multiplesRef = useRef<ChartCanvasHandle>(null)
  const issues = useMemo(() => profileData(reviewTable, reviewTypes), [reviewTable, reviewTypes])
  const numericColumns = useMemo(() => table.columns.filter((column) => types[column] === 'number'), [table.columns, types])
  const chartSeries = useMemo(() => {
    const config = plotConfig
    if (step !== 'chart' && step !== 'design') return []
    if (isCompositionChart(config.kind)) {
      const plugin = chartModule?.getChartPlugin(config.kind)
      if (!plugin?.validate(table, config).ok) return []
      const plot = plugin.compile(table, config).plot
      return (plot.kind === 'pie' || plot.kind === 'waffle') ? plot.slices.map((slice) => ({ name: slice.name, color: slice.color, data: [slice.value] })) : []
    }
    if (isScatterChart(config.kind)) {
      const plugin = chartModule?.getChartPlugin(config.kind)
      if (!plugin?.validate(table, config).ok) return []
      const plot = plugin.compile(table, config).plot
      return plot.kind === 'xy' ? plot.series.map((series) => ({ name: series.name, color: series.color, data: series.points.map((point) => point.y) })) : []
    }
    if (config.kind === 'histogram' && chartModule) {
      const plugin = chartModule.getChartPlugin(config.kind)
      if (!plugin.validate(chartTable, config).ok) return []
      const plot = plugin.compile(chartTable, config).plot
      if (plot.kind === 'distribution') return [...new Map(plot.groups.map((group) => [group.sourceSeriesName, { name: group.sourceSeriesName, color: group.color, data: group.observations.map((observation) => observation.value) }])).values()]
    }
    if (isNativeIntervalKind(config.kind) && chartModule) {
      const plot = chartModule.getChartPlugin(config.kind).compile(chartTable, config).plot
      if (plot.kind === 'interval') return orderIntervalLegendItems(plot.groups, plot.series, ({ id }) => id).map(({ name, color, points }) => ({ name, color, data: points.map((point) => point.value) }))
    }
    if (activeLineColorDistribution(config) && chartModule) {
      const plot = chartModule.getChartPlugin(config.kind).compile(chartTable, config).plot
      if (plot.kind === 'line' || plot.kind === 'slope') return plot.series.filter((series) => !('reference' in series && series.reference))
        .map(({ name, color, points }) => ({ name, color, data: points.map((point) => point.value) }))
      if (plot.kind === 'smoothing') return plot.sourceGroups.map((group) => ({
        name: group.sourceName, color: group.color,
        data: plot.layers.find((layer) => layer.id === group.rawLayerId)?.points.map((point) => point.value) ?? [],
      }))
    }
    if (config.kind === 'stream-graph' && chartModule) {
      const plugin = chartModule.getChartPlugin(config.kind)
      if (!plugin.validate(table, config).ok) return []
      const plot = plugin.compile(table, config).plot
      if (plot.kind === 'area') return [...plot.series].reverse().map((series) => ({ name: series.name, color: series.color, data: series.points.map((point) => point.value) }))
    }
    const ordered = config.kind === 'heatmap' ? prepareHeatmapData(chartTable, config).series
      : orderChartSeries(prepareChartData(chartTable, config).series, config.seriesOrder)
    const series = ordered.map((series, index) => ({ ...series, color: getSeriesColor(config, series.name, index) }))
    // The stacked list reads from the top of the plot, after palette slots are assigned.
    return isStackedChart(config.kind) ? series.reverse() : series
  }, [step, table, chartTable, plotConfig, chartModule])
  const seriesRows = useMemo(() => isCompositionChart(plotConfig.kind)
    ? chartSeries
    : chartSeries.map((series) => ({ ...series, label: sourceFieldLabel(table, series.name) })), [chartSeries, plotConfig.kind, table])
  const referenceRows = useMemo(() => (config.panelReferenceLines ?? []).map((reference) => ({ name: `reference:${reference.id}`, color: reference.style.color ?? config.color, label: reference.style.legendLabel?.trim() || sourceFieldLabel(table, reference.name) })), [config.panelReferenceLines, config.color, table])
  const interval = isNativeIntervalKind(config.kind)
  const scatterSeriesSettings = isScatterChart(config.kind)
  const inlineLineVariant = usesInlineLineVariantSettings(config.kind)
  const pieChart = isPieChart(config.kind)
  const heatmap = config.kind === 'heatmap'
  const stream = config.kind === 'stream-graph'
  const arrowPlot = config.kind === 'arrow-plot'
  const lineSeriesSettings = config.kind === 'line' || config.kind === 'spline' || config.kind === 'slope'
    || config.kind === 'moving-average-line' || config.kind === 'moving-average-scatter' || config.kind === 'connected-scatter'
    || (isAreaChart(config.kind) && !stream) || inlineLineVariant
  const hasSeriesColors = !arrowPlot && !config.colorEncoding && !['waterfall', 'heatmap', 'calendar-heatmap', 'treemap', 'sankey'].includes(config.kind) && !isMapChart(config.kind)
  const hasSeriesList = !arrowPlot && config.kind !== 'dual-axis' && !interval && chartSeries.length > 0
  const selectedListedSeries = selectedSeries && ((hasSeriesList || interval || config.kind === 'dual-axis') && chartSeries.some(({ name }) => name === selectedSeries.name)
    || referenceRows.some(({ name }) => name === selectedSeries.name))
  const selectedReference = config.panelReferenceLines?.find((reference) => `reference:${reference.id}` === selectedSeries?.name)
  const selectionConfig = selectedReference ? { ...selectedReference.source, showValues: false, seriesStyles: config.seriesStyles } : config.kind === 'dual-axis' ? dualAxisLayerConfig(config, dualAxisSide(config, selectedElement?.seriesName ?? selectedSeries?.name ?? '', chartSeries.map((series) => series.name))) : config
  const chartPlugin = useMemo(() => chartModule?.getChartPlugin(config.kind) ?? null, [chartModule, config.kind])
  const getValueLabels = useMemo(() => {
    let labels: ChartElementSelection[] | undefined
    return () => labels ??= chartStep && (!multiplesMode || activePanel) ? chartModule?.chartValueLabelSelections(table, plotConfig) ?? [] : []
  }, [chartStep, multiplesMode, activePanel, chartModule, table, plotConfig])
  useEffect(() => { if ((isMapChart(config.kind) || config.kind === 'sankey' || config.kind === 'treemap' || isCompositionChart(config.kind)) && settingsCategory === 'axes') setSettingsCategory('chart') }, [config.kind, settingsCategory])
  useEffect(() => { if (selectedSeries || selectedElement) setSettingsCategory('chart') }, [selectedElement, selectedSeries])
  useEffect(() => { if (selectedAnnotation || selectedDecoration) setSettingsCategory('annotations') }, [selectedAnnotation, selectedDecoration])
  const moveTreemapElement = (source: ChartElementSelection, target: ChartElementSelection, placement: 'before' | 'after') => {
    setConfig((current) => {
      if (!current.treemapSubcategoryField || source.key.startsWith('treemap-group:')) {
        const groups = getValueLabels().filter((item) => !current.treemapSubcategoryField || item.key.startsWith('treemap-group:')).map((item) => item.seriesName)
        return { ...current, treemapGroupOrder: moveTreemapItem(groups, source.seriesName, target.seriesName, placement) }
      }
      const leaves = getValueLabels().filter((item) => !item.key.startsWith('treemap-group:') && item.seriesName === source.seriesName).map((item) => item.label ?? item.category)
      return { ...current, treemapLeafOrder: { ...current.treemapLeafOrder, [source.seriesName]: moveTreemapItem(leaves, source.label ?? source.category, target.label ?? target.category, placement) } }
    })
  }

  useEffect(() => {
    if (chartModule || step !== 'chart' && step !== 'design') return
    void loadChartRegistry().then((module) => setChartModule(module))
  }, [chartModule, step])

  useEffect(() => {
    if (step !== 'data') return
    let active = true
    const timer = window.setTimeout(() => {
      void preloadChartEditor().then(([, module]) => {
        if (active) setChartModule((current) => current ?? module)
      })
    }, 150)
    return () => { active = false; window.clearTimeout(timer) }
  }, [step])

  useEffect(() => {
    requestAnimationFrame(() => window.scrollTo({ top: 0 }))
  }, [step])

  useEffect(() => {
    if (!isLineLikeChart(config.kind)) return
    setConfig((current) => {
      let changed = false
      const seriesStyles = { ...current.seriesStyles }
      chartSeries.forEach(({ name }) => { if (seriesStyles[name]?.lineWidth == null) { seriesStyles[name] = { ...seriesStyles[name], lineWidth: 3 }; changed = true } })
      return changed ? { ...current, seriesStyles } : current
    })
  }, [chartSeries, config.kind, setConfig])

  useEffect(() => () => processingController.current?.abort(), [])

  useEffect(() => { const update = (event: Event) => setCanvasZoom((event as CustomEvent<number>).detail); window.addEventListener('canvas-view-zoom', update); return () => window.removeEventListener('canvas-view-zoom', update) }, [])

  useEffect(() => {
    if (skipDesignHistory.current) { skipDesignHistory.current = false; previousDesignConfig.current = documentConfig; return }
    if (step !== 'chart' && step !== 'design') { previousDesignConfig.current = documentConfig; return }
    const previous = previousDesignConfig.current
    if (previous === documentConfig) return
    const contentChange = designChangeKey(previous, documentConfig)
    if (!contentChange) { previousDesignConfig.current = documentConfig; return }
    const now = Date.now()
    const change = contentChange + (documentConfig.multiples !== previous.multiples ? `:${selectedPanel}:${JSON.stringify([documentConfig.multiples?.columns, documentConfig.multiples?.rows, documentConfig.multiples?.gap, documentConfig.multiples?.panels.map((panel) => panel?.id)])}:${activePanel && selectedPanel !== null && previous.multiples?.panels[selectedPanel] ? designChangeKey(previous.multiples.panels[selectedPanel]!.config, activePanel.config) : ''}` : '')
    if (change !== lastDesignChange.current || now - lastDesignCommit.current > 350) pushDesignHistory(structuredClone(previous))
    else discardDesignFuture()
    lastDesignCommit.current = now
    lastDesignChange.current = change
    previousDesignConfig.current = documentConfig
  }, [documentConfig, discardDesignFuture, pushDesignHistory, step, selectedPanel, activePanel])

  const restoreDesign = (snapshot: ChartConfig | null) => {
    if (!snapshot) return
    skipDesignHistory.current = true; lastDesignCommit.current = 0; lastDesignChange.current = ''
    if (activePanelId) {
      const index = snapshot.multiples?.panels.findIndex((panel) => panel?.id === activePanelId) ?? -1
      setSelectedPanel(index >= 0 ? index : null)
    }
    setDocumentConfig(snapshot)
  }
  const undoDesign = () => restoreDesign(designHistory.undo(structuredClone(documentConfig)))
  const redoDesign = () => restoreDesign(designHistory.redo(structuredClone(documentConfig)))
  const clearCanvasSelection = () => {
    setAnnotationTool(null); setPickingDecorationAnchor(null); setInsetMode(null)
    setSelectedElement(null); setSelectedSeries(null); setSelectedAnnotation(null); setSelectedDecoration(null); setSelectedSettingsSection(null)
  }
  useEffect(() => {
    if (selectedAnnotation && !config.annotations.some((item) => item.id === selectedAnnotation)) setSelectedAnnotation(null)
    if (selectedDecoration && !config.decorations?.some((item) => item.id === selectedDecoration)) setSelectedDecoration(null)
    if (selectedSeries && !chartSeries.some((item) => item.name === selectedSeries.name) && !referenceRows.some((item) => item.name === selectedSeries.name)) setSelectedSeries(null)
  }, [config.annotations, config.decorations, chartSeries, referenceRows, selectedAnnotation, selectedDecoration, selectedSeries])

  const [projectError, setProjectError] = useState('')
  const [projectName, setProjectName] = useState('')
  const navigate = useNavigate()
  const [projectRevision, setProjectRevision] = useState(0)
  const scaleReadoutScope = JSON.stringify([projectRevision, multiplesMode ? activePanel?.id : 'single'])
  const [scaleReadout, setScaleReadout] = useState<{ scope: string; value?: AxisScaleReadout } | null>(null)
  const reportAxisScales = useCallback((value?: AxisScaleReadout) => {
    setScaleReadout((current) => current?.scope === scaleReadoutScope && JSON.stringify(current.value) === JSON.stringify(value)
      ? current
      : { scope: scaleReadoutScope, value })
  }, [scaleReadoutScope])

  const project = useMemo<EditorProject | null>(() => hasData ? {
    format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), name: projectName || sourceTable.name.slice(0, 120), table: sourceTable, dataSelection, types,
    config: documentConfig, step: projectStep, multiplesMode: wantsMultiples && !!documentConfig.multiples,
  } : null, [hasData, sourceTable, dataSelection, types, documentConfig, projectStep, wantsMultiples, projectName])
  const restoreProject = (saved: EditorProject) => {
    setProjectRevision((current) => current + 1); setCanvasZoom(1)
    ++importSequence.current
    processingController.current?.abort(); processingController.current = null
    clearCanvasSelection(); dataHistory.clear(); designHistory.clear()
    skipDesignHistory.current = true; lastDesignCommit.current = 0; lastDesignChange.current = ''
    lastSelectedPanel.current = null
    setSelectedPanel(null); setMultiplesMode(saved.multiplesMode)
    setProjectName(saved.name ?? saved.table.name.slice(0, 120))
    setTable(saved.table); setDataSelection(saved.dataSelection); setTypes(saved.types); setDocumentConfigState(saved.config)
    setHasData(true); setVisibleStep(saved.step); setProjectStep(saved.step === 'source' ? 'data' : saved.step); setSettingsCategory('chart')
    setExcelWorkbook(null); setActiveSheet(null); setLoading(false); setError(''); setProjectError(''); setPastedTable('')
  }
  const resetProject = () => {
    setProjectRevision((current) => current + 1); setCanvasZoom(1)
    ++importSequence.current; processingController.current?.abort()
    clearCanvasSelection(); dataHistory.clear(); designHistory.clear()
    skipDesignHistory.current = true; lastDesignCommit.current = 0; lastDesignChange.current = ''
    lastSelectedPanel.current = null; setSelectedPanel(null); setMultiplesMode(false)
    setHasData(false); setProjectName(''); setTable({ name: 'Новый проект', columns: [], rows: [] }); setDataSelection(undefined); setTypes({})
    setDocumentConfig(createInitialChartConfig()); setStep('source'); setSettingsCategory('chart')
    setExcelWorkbook(null); setActiveSheet(null); setLoading(false); setError(''); setProjectError(''); setPastedTable('')
  }
  const captureProjectThumbnail = async () => {
    const handle = multiplesMode ? multiplesRef.current : chartRef.current
    if (!handle || (step !== 'chart' && step !== 'design')) return undefined
    const { createChartThumbnail } = await import('./features/chart-export/chartExport')
    const customFonts = [...(documentConfig.customFonts ?? []), ...(documentConfig.multiples?.panels.flatMap((panel) => panel?.config.customFonts ?? []) ?? [])]
    for (let frame = 0; frame < 60 && document.querySelector('.canvas-paper .chart-canvas-shell:not([data-render-status="settled"])'); frame++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    }
    return createChartThumbnail(await handle.getSvg(), { ...documentConfig, customFonts })
  }
  const autosave = useProjectAutosave(project, restoreProject, resetProject, captureProjectThumbnail)
  const newProject = async () => {
    try { await autosave.createNew() }
    catch { setProjectError('Не удалось сохранить текущий проект. Скачайте его перед созданием нового.') }
  }
  const saveProjectFile = () => {
    if (!project) return
    try {
      const url = URL.createObjectURL(new Blob([serializeProject(project)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url; link.download = `${(project.name ?? table.name).replace(/[\\/:*?"<>|]/g, '-').slice(0, 100)}.viiiz`
      link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setProjectError('')
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : 'Не удалось сохранить файл проекта') }
  }
  const openProjectFile = async (file: File) => {
    const sequence = ++importSequence.current
    processingController.current?.abort()
    setLoading(true); setProjectError(''); setProcessingProgress(0)
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('Файл проекта больше 64 МБ')
      const saved = parseProject(await file.text())
      if (sequence === importSequence.current) await autosave.openProject(saved)
    } catch (cause) { if (sequence === importSequence.current) setProjectError(cause instanceof Error ? cause.message : 'Не удалось открыть проект') }
    finally { if (sequence === importSequence.current) setLoading(false) }
  }
  const selectPanel = (index: number | null) => {
    setSpacingFocus(null)
    clearCanvasSelection()
    setSettingsCategory((current) => {
      if (index === null && ['chart', 'axes', 'annotations'].includes(current)) return 'layout'
      if (index !== null && (current === 'layout' || current === 'shared')) return 'chart'
      return current
    })
    setSelectedPanel(index)
  }
  const selectLastPanel = () => {
    const panels = documentConfig.multiples?.panels ?? []
    const previous = panels.findIndex((panel) => panel?.id === lastSelectedPanel.current)
    const index = previous >= 0 ? previous : panels.findIndex(Boolean)
    selectPanel(index >= 0 ? index : null)
  }
  const updateMultiples: Dispatch<SetStateAction<Multiples>> = (action) => setDocumentConfig((current) => {
    const multiples = typeof action === 'function' ? action(current.multiples!) : action
    return multiples === current.multiples ? current : { ...current, multiples }
  })
  const addSources = (items: Array<{ table: DataTable; types: Record<string, ColumnType> }>) => {
    if ((sourceTable.sources?.length ?? 0) + items.length > 64) throw new Error('В проекте может быть не больше 64 дополнительных источников')
    let next = sourceTable
    const added = items.map((item) => {
      const source = createDataSource(item.table, item.types, next)
      next = { ...next, sources: [...(next.sources ?? []), source] }
      return source
    })
    const nextTypes = sourceTypes(next, types)
    if (project) serializeProject({ ...project, table: next, types: nextTypes })
    dataHistory.push(dataSnapshot('Добавлены источники данных'))
    setTable(next); setTypes(nextTypes); setShowAddSources(false)
    if (step === 'data' && added[0]) setReviewSourceId(added[0].id)
  }
  const addPanel = (index: number) => {
    const grid = documentConfig.multiples!
    const panels = [...grid.panels]
    const base = { ...documentConfig, multiples: undefined }
    const mapping = !table.columns.includes(base.xField) || !base.yFields.some((field) => table.columns.includes(field))
      ? chartModule?.getChartPlugin(base.kind).inferMapping(table)
      : undefined
    panels[index] = { id: crypto.randomUUID(), config: inheritPanelSeriesColors(table, grid, createPanelConfig(sourceGroups(table).length > 1 ? selectPanelSources(table, { ...base, ...mapping }, []) : { ...base, ...mapping }, `График ${index + 1}`)) }
    updateMultiples(resizeMultiples({ ...grid, panels }, grid.columns, grid.rows)); selectPanel(index)
  }
  const changeCompositionMode = (enabled: boolean) => {
    clearCanvasSelection(); setSelectedPanel(null); setMultiplesMode(enabled)
    if (!enabled) setSettingsCategory((current) => current === 'layout' || current === 'shared' ? 'chart' : current)
    if (enabled && !documentConfig.multiples) setDocumentConfig((current) => ({ ...current, multiples: { ...DEFAULT_MULTIPLES_SETTINGS, columns: 2, rows: 2, gap: 24, panels: [null, null, null, null] } }))
  }
  const generateGrid = (request: GridRequest, plan: GridPlan) => {
    const next = createGridFromData(table, documentConfig, request, plan, chartModeDefaults(request.kind))
    setDocumentConfig(next)
    setMultiplesMode(true)
    selectPanel(null)
    lastSelectedPanel.current = null
    setSettingsCategory('layout')
    setShowGridBuilder(false)
  }
  const modeControls = <div className="chart-mode-actions"><div className="composition-mode" role="group" aria-label="Композиция"><button aria-pressed={!multiplesMode} onClick={() => changeCompositionMode(false)}>Один график</button><button aria-pressed={multiplesMode} onClick={() => changeCompositionMode(true)}>Сетка графиков</button></div>{multiplesMode && <button type="button" className="button multiples-create-action" onClick={() => setShowGridBuilder(true)}><Grid2x2Plus size={15} aria-hidden="true"/>Создать сетку из данных</button>}</div>
  const designScopeControls = multiplesMode && <div className="design-scope-switch"><div className="composition-mode" role="group" aria-label="Область настройки"><button aria-pressed={!!activePanel} disabled={!documentConfig.multiples?.panels.some(Boolean)} onClick={selectLastPanel}>Выбранный график</button><button aria-pressed={!activePanel} onClick={() => selectPanel(null)}>Вся композиция</button></div></div>
  const compositionCategory = ['layout', 'shared', 'text', 'canvas'].includes(settingsCategory) ? settingsCategory : 'layout'
  const graphControls = multiplesMode && documentConfig.multiples ? <MultiplesControls config={documentConfig} table={table} selected={activePanel ? selectedPanel : null} scope={step === 'design' ? 'graphs' : 'setup'} onChange={updateMultiples} onSelect={selectPanel} onAdd={addPanel}/> : null
  const compositionControls = (category: SettingsCategory) => multiplesMode && documentConfig.multiples ? <MultiplesControls config={documentConfig} table={table} selected={activePanel ? selectedPanel : null} scope={category === 'layout' ? 'layout' : 'shared'} onChange={updateMultiples} onLegendTextChange={(legendText) => setDocumentConfig((current) => ({ ...current, legendText }))} onSelect={selectPanel} onAdd={addPanel}/> : null
  const changeCanvasZoom = (next: number) => setCanvasZoom(Math.min(5, Math.max(.1, Number(next.toFixed(2)))))

  useEffect(() => {
    if (step !== 'chart' && step !== 'design') return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const editing = target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')
      if (event.defaultPrevented || target?.closest('dialog[open],[role="dialog"],[role="menu"],[role="listbox"]')) return
      if (event.key === 'Escape' && (!editing || target?.closest('.canvas-rich-text-content'))) { clearCanvasSelection(); return }
      if (editing) return
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
      event.preventDefault()
      if (event.shiftKey) redoDesign(); else undoDesign()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const focusSettings = (section: ChartSettingsSection) => {
    if (!chartPlugin) return
    const usesColorScale = isMapChart(config.kind) || config.kind === 'heatmap' || config.kind === 'calendar-heatmap'
    setSelectedAnnotation(null); setSelectedDecoration(null)
    if (section !== 'series' && section !== 'element') { setSelectedElement(null); setSelectedSeries(null) }
    const sectionCapability: Partial<Record<ChartSettingsSection, ChartPlugin['settings']['sections'][number]>> = {
      title: 'headings', subtitle: 'headings', 'x-axis-title': 'axes', 'y-axis-title': 'axes', 'x-axis-labels': 'axes', 'y-axis-labels': 'axes', 'right-y-axis-title': 'axes', 'right-y-axis-labels': 'axes', grid: 'grid', legend: 'legend-values', values: 'legend-values', note: 'credits', source: 'credits', series: 'series', element: 'series',
    }
    const capability = sectionCapability[section]
    if (capability && !chartPlugin.settings.sections.includes(capability)) return
    setSettingsCategory(section === 'title' || section === 'subtitle' || section === 'note' || section === 'source' ? 'text'
      : section === 'x-axis-title' || section === 'y-axis-title' || section === 'x-axis-labels' || section === 'y-axis-labels' || section === 'right-y-axis-title' || section === 'right-y-axis-labels' || section === 'grid' ? 'axes'
      : 'chart')
    if (config.kind === 'dual-axis') {
      if (section === 'grid') setDualAxisTarget('common')
      else if (section.startsWith('right-y-axis')) setDualAxisTarget('right')
      else if (section.startsWith('y-axis')) setDualAxisTarget('left')
      else if (section.startsWith('x-axis')) setDualAxisTarget('x')
    }
    setSelectedSettingsSection(section)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (isCanvasTextSection(section) && (section !== 'legend' || !usesColorScale)) return
      if (section === 'series' || section === 'element') {
        if (section === 'element' && config.kind === 'sankey' && document.querySelector('.settings-panel [data-sankey-color-selected]')) return
        const editor = document.querySelector(`.settings-panel .${section === 'series' ? 'series-editor, .settings-panel .interval-layout-settings .series-row-details:not([inert]) .inline-series-editor' : 'element-editor'}`)
        const rows = editor?.closest<HTMLDetailsElement>('.series-settings, .repeated-series-settings, .heatmap-rows-settings, .stream-layout-settings')
        if (rows) rows.open = true
        editor?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        return
      }
      const targets: Record<Exclude<ChartSettingsSection, 'series' | 'element'>, { group: string; field?: string }> = {
        title: { group: 'Заголовок и подзаголовок', field: 'Заголовок' }, subtitle: { group: 'Заголовок и подзаголовок', field: 'Подзаголовок' },
        'x-axis-title': { group: 'Положение и подписи', field: 'Текст оси X' }, 'y-axis-title': { group: 'Положение и подписи', field: 'Текст оси Y' },
        'x-axis-labels': { group: 'Стиль текста осей', field: 'Подписи шкалы X' }, 'y-axis-labels': { group: 'Стиль текста осей', field: 'Подписи шкалы Y' },
        'right-y-axis-title': { group: 'Правая шкала', field: 'Текст заголовка' }, 'right-y-axis-labels': { group: 'Правая шкала', field: 'Подписи шкалы' },
        grid: { group: 'Сетка' }, legend: { group: usesColorScale ? 'Цветовая шкала' : config.kind === 'bump' ? 'Участники' : 'Легенда' }, values: { group: config.kind === 'donut' || config.kind === 'pie' ? 'Подписи секторов' : config.kind === 'bump' ? 'Подписи мест' : config.kind === 'treemap' || config.kind === 'waffle' || config.kind === 'slope' || interval || usesDistributionSettingsGroups(config.kind) || config.kind === 'dot-plot' || isLollipopChart(config.kind) || isPairedComparisonChart(config.kind) || usesColorScale ? 'Подписи' : 'Подписи значений' },
        note: { group: 'Комментарий и источник', field: 'Комментарий' }, source: { group: 'Комментарий и источник', field: 'Источник' },
      }
      const target = targets[section]
      const details = [...document.querySelectorAll<HTMLDetailsElement>('.settings-panel details')]
        .find((item) => item.querySelector(':scope > summary')?.textContent?.trim() === target.group)
      if (!details) return
      details.open = true
      const field = target.field ? [...details.querySelectorAll<HTMLElement>('label, .text-style-editor > summary')].find((item) => item.textContent?.trim().startsWith(target.field!)) : null
      ;(field ?? details).scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }))
  }

  const dataSnapshot = (label: string): HistorySnapshot => ({ table: sourceTable, dataSelection, types, config: documentConfig, label, time: Date.now() })
  const commitTable = (nextTable: DataTable, nextTypes: Record<string, ColumnType>, label: string, nextConfig = documentConfig, resetSelection = false, renamedFields?: Record<string, string>) => {
    if (!reviewSource && sourceTable.sources?.some((source) => Object.values(source.fields).some((field) => nextTable.columns.includes(field)))) { setError('Название столбца занято полем другого источника. Выберите другое название.'); return }
    setError('')
    dataHistory.push(dataSnapshot(label))
    if (reviewSource) {
      const used = new Set(sourceCatalog(sourceTable).columns)
      const fields = Object.fromEntries(nextTable.columns.map((field) => {
        if (renamedFields?.[field]) return [field, renamedFields[field]]
        if (reviewSource.fields[field]) return [field, reviewSource.fields[field]]
        const base = `${field} · ${reviewSource.name}`
        let alias = base, suffix = 2
        while (used.has(alias)) alias = `${base} (${suffix++})`
        used.add(alias); return [field, alias]
      }))
      const changedShape = nextTable.rows.length !== reviewTable.rows.length || nextTable.columns.length !== reviewTable.columns.length
      const next = { ...sourceTable, sources: sourceTable.sources!.map((source) => source.id === reviewSource.id ? { ...source, table: nextTable, types: nextTypes, fields, selection: resetSelection || changedShape ? undefined : source.selection } : source) }
      const allTypes = sourceTypes(next, types)
      setTable(next); setTypes(allTypes)
      const reconciled = reconcileChartConfig(sourceCatalog(next), allTypes, nextConfig)
      setDocumentConfigState((current) => reflowCanvasObjects(sourceCatalog(next), current, reconciled, table))
      return
    }
    if (sourceTable.sources?.length && !nextTable.sources) nextTable = { ...nextTable, sources: sourceTable.sources }
    const selection = resetSelection || nextTable.rows.length !== sourceTable.rows.length || nextTable.columns.length !== sourceTable.columns.length ? undefined : dataSelection
    setTable(nextTable); setDataSelection(selection); setTypes(sourceTypes(nextTable, nextTypes)); setDocumentConfigState((current) => reflowCanvasObjects(sourceCatalog(nextTable), current, nextConfig, table))
  }
  const undo = () => {
    const target = past.at(-1); if (!target) return
    const snapshot = dataHistory.undo(dataSnapshot(target.label)); if (!snapshot) return
    setTable(snapshot.table); setDataSelection(snapshot.dataSelection); setTypes(snapshot.types); setDocumentConfigState(snapshot.config)
  }
  const redo = () => {
    const target = future.at(-1); if (!target) return
    const snapshot = dataHistory.redo(dataSnapshot(target.label)); if (!snapshot) return
    setTable(snapshot.table); setDataSelection(snapshot.dataSelection); setTypes(snapshot.types); setDocumentConfigState(snapshot.config)
  }
  const reconcileChartConfig = (nextTable: DataTable, nextTypes: Record<string, ColumnType>, config: ChartConfig = documentConfig): ChartConfig => {
    nextTypes = sourceTypes(nextTable, nextTypes)
    nextTable = sourceCatalog(nextTable)
    const allowed = config.dataSourceIds ? new Set(panelSourceColumns(nextTable, config)) : null
    const numeric = nextTable.columns.filter((column) => nextTypes[column] === 'number' && (!allowed || allowed.has(column)))
    const yFields = config.yFields.filter((column) => numeric.includes(column))
    const selected = yFields.length ? yFields : config.dataSourceIds ? [] : numeric.slice(0, 1)
    const butterflyLeft = (config.butterflyLeftFields ?? config.yFields.slice(0, 1)).filter((field) => numeric.includes(field))
    const butterflyRight = (config.butterflyRightFields ?? config.yFields.slice(1, 2)).filter((field) => numeric.includes(field) && !butterflyLeft.includes(field))
    if (config.kind === 'butterfly' && !butterflyLeft.length) {
      const replacement = numeric.find((field) => !butterflyRight.includes(field))
      if (replacement) butterflyLeft.push(replacement)
    }
    if (config.kind === 'butterfly' && !butterflyRight.length) {
      const replacement = numeric.find((field) => !butterflyLeft.includes(field))
      if (replacement) butterflyRight.push(replacement)
    }
    const reconciledFields = config.kind === 'butterfly' ? [...butterflyLeft, ...butterflyRight] : selected
    const xField = nextTable.columns.includes(config.xField) ? config.xField : nextTable.columns[0]
    const preferred = preferredChartMapping(config)
    const reconciled: ChartConfig = {
      ...config,
      multiples: config.multiples ? { ...config.multiples, panels: config.multiples.panels.map((panel) => panel ? { ...panel, config: reconcileChartConfig(nextTable, nextTypes, panel.config) } : null) } : undefined,
      preferredDataSelection: {
        ...preferred,
        xField: nextTable.columns.includes(preferred.xField) ? preferred.xField : xField,
        yFields: compatibleMeasureSelection(preferred.yFields, numeric, reconciledFields[0] ?? nextTable.columns[0]),
        seriesField: nextTable.columns.includes(preferred.seriesField) ? preferred.seriesField : '',
      },
      xField,
      yField: reconciledFields[0] ?? (config.dataSourceIds ? '' : nextTable.columns[0]),
      yFields: reconciledFields.length ? reconciledFields : config.dataSourceIds ? [] : [nextTable.columns[0]],
      seriesField: nextTable.columns.includes(config.seriesField) ? config.seriesField : '',
      scatterSizeField: numeric.includes(config.scatterSizeField ?? '') ? config.scatterSizeField : undefined,
      scatterOrderField: nextTable.columns.includes(config.scatterOrderField ?? '') ? config.scatterOrderField : undefined,
      scatterColorField: nextTable.columns.includes(config.scatterColorField ?? '') ? config.scatterColorField : undefined,
      rangeLowerField: numeric.includes(config.rangeLowerField ?? '') ? config.rangeLowerField : undefined,
      rangeUpperField: numeric.includes(config.rangeUpperField ?? '') ? config.rangeUpperField : undefined,
      dumbbellStartField: numeric.includes(config.dumbbellStartField ?? '') ? config.dumbbellStartField : undefined,
      dumbbellEndField: numeric.includes(config.dumbbellEndField ?? '') ? config.dumbbellEndField : undefined,
      butterflyLeftFields: config.kind === 'butterfly' ? butterflyLeft : config.butterflyLeftFields?.filter((field) => numeric.includes(field)),
      butterflyRightFields: config.kind === 'butterfly' ? butterflyRight : config.butterflyRightFields?.filter((field) => numeric.includes(field)),
      scatterLabelField: nextTable.columns.includes(config.scatterLabelField ?? '') ? config.scatterLabelField : undefined,
      distributionLabelField: nextTable.columns.includes(config.distributionLabelField ?? '') ? config.distributionLabelField : undefined,
      distributionGroupField: nextTable.columns.includes(config.distributionGroupField ?? '') ? config.distributionGroupField : undefined,
      sankeyTargetField: nextTable.columns.includes(config.sankeyTargetField ?? '') ? config.sankeyTargetField : undefined,
      heatmapYField: nextTable.columns.includes(config.heatmapYField ?? '') ? config.heatmapYField : undefined,
      treemapSubcategoryField: nextTable.columns.includes(config.treemapSubcategoryField ?? '') ? config.treemapSubcategoryField : undefined,
      intervalGroups: config.intervalGroups?.filter((group) => numeric.includes(group.main) && numeric.includes(group.lower) && numeric.includes(group.upper)),
      xAxisTitle: nextTable.columns.includes(config.xField) ? config.xAxisTitle : xField,
      yAxisTitle: reconciledFields.includes(config.yField) ? config.yAxisTitle : reconciledFields[0] ?? nextTable.columns[0],
    }
    return config.dataSourceIds ? selectPanelSources(nextTable, reconciled, config.dataSourceIds) : reconciled
  }

  const visitStep = (next: EditorStep) => {
    if (!chartStep && (next === 'chart' || next === 'design') && (dataSelection?.columns.length || sourceTable.sources?.some((source) => source.selection?.columns.length))) {
      setDocumentConfigState(reconcileChartConfig(sourceCatalog(tableForSelection(sourceTable, dataSelection)), types))
    }
    clearCanvasSelection()
    setStep(next)
  }

  const applyTable = async (next: DataTable, initialKind?: ChartKind, initialConfig?: ChartConfig, sheet?: WorkbookSelection) => {
    if (!next.columns.length || !next.rows.length) throw new Error('В таблице нет данных')
    processingController.current?.abort()
    const controller = new AbortController()
    processingController.current = controller
    setProcessingProgress(1)
    const normalized = await normalizeInWorker(next, navigator.language || 'ru-RU', (value) => setProcessingProgress(Math.min(value, 99)), controller.signal)
    controller.signal.throwIfAborted()
    const nextTypes = inferTypes(normalized)
    const xField = normalized.columns[0]
    const numericColumns = normalized.columns.filter((column) => nextTypes[column] === 'number')
    const numeric = numericColumns.find((column) => column !== xField) ?? normalized.columns[1] ?? xField
    const yFields = initialKind === 'bump' || initialKind && isMarimekkoChart(initialKind)
      ? numericColumns.filter((column) => column !== xField)
      : initialKind && isDistributionKind(initialKind) ? numericColumns : [numeric]
    const config = initialConfig ?? {
      ...createInitialChartConfig(),
      ...(initialKind ? {
        kind: initialKind, ...chartModeDefaults(initialKind), ...(isDistributionKind(initialKind) ? distributionVisualDefaults(initialKind) : {}),
        ...(initialKind && isMapChart(initialKind) ? { heatmapScaleMode: 'sequential' as const, heatmapLowColor: '#edf2f7', heatmapHighColor: '#1923e3', aggregation: 'sum' as const, mapShowNames: isTileMapChart(initialKind), title: mapChartPresets.find((preset) => preset.kind === initialKind)?.label ?? 'Карта', subtitle: 'Сравнение территорий · условные данные', note: '', source: initialKind === 'tilemap-world' ? 'Раскладка: Jon Schwabish / Mustafa Saifee · CC BY-SA 4.0' : initialKind.startsWith('tilemap-') ? '' : 'Геометрия: Natural Earth' } : {}),
        ...(initialKind === 'marimekko' ? { aggregation: 'sum' as const, yAxisScaleType: 'linear' as const, xAxisLabelRotate: 0 as const, xAxisLabelOverflow: 'wrap' as const, title: 'Размер рынков и доли брендов', subtitle: 'Ширина — объём рынка · высота — доля бренда', note: '', source: 'Условные данные' } : {}),
        ...(initialKind === 'bump' ? { bumpMode: 'value' as const, title: 'Как менялись позиции брендов', subtitle: 'Рейтинг по продажам · условные данные', note: '', source: '' } : {}),
        ...(initialKind === 'sankey' ? { sankeyTargetField: normalized.columns[1], aggregation: 'sum' as const, title: 'Как распределяется поток', subtitle: '', note: '', source: '' } : {}),
        ...(initialKind === 'treemap' ? { treemapSubcategoryField: normalized.columns[1], aggregation: 'sum' as const, title: 'Трудности бизнеса', subtitle: 'Открытый вопрос, до 5 ответов, % от всех опрошенных', note: 'Молодые предприниматели 18–35 лет, 30 апреля — 9 мая 2025 года, n = 923', source: 'Источник: ВЦИОМ, 2025' } : {}),
      } : {}),
      preferredDataSelection: { xField, yFields, seriesField: '' },
      xField, yField: numeric, yFields, seriesField: '', xAxisTitle: xField, yAxisTitle: numeric,
      ...(shouldHideXAxisTitle(initialKind ?? 'line', nextTypes[xField]) ? { showXAxisTitle: false } : {}),
    }
    setProcessingProgress(100)
    if (sheet && activeSheet?.workbook === sheet.workbook) {
      clearCanvasSelection(); dataHistory.clear(); designHistory.clear()
      skipDesignHistory.current = true; lastDesignCommit.current = 0; lastDesignChange.current = ''
      lastSelectedPanel.current = null; setSelectedPanel(null); setMultiplesMode(false)
      setTable(normalized); setTypes(nextTypes); setDataSelection(undefined); setDocumentConfigState(config)
      setProjectName((name) => name === sourceTable.name.slice(0, 120) ? normalized.name.slice(0, 120) : name)
    } else await autosave.openProject({
      format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(),
      table: normalized, types: nextTypes, config, step: config.multiples ? 'design' : 'data', multiplesMode: !!config.multiples,
    })
    if (sheet) setActiveSheet({ ...sheet, originalTable: normalized, originalConfig: config })
  }

  const run = async (task: () => Promise<DataTable | { table: DataTable; config: ChartConfig }>, initialKind?: ChartKind, initialConfig?: ChartConfig, sheet?: WorkbookSelection) => {
    const sequence = ++importSequence.current
    processingController.current?.abort()
    setLoading(true); setError(''); setProcessingProgress(0)
    try {
      const result = await task()
      const next = 'table' in result ? result.table : result
      const config = 'table' in result ? result.config : initialConfig
      if (config) await preloadChartEditor()
      if (sequence !== importSequence.current) return
      await applyTable(next, initialKind, config, sheet)
    } catch (cause) {
      if (sequence === importSequence.current && !(cause instanceof DOMException && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Ошибка импорта')
    } finally {
      if (sequence === importSequence.current) { setLoading(false); processingController.current = null }
    }
  }

  const openFile = async (file: File) => {
    if (file.name.toLowerCase().endsWith('.viiiz')) { await openProjectFile(file); return }
    setExcelWorkbook(null)
    if (file.name.toLowerCase().endsWith('.xlsx')) {
      const sequence = ++importSequence.current
      processingController.current?.abort()
      setLoading(true); setError(''); setProcessingProgress(0)
      try {
        const { importExcelSheets } = await import('./core/importers')
        const sheets = await importExcelSheets(file)
        if (sequence !== importSequence.current) return
        const available = sheets.filter(({ table: item }) => item.columns.length && item.rows.length)
        if (!available.length) throw new Error('В книге Excel нет непустых листов')
        if (available.length === 1) await applyTable(available[0].table)
        else setExcelWorkbook({ fileName: file.name, sheets: available })
      } catch (cause) { if (sequence === importSequence.current && !(cause instanceof DOMException && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Ошибка чтения Excel') }
      finally { if (sequence === importSequence.current) { setLoading(false); processingController.current = null } }
      return
    }
    run(async () => {
      const { importFile } = await import('./core/importers')
      return importFile(file)
    })
  }

  const openGoogleSheet = async () => {
    const sequence = ++importSequence.current
    processingController.current?.abort()
    setLoading(true); setError(''); setProcessingProgress(0)
    try {
      const { importGoogleSheets } = await import('./core/importers')
      const sheets = await importGoogleSheets(sheetUrl)
      if (sequence !== importSequence.current) return
      const available = sheets.filter(({ table: item }) => item.columns.length && item.rows.length)
      if (!available.length) throw new Error('В Google Sheets нет непустых листов')
      if (available.length === 1) await applyTable(available[0].table)
      else setExcelWorkbook({ fileName: 'Google Sheets', sheets: available, source: 'Google Sheets' })
    } catch (cause) { if (sequence === importSequence.current && !(cause instanceof DOMException && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Ошибка импорта Google Sheets') }
    finally { if (sequence === importSequence.current) { setLoading(false); processingController.current = null } }
  }

  const fileDropHandler = useRef(openFile)
  fileDropHandler.current = openFile
  useEffect(() => {
    if (step !== 'source') { fileDragDepth.current = 0; setFileDragging(false); return }
    const isFile = (event: DragEvent) => event.dataTransfer?.types.includes('Files')
    const enter = (event: DragEvent) => {
      if (!isFile(event)) return
      event.preventDefault(); fileDragDepth.current += 1
      if (fileDragDepth.current === 1) fileDragOrigin.current = { x: event.clientX, y: event.clientY }
      if (!loading) setFileDragging(true)
    }
    const over = (event: DragEvent) => {
      if (!isFile(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = loading ? 'none' : 'copy'
    }
    const leave = () => {
      fileDragDepth.current = Math.max(0, fileDragDepth.current - 1)
      if (!fileDragDepth.current) setFileDragging(false)
    }
    const drop = (event: DragEvent) => {
      if (!isFile(event)) return
      const wasDragging = fileDragDepth.current > 0
      event.preventDefault(); fileDragDepth.current = 0; setFileDragging(false)
      if (loading) return
      const files = event.dataTransfer?.files
      if (!files?.length) return
      if (files.length > 1) { setError('Перетащите один файл за раз.'); return }
      if (!wasDragging) fileDragOrigin.current = { x: event.clientX || window.innerWidth / 2, y: event.clientY || window.innerHeight / 2 }
      if (fileDropBurstTimer.current) clearTimeout(fileDropBurstTimer.current)
      setFileDropBurst(true)
      fileDropBurstTimer.current = setTimeout(() => setFileDropBurst(false), 850)
      void fileDropHandler.current(files[0])
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [step, loading])

  const changeType = (column: string, type: ColumnType) => {
    commitTable(convertColumn(reviewTable, column, type), { ...reviewTypes, [column]: type }, `Тип «${column}» → ${type}`)
  }

  const changeName = (oldName: string, newName: string, headerValue?: string) => {
    if (!reviewSource && oldName !== newName.trim()) {
      const requested = newName.trim(), used = new Set(sourceTable.sources?.flatMap((source) => Object.values(source.fields)))
      let suffix = 2
      while (used.has(newName.trim())) newName = `${requested}_${suffix++}`
    }
    const currentHeader = reviewTable.headerRow && Object.hasOwn(reviewTable.headerRow, oldName) ? reviewTable.headerRow[oldName] : oldName
    if (headerValue !== undefined && newName === oldName && currentHeader === (headerValue.trim() || null)) return
    const base = renameColumn(reviewTable, oldName, newName)
    const renamed = headerValue === undefined ? base : { ...base, headerEdits: { ...base.headerEdits, [newName.trim()]: base.headerEdits && Object.hasOwn(base.headerEdits, newName.trim()) ? base.headerEdits[newName.trim()] : currentHeader }, headerRow: { ...(base.headerRow ?? Object.fromEntries(base.columns.map((column) => [column, column]))), [newName.trim()]: headerValue.trim() || null } }
    if (renamed === reviewTable) return
    const clean = newName.trim()
    const nextTypes = { ...reviewTypes, [clean]: reviewTypes[oldName] }; if (clean !== oldName) delete nextTypes[oldName]
    const oldField = reviewSource?.fields[oldName] ?? oldName
    let newField = clean
    if (reviewSource) {
      const base = `${clean} · ${reviewSource.name}`
      newField = clean === oldName ? oldField : base
      let suffix = 2
      const used = new Set(sourceCatalog(sourceTable).columns.filter((field) => field !== oldField))
      while (used.has(newField)) newField = `${base} (${suffix++})`
    }
    const renameConfigFields = (config: ChartConfig): ChartConfig => {
      const renamesSeries = !config.seriesField && config.yFields.includes(oldField)
      const seriesStyles = renamesSeries && config.seriesStyles[oldField]
        ? Object.fromEntries(Object.entries(config.seriesStyles).map(([name, style]) => [name === oldField ? newField : name, style]))
        : config.seriesStyles
      const elementStyles = renamesSeries
        ? Object.fromEntries(Object.entries(config.elementStyles).map(([key, style]) => [key.startsWith(`${oldField}\u001f`) ? `${newField}${key.slice(oldField.length)}` : key, style]))
        : config.elementStyles
      const seriesOrder = renamesSeries ? config.seriesOrder?.map((name) => name === oldField ? newField : name) : config.seriesOrder
      const intervalGroups = config.intervalGroups?.map((group) => ({ ...group, main: group.main === oldField ? newField : group.main, lower: group.lower === oldField ? newField : group.lower, upper: group.upper === oldField ? newField : group.upper }))
      const preferredDataSelection = config.preferredDataSelection ? { ...config.preferredDataSelection, xField: config.preferredDataSelection.xField === oldField ? newField : config.preferredDataSelection.xField, yFields: config.preferredDataSelection.yFields.map((field) => field === oldField ? newField : field), seriesField: config.preferredDataSelection.seriesField === oldField ? newField : config.preferredDataSelection.seriesField } : undefined
      const nextConfig = { ...config, marimekkoWidthField: config.marimekkoWidthField === oldField ? newField : config.marimekkoWidthField, waterfallGroupField: config.waterfallGroupField === oldField ? newField : config.waterfallGroupField, colorEncoding: config.colorEncoding?.field === oldField ? { ...config.colorEncoding, field: newField } : config.colorEncoding, xField: config.xField === oldField ? newField : config.xField, yField: config.yField === oldField ? newField : config.yField, yFields: config.yFields.map((field) => field === oldField ? newField : field), seriesField: config.seriesField === oldField ? newField : config.seriesField, preferredDataSelection, butterflyLeftFields: config.butterflyLeftFields?.map((field) => field === oldField ? newField : field), butterflyRightFields: config.butterflyRightFields?.map((field) => field === oldField ? newField : field), sankeyTargetField: config.sankeyTargetField === oldField ? newField : config.sankeyTargetField, heatmapYField: config.heatmapYField === oldField ? newField : config.heatmapYField, treemapSubcategoryField: config.treemapSubcategoryField === oldField ? newField : config.treemapSubcategoryField, rangeLowerField: config.rangeLowerField === oldField ? newField : config.rangeLowerField, rangeUpperField: config.rangeUpperField === oldField ? newField : config.rangeUpperField, dumbbellStartField: config.dumbbellStartField === oldField ? newField : config.dumbbellStartField, dumbbellEndField: config.dumbbellEndField === oldField ? newField : config.dumbbellEndField, scatterOrderField: config.scatterOrderField === oldField ? newField : config.scatterOrderField, scatterLabelField: config.scatterLabelField === oldField ? newField : config.scatterLabelField, distributionLabelField: config.distributionLabelField === oldField ? newField : config.distributionLabelField, xAxisTitle: config.xAxisTitle === oldField ? newField : config.xAxisTitle, yAxisTitle: config.yAxisTitle === oldField ? newField : config.yAxisTitle, seriesStyles, elementStyles, seriesOrder, intervalGroups }
      if (config.dualAxis) nextConfig.dualAxis = { ...config.dualAxis, ...Object.fromEntries((['left', 'right'] as const).map((side) => {
        const group = config.dualAxis![side]
        return [side, { ...group, ...(group.axis ? { axis: { ...group.axis, yAxisTitle: group.axis.yAxisTitle === oldField ? newField : group.axis.yAxisTitle } } : {}) }]
      })) }
      return { ...nextConfig, seriesMappings: config.seriesMappings && Object.fromEntries(Object.entries(config.seriesMappings).map(([field, mapping]) => [field === oldField ? newField : field, (reviewSource ? Object.values(reviewSource.fields).includes(field) : sourceTable.columns.includes(field)) && mapping.xField === oldName ? { ...mapping, xField: clean } : mapping])), sourceMappings: config.sourceMappings && Object.fromEntries(Object.entries(config.sourceMappings).map(([id, mapping]) => [id, id === (reviewSource?.id ?? PRIMARY_SOURCE) && mapping.xField === oldName ? { ...mapping, xField: clean } : mapping])), facetFilters: config.facetFilters?.map((filter) => filter.field === oldField ? { ...filter, field: newField } : filter), multiples: config.multiples ? { ...config.multiples, panels: config.multiples.panels.map((panel) => panel ? { ...panel, config: renameConfigFields(panel.config) } : null) } : undefined }
    }
    const nextConfig = renameConfigFields(documentConfig)
    commitTable(renamed, nextTypes, `Столбец «${oldName}» переименован`, nextConfig, false, reviewSource ? { [clean]: newField } : undefined)
    return clean
  }

  const chooseChart = (kind: ChartKind) => {
    const sourceIds = activePanel ? panelSourceIds(table, config) : config.dataSourceIds
    const available = sourceIds ? new Set(panelSourceColumns(table, config)) : null
    const mappingTable = { ...chartTable, columns: table.columns.filter((field) => !available || available.has(field)) }
    const numericColumns = mappingTable.columns.filter((field) => types[field] === 'number')
    const plugin = chartModule?.getChartPlugin(kind)
    if (!plugin) return
    if (activePanel && !mappingTable.columns.length) {
      setConfig((current) => ({ ...resetChartPresentation(current), ...plugin.defaultConfig, kind, xField: '', yField: '', yFields: [], seriesField: '' }))
      return
    }
    setConfig((previous) => {
      if (previous.kind === kind) return previous
      const value = { ...resetChartPresentation(previous), dataSourceIds: sourceIds }
      const preferred = preferredChartMapping(previous)
      const retainedXField = mappingTable.columns.includes(preferred.xField) ? preferred.xField : value.xField
      const validScatterX = types[retainedXField] === 'date' || numericColumns.includes(retainedXField)
      const scatterXField = validScatterX ? retainedXField : mappingTable.columns.find((field) => types[field] === 'date')
        ?? numericColumns.find((field) => !preferred.yFields.includes(field)) ?? numericColumns[0] ?? retainedXField
      const targetXField = isScatterChart(kind) ? scatterXField : isMapChart(kind) ? inferMapRegionField(mappingTable, mapPresetForKind(kind)) : (kind === 'seasonal-line' || kind === 'calendar-heatmap') && types[retainedXField] !== 'date' ? mappingTable.columns.find((column) => types[column] === 'date') ?? retainedXField : retainedXField
      const distributionKind = isDistributionKind(kind)
      const measures = distributionKind ? numericColumns : numericColumns.filter((column) => column !== targetXField)
      const requestedMeasures = preferred.yFields.some((field) => measures.includes(field)) || !value.yFields.length ? preferred.yFields : value.yFields
      const preservedMeasures = compatibleMeasureSelection(requestedMeasures, measures, value.yField)
      const pair = [...preservedMeasures, ...measures].filter((field, index, fields) => fields.indexOf(field) === index).slice(0, 2)
      const triple = [...preservedMeasures, ...measures].filter((field, index, fields) => fields.indexOf(field) === index).slice(0, 3)
      const bubbleSizeField = inferBubbleSizeField(mappingTable, targetXField, preservedMeasures, value.scatterSizeField)
      const roleDefaults = isMapChart(kind)
        ? { ...chartModeDefaults(kind), mapShowNames: isTileMapChart(kind), xField: targetXField, yFields: [preservedMeasures[0]], yField: preservedMeasures[0], seriesField: '', aggregation: 'sum' as const, heatmapScaleMode: isMapChart(value.kind) || value.kind === 'heatmap' ? value.heatmapScaleMode ?? 'sequential' as const : 'sequential' as const, heatmapLowColor: isMapChart(value.kind) || value.kind === 'heatmap' ? value.heatmapLowColor ?? '#edf2f7' : '#edf2f7', heatmapHighColor: isMapChart(value.kind) || value.kind === 'heatmap' ? value.heatmapHighColor ?? '#1923e3' : '#1923e3' }
        : isMarimekkoChart(kind)
        ? { ...chartModeDefaults(kind), marimekkoWidthField: previous.marimekkoWidthField && measures.includes(previous.marimekkoWidthField) ? previous.marimekkoWidthField : undefined, xField: targetXField, yFields: preferred.seriesField ? preservedMeasures.slice(0, 1) : preservedMeasures.length >= 2 ? preservedMeasures : pair, yField: preservedMeasures[0], seriesField: preferred.seriesField && mappingTable.columns.includes(preferred.seriesField) ? preferred.seriesField : '', aggregation: 'sum' as const, yAxisScaleType: 'linear' as const, xAxisLabelRotate: 0 as const, xAxisLabelOverflow: 'wrap' as const }
        : kind === 'bump'
        ? { ...chartModeDefaults(kind), yFields: preferred.seriesField ? preservedMeasures.slice(0, 1) : preservedMeasures.length >= 2 ? preservedMeasures : pair, yField: preservedMeasures[0], seriesField: preferred.seriesField && mappingTable.columns.includes(preferred.seriesField) ? preferred.seriesField : '' }
        : kind === 'calendar-heatmap'
        ? { xField: targetXField, yFields: preservedMeasures.slice(0, 1), yField: preservedMeasures[0], seriesField: '', showXAxisLabels: true, showYAxisLabels: true, calendarHeatmapLayout: resolveCalendarLayout(mappingTable, targetXField, preservedMeasures[0]) }
        : kind === 'seasonal-line'
        ? { xField: targetXField, yFields: [preservedMeasures[0]], yField: preservedMeasures[0] }
        : kind === 'connected-scatter'
        ? { xField: targetXField, yFields: preservedMeasures, yField: preservedMeasures[0], seriesField: '', aggregation: 'none' as const, scatterOrderField: value.scatterOrderField && mappingTable.columns.includes(value.scatterOrderField) ? value.scatterOrderField : inferScatterOrderField(mappingTable, targetXField, preservedMeasures) }
        : kind === 'bubble'
        ? { xField: targetXField, yFields: preservedMeasures, yField: preservedMeasures[0], scatterSizeField: bubbleSizeField }
        : kind === 'heatmap'
        ? { yFields: preservedMeasures, yField: preservedMeasures[0] }
        : kind === 'waterfall'
        ? { yFields: [preservedMeasures[0]], yField: preservedMeasures[0], seriesField: '', showLegend: false }
        : kind === 'dual-axis'
        ? { yFields: preservedMeasures.length >= 2 ? preservedMeasures : pair, yField: pair[0], seriesField: '', seriesStyles: { ...value.seriesStyles, ...Object.fromEntries((preservedMeasures.length >= 2 ? preservedMeasures : pair).map((name, index) => [name, { ...value.seriesStyles[name], dualAxisSide: index ? 'right' as const : 'left' as const }])) }, dualAxis: { ...dualAxisSettings(value), left: { ...dualAxisSettings(value).left, axis: { ...dualAxisSettings(value).left.axis, yAxisTitle: pair[0] ?? '' } }, right: { ...dualAxisSettings(value).right, axis: { ...dualAxisSettings(value).right.axis, yAxisTitle: pair[1] ?? '' } } }, showYAxisTitle: true }
        : kind === 'butterfly'
        ? { yFields: pair, yField: pair[0], butterflyLeftFields: pair.slice(0, 1), butterflyRightFields: pair.slice(1, 2), butterflyCategoryPosition: value.butterflyCategoryPosition ?? 'center' as const, seriesField: '', showLegend: true }
        : isCompositionChart(kind)
        ? { yFields: [preservedMeasures[0]], yField: preservedMeasures[0], seriesField: '', aggregation: 'sum' as const, showValues: true, showLegend: kind === 'waffle', showDirectLabels: false }
        : kind === 'sankey'
        ? { ...chartModeDefaults(kind), yFields: [preservedMeasures[0]], yField: preservedMeasures[0], seriesField: '', aggregation: 'sum' as const, sankeyTargetField: value.sankeyTargetField && mappingTable.columns.includes(value.sankeyTargetField) && value.sankeyTargetField !== targetXField && value.sankeyTargetField !== preservedMeasures[0] ? value.sankeyTargetField : mappingTable.columns.find((column) => column !== targetXField && column !== preservedMeasures[0]) }
        : kind === 'treemap'
        ? { yFields: [preservedMeasures[0]], yField: preservedMeasures[0], aggregation: 'sum' as const, showValues: true, showLegend: false, showDirectLabels: false, treemapSubcategoryField: value.treemapSubcategoryField && mappingTable.columns.includes(value.treemapSubcategoryField) && value.treemapSubcategoryField !== value.xField ? value.treemapSubcategoryField : undefined }
        : distributionKind
        ? { ...distributionVisualDefaults(kind), yFields: preservedMeasures, yField: preservedMeasures[0], distributionGroupField: value.distributionGroupField && mappingTable.columns.includes(value.distributionGroupField) ? value.distributionGroupField : undefined, distributionLayoutMode: value.distributionGroupField && mappingTable.columns.includes(value.distributionGroupField) ? kind === 'raincloud' || kind === 'ridgeline' ? 'categories' as const : 'measures' as const : value.distributionLayoutMode, showLegend: kind === 'histogram' || kind === 'kde-plot' }
        : isPairedComparisonChart(kind)
        ? { yFields: pair, yField: pair[0], dumbbellStartField: value.dumbbellStartField && measures.includes(value.dumbbellStartField) ? value.dumbbellStartField : pair[0], dumbbellEndField: value.dumbbellEndField && measures.includes(value.dumbbellEndField) ? value.dumbbellEndField : pair[1] }
        : kind === 'range-line' || kind === 'step-range-line'
          ? { yFields: pair, yField: pair[0], rangeLowerField: value.rangeLowerField && measures.includes(value.rangeLowerField) ? value.rangeLowerField : pair[0], rangeUpperField: value.rangeUpperField && measures.includes(value.rangeUpperField) ? value.rangeUpperField : pair[1] }
          : kind === 'confidence-line' && triple.length === 3
            ? { yFields: triple, yField: triple[0], intervalGroups: [{ main: triple[0], lower: triple[1], upper: triple[2] }] }
            : { yFields: preservedMeasures, yField: preservedMeasures[0], xField: targetXField, seriesField: preferred.seriesField && mappingTable.columns.includes(preferred.seriesField) ? preferred.seriesField : '' }
      const slopePositions = kind === 'slope'
        ? [...new Map(mappingTable.rows.map((row) => [slopePositionKey(row[targetXField]), row[targetXField]])).keys()]
        : undefined
      const indexPositions = kind === 'indexed-line' ? [...new Map(mappingTable.rows.map((row) => [slopePositionKey(row[targetXField]), row[targetXField]])).entries()].sort(([, left], [, right]) => left instanceof Date && right instanceof Date ? left.getTime() - right.getTime() : typeof left === 'number' && typeof right === 'number' ? left - right : 0).map(([key]) => key) : undefined
      const seasonalYears = kind === 'seasonal-line' ? [...new Set(mappingTable.rows.flatMap((row) => row[targetXField] instanceof Date ? [String((row[targetXField] as Date).getFullYear())] : []))].sort() : undefined
      return {
        ...value,
        ...plugin.defaultConfig,
        kind,
        ...chartModeDefaults(kind),
        xField: targetXField,
        ...roleDefaults,
        preferredDataSelection: { ...preferred, adaptedFor: kind },
        ...((isMapChart(kind) || isNativeBarKind(kind) || (isNativeLineKind(kind) || isScatterChart(kind)) && previous.colorEncoding?.mode === 'bins') && previous.colorEncoding ? { colorEncoding: previous.colorEncoding, showLegend: previous.showLegend, showDirectLabels: false } : {}),
        xAxisTitle: roleDefaults.xField ?? targetXField,
        yAxisTitle: roleDefaults.yField ?? value.yField,
        ...(slopePositions ? { slopeXValues: value.slopeXValues?.length === 2 && value.slopeXValues.every((key) => slopePositions.includes(key)) ? value.slopeXValues : slopePositions.length > 1 ? [slopePositions[0], slopePositions.at(-1)!] : slopePositions } : {}),
        ...(indexPositions && !indexPositions.includes(value.indexBaseXValue ?? '') ? { indexBaseXValue: indexPositions[0] } : {}),
        ...(seasonalYears && !value.seasonalAccentYears?.length ? { seasonalAccentYears: seasonalYears.slice(-1), seasonalMutedColor: '#d9d7df', seasonalMutedOpacity: .45 } : {}),
        ...(kind === 'slope' ? { slopeShowValues: value.slopeShowValues ?? true, slopeShowSeriesNames: value.slopeShowSeriesNames ?? true, slopeShowChange: value.slopeShowChange ?? false, slopeChangeFormat: value.slopeChangeFormat ?? 'absolute' as const, slopeChangePosition: value.slopeChangePosition ?? 'middle' as const, slopeChangePercentDecimals: value.slopeChangePercentDecimals ?? 0, slopeColorByChange: value.slopeColorByChange ?? false, slopeIncreaseColor: value.slopeIncreaseColor ?? '#168a72', slopeDecreaseColor: value.slopeDecreaseColor ?? '#db5a5a', slopeNeutralColor: value.slopeNeutralColor ?? '#777580' } : {}),
        ...((kind === 'moving-average-line' || kind === 'moving-average-scatter') ? { movingAverageWindow: value.movingAverageWindow ?? 12, movingAverageRawOpacity: value.movingAverageRawOpacity ?? .22 } : {}),
        ...(kind === 'heatmap' ? { heatmapScaleMode: value.heatmapScaleMode ?? 'diverging' as const, heatmapLowColor: value.heatmapLowColor ?? '#2c6aa8', heatmapMidColor: value.heatmapMidColor ?? '#f5f5f2', heatmapHighColor: value.heatmapHighColor ?? '#c83e4d', heatmapMidpoint: value.heatmapMidpoint ?? 0, heatmapShowScale: value.heatmapShowScale ?? true, heatmapScalePosition: value.heatmapScalePosition ?? 'right' as const, heatmapCellGap: value.heatmapCellGap ?? 1, heatmapRowSort: value.heatmapRowSort ?? 'none' as const, heatmapRowSortDirection: value.heatmapRowSortDirection ?? 'descending' as const, heatmapMissingColor: value.heatmapMissingColor ?? '#e8e7eb', heatmapMissingLabel: value.heatmapMissingLabel ?? '—' } : {}),
        ...(kind === 'treemap' ? { treemapGap: value.treemapGap ?? 2, treemapGroupGap: value.treemapGroupGap ?? 5, treemapShowGroupLabels: value.treemapShowGroupLabels ?? true } : {}),
        ...(plugin.category === 'bar-horizontal' ? { barOrientation: 'horizontal' as const, categoryAxisInverse: value.categoryAxisInverse ?? true } : isBarChart(kind) ? { barOrientation: 'vertical' as const } : {}),
      }
    })
    setSelectedSeries(null); setSelectedElement(null)
  }
  const openDesign = () => setStep('design')
  const toggleYField = (field: string) => {
    const fields = numericColumns.length ? config.yFields.filter((field) => numericColumns.includes(field)) : config.yFields
    const selected = config.seriesField ? [field] : fields.includes(field) ? fields.filter((item) => item !== field) : [...fields, field]
    if (!selected.length) return
    setConfig((current) => ({ ...current, yFields: selected, yField: selected[0], yAxisTitle: current.yAxisTitle === current.yField ? selected[0] : current.yAxisTitle }))
  }
  const canVisit = (target: EditorStep) => !loading && (target === 'source' || hasData)
  const updateElement = (values: Partial<ChartConfig['elementStyles'][string]>) => selectedElement && setConfig((current) => ({ ...current, elementStyles: { ...current.elementStyles, [selectedElement.key]: { ...current.elementStyles[selectedElement.key], ...values } } }))
  const updateSeries = (values: Partial<ChartConfig['seriesStyles'][string]>, name = selectedSeries?.name) => {
    if (!name) return
    setConfig((current) => ({ ...current, seriesStyles: { ...current.seriesStyles, [name]: { ...current.seriesStyles[name], ...values } } }))
  }
  const resetSeriesStyle = (name: string) => {
    setConfig((current) => {
      const seriesStyles = { ...current.seriesStyles }
      delete seriesStyles[name]
      return { ...current, seriesStyles }
    })
    setSelectedSeries(null)
  }
  const copyElementStyle = () => selectedElement && setCopiedStyle({ kind: 'element', style: structuredClone(config.elementStyles[selectedElement.key] ?? {}) })
  const pasteElementStyle = () => selectedElement && copiedStyle?.kind === 'element' && setConfig((current) => ({ ...current, elementStyles: { ...current.elementStyles, [selectedElement.key]: structuredClone(copiedStyle.style) } }))
  const copySeriesStyle = (name = selectedSeries?.name) => name && setCopiedStyle({ kind: 'series', style: structuredClone(config.seriesStyles[name] ?? {}) })
  const pasteSeriesStyle = (name = selectedSeries?.name) => name && copiedStyle?.kind === 'series' && setConfig((current) => ({ ...current, seriesStyles: { ...current.seriesStyles, [name]: { ...structuredClone(copiedStyle.style), ...(current.kind === 'dual-axis' ? { dualAxisSide: dualAxisSide(current, name, chartSeries.map((series) => series.name)) } : {}) } } }))
  const moveSeries = (name: string, targetIndex: number) => setConfig((current) => {
    const previousNames = chartSeries.map((series) => series.name)
    const names = [...previousNames]
    const from = names.indexOf(name)
    if (from < 0) return current
    names.splice(from, 1)
    const to = Math.max(0, Math.min(targetIndex, names.length))
    if (from === to) return current
    names.splice(to, 0, name)
    if (current.kind === 'seasonal-line' || current.kind === 'heatmap') return { ...current, seriesOrder: names }
    const seriesStyles = { ...current.seriesStyles }
    for (const { name, color } of chartSeries) {
      seriesStyles[name] = {
        ...seriesStyles[name],
        ...(current.kind === 'dual-axis' ? { dualAxisSide: dualAxisSide(current, name, previousNames) } : {}),
        ...(seriesStyles[name]?.automaticColorIndex == null && seriesPalette(current).includes(color)
          ? { automaticColorIndex: seriesPalette(current).indexOf(color) } : {}),
      }
    }
    return { ...current, seriesOrder: isStackedChart(current.kind) ? [...names].reverse() : names, seriesStyles }
  })
  const addAnnotation = (placement: AnnotationPlacement) => {
    const id = crypto.randomUUID()
    const width = Math.min(Math.ceil(measureTextWidth(annotationPlaceholder, 14, config.titleText.fontFamily, 400)) + 8, Math.max(20, annotationCanvasWidth - 16))
    const annotation: ChartAnnotation = { id, x: Math.min(placement.x, Math.max(4, annotationCanvasWidth - width - 4)), y: Math.min(placement.y, Math.max(0, annotationCanvasHeight - 60)), width, fontFamily: config.titleText.fontFamily, fontSize: 14, backgroundColor: 'transparent', borderColor: 'transparent', textStrokeColor: config.canvasBackground ?? '#ffffff', textStrokeWidth: 6, textAlign: 'left', html: annotationPlaceholder, fragments: [{ id: crypto.randomUUID(), text: annotationPlaceholder, color: config.titleText.color, bold: false, italic: false }] }
    setConfig((current) => ({ ...current, annotations: [...current.annotations, annotation] })); setSettingsCategory('annotations'); setSelectedAnnotation(id); setSelectedDecoration(null); setSelectedElement(null)
  }
  const duplicateAnnotation = (source: ChartAnnotation) => {
    const id = crypto.randomUUID(), canvasWidth = annotationCanvasWidth, canvasHeight = annotationCanvasHeight
    const annotation: ChartAnnotation = { ...structuredClone(source), id, x: Math.min(Math.max(0, canvasWidth - source.width), source.x + 20), y: Math.min(Math.max(0, canvasHeight - 50), source.y + 20), fragments: source.fragments.map((fragment) => ({ ...fragment, id: crypto.randomUUID() })) }
    setConfig((current) => ({ ...current, annotations: [...current.annotations, annotation] }))
    setSelectedAnnotation(id)
  }
  const addDecoration = (type: ChartDecoration['type'], placement: AnnotationPlacement) => {
    const id = crypto.randomUUID(), canvasWidth = annotationCanvasWidth, canvasHeight = annotationCanvasHeight
    const common = { id, type, x: placement.x, y: placement.y, color: defaultDecorationColor(type, config.canvasBackground), opacity: type === 'area' ? .16 : 1, lineWidth: type === 'area' ? 0 : 2, lineType: 'solid' as const, endArrow: type === 'arrow', arrowPlacement: type === 'arrow' ? 'end' as const : 'none' as const, arrowHead: 'filled' as const }
    let decoration: ChartDecoration = type === 'area' ? { ...common, width: Math.round(canvasWidth * .3), height: Math.round(canvasHeight * .22), fitToPlot: false, fitToPlotWidth: false }
      : type === 'horizontal-line' ? { ...common, width: Math.round(canvasWidth * .42), height: 0 }
      : type === 'vertical-line' ? { ...common, width: 0, height: Math.round(canvasHeight * .38) }
      : type === 'curved-line' ? { ...common, width: Math.round(canvasWidth * .18), height: -Math.round(canvasHeight * .12), curvature: .28 }
      : { ...common, width: Math.round(canvasWidth * .15), height: -Math.round(canvasHeight * .12) }
    if (placement.width !== undefined && placement.height !== undefined) decoration = { ...decoration, width: placement.width, height: placement.height }
    else decoration = { ...decoration, x: Math.min(placement.x, Math.max(0, canvasWidth - Math.max(0, decoration.width))), y: Math.min(Math.max(-Math.min(0, decoration.height), placement.y), Math.max(0, canvasHeight - Math.max(0, decoration.height))) }
    setConfig((current) => ({ ...current, decorations: [...(current.decorations ?? []), decoration] }))
    setSettingsCategory('annotations'); setSelectedDecoration(id); setSelectedAnnotation(null); setSelectedElement(null); setSelectedSeries(null)
  }
  const updateDecoration = (changed: ChartDecoration) => {
    setConfig((current) => ({ ...current, decorations: (current.decorations ?? []).map((item) => item.id === changed.id ? changed : item) }))
    setSettingsCategory('annotations'); setSelectedDecoration(changed.id); setSelectedAnnotation(null); setSelectedElement(null); setSelectedSeries(null)
  }
  const placeAnnotation = (placement: AnnotationPlacement) => {
    if (!annotationTool) return
    if (annotationTool === 'text') addAnnotation(placement)
    else addDecoration(annotationTool, placement)
    setAnnotationTool(null)
  }
  const chooseAnnotation = (kind: 'text' | 'decoration', id: string | null) => {
    setInsetMode(null)
    clearCanvasSelection()
    if (kind === 'text') setSelectedAnnotation(id)
    else setSelectedDecoration(id)
  }
  const connectAnnotation = (annotation: ChartAnnotation) => {
    const id = crypto.randomUUID()
    const decoration: ChartDecoration = { id, type: 'curved-line', x: annotation.x + annotation.width + 1, y: annotation.y + (annotation.fontSize * 1.35 + 6) / 2, width: 80, height: 80, color: annotation.backgroundColor === 'transparent' && !annotation.fragments[0]?.backgroundColor ? annotation.fragments[0]?.color ?? defaultDecorationColor('curved-line', config.canvasBackground) : defaultDecorationColor('curved-line', config.canvasBackground), opacity: 1, lineWidth: 1.5, lineType: 'solid', arrowPlacement: 'end', arrowHead: 'filled', startAnchor: { annotationId: annotation.id, side: 'auto' }, controlPoints: { first: { x: 50, y: 0 }, second: { x: 0, y: -50 } } }
    setConfig((current) => ({ ...current, decorations: [...(current.decorations ?? []), decoration] }))
    chooseAnnotation('decoration', id)
    if (getValueLabels().length && !isCompositionChart(config.kind) && config.kind !== 'treemap' && config.kind !== 'heatmap' && config.kind !== 'calendar-heatmap') { setPickingDecorationEndpoint('end'); setPickingDecorationAnchor('data') }
  }
  const pickerSwatches = config.palette?.length ? config.palette : [config.color]
  const zoomPercent = `${Math.round(canvasZoom * 100)}%`
  const selectedElementStyle = selectedElement ? config.elementStyles[selectedElement.key] : undefined
  const hasIndividualAppearance = Object.entries(selectedElementStyle ?? {}).some(([field, value]) => value !== undefined && !['label', 'showLabel', 'showName', 'showValue'].includes(field))
  const selectedElementKey = selectedElement?.key
  const resolvedElementColor = useMemo(() => selectedElementKey
    ? chartModule?.chartElementColor(table, plotConfig, selectedElementKey)
    : undefined, [chartModule, table, plotConfig, selectedElementKey])
  const selectedSeriesIndex = selectedElement ? chartSeries.findIndex((series) => series.name === selectedElement.seriesName) : -1
  const selectedElementColor = selectedElementStyle?.color ?? resolvedElementColor ?? selectedElement?.color
    ?? (selectedElement ? chartSeries[selectedSeriesIndex]?.color ?? getSeriesColor(config, selectedElement.seriesName, 0) : undefined)
    ?? config.color
  const parentSeries = selectedElement && config.kind !== 'treemap' && config.kind !== 'sankey' && !isMapChart(config.kind) && (heatmap || chartPlugin?.settings.series.length)
    ? chartSeries[selectedSeriesIndex]
    : undefined
  const parentCategory = config.kind === 'treemap' && selectedElement && !selectedElement.key.startsWith('treemap-group:')
    ? getValueLabels().find((item) => item.key === `treemap-group:${selectedElement.seriesName}`)
    : undefined
  const openParent = parentSeries || parentCategory ? () => {
    if (parentCategory) setSelectedElement(parentCategory)
    else if (parentSeries) {
      setSelectedElement(null)
      setSelectedSeries({ name: parentSeries.name, color: parentSeries.color })
    }
    requestAnimationFrame(() => {
      const editor = document.querySelector<HTMLElement>(heatmap
        ? '.settings-panel .heatmap-rows-settings .series-name-button[aria-pressed="true"]'
        : parentCategory ? '.settings-panel .value-label-editor' : '.settings-panel .series-editor')
      const rows = editor?.closest<HTMLDetailsElement>('.series-settings, .repeated-series-settings, .heatmap-rows-settings, .stream-layout-settings')
      if (rows) rows.open = true
      editor?.focus({ preventScroll: true })
      editor?.scrollIntoView({ block: 'nearest' })
    })
  } : undefined
  const hasParent = Boolean(parentSeries || parentCategory)
  const selectSeriesRow = (row: { name: string; color: string } | null) => {
    setSelectedSeries(row)
    setSelectedElement(null)
    setSelectedAnnotation(null)
  }
  const toggleSeriesRow = (row: { name: string; color: string }) => {
    selectSeriesRow(selectedSeries?.name === row.name && !selectedElement ? null : row)
  }
  const openSeriesColor = (name: string) => {
    const row = chartSeries.find((item) => item.name === name)
    if (!row) return
    selectSeriesRow(row)
    focusSettings('series')
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('.settings-panel .series-editor [data-series-color-source], .settings-panel .series-row-details:not([inert]) .inline-series-editor [data-series-color-source]')?.focus({ preventScroll: true })
    }))
  }
  const renderSeriesFields = (row: { name: string; color: string }, rowConfig: ChartConfig) => {
    const style = config.seriesStyles[row.name]
    const color = style?.color ?? row.color
    const change = (values: Partial<ChartConfig['seriesStyles'][string]>) => updateSeries(values, row.name)
    return <>
      {isBarChart(rowConfig.kind) && !isLollipopChart(rowConfig.kind)
        ? <BarSelectionControls config={rowConfig} element={null} series={row} color={row.color} onElementChange={updateElement} onSeriesChange={change}/>
        : hasSeriesColors && <SeriesColorSettings config={rowConfig} name={row.name} color={row.color} onChange={change}/>}
      {isDistributionKind(config.kind) && <>
        <label>{config.distributionSummaryStatistic === 'mean' ? 'Цвет линии среднего' : 'Цвет линии медианы'}<ColorControl value={style?.distributionSummaryColor ?? color} swatches={pickerSwatches} onChange={(distributionSummaryColor) => change({ distributionSummaryColor })}/></label>
        <div className="settings-pair">
          <label>Толщина, px<NumberInput min="0.5" max="12" step="0.5" value={style?.distributionSummaryWidth ?? config.distributionSummaryWidth ?? 3} onValueChange={(distributionSummaryWidth) => change({ distributionSummaryWidth })}/></label>
          <label>Длина, %<NumberInput min="20" max="200" step="5" value={style?.distributionSummaryLength ?? config.distributionSummaryLength ?? 100} onValueChange={(distributionSummaryLength) => change({ distributionSummaryLength })}/></label>
        </div>
      </>}
      {config.kind !== 'stream-graph' && (isLineLikeChart(rowConfig.kind) || config.kind === 'connected-scatter') &&
        <LineAppearanceFields dateAxis={types[rowConfig.xField] === 'date'} canRepeat={!!activePanel} config={rowConfig} name={row.name} color={row.color} onChange={change}/>}
      {isScatterChart(config.kind) && config.kind !== 'connected-scatter' &&
        <MarkerSettings alwaysVisible showSize={config.kind !== 'bubble'} seriesColorMode={config.scatterHollow ? 'hollow' : 'color'} value={{ markerBorderWidth: config.scatterBorderWidth ?? 1, fillOpacity: config.scatterOpacity ?? .78, ...style }} lineColor={color} defaultSize={config.scatterPointSize ?? 10} onChange={change}/>}
      <StyleTransferActions canPaste={copiedStyle?.kind === 'series'} onCopy={() => copySeriesStyle(row.name)} onPaste={() => pasteSeriesStyle(row.name)}/>
      <button type="button" className="reset-element" onClick={() => resetSeriesStyle(row.name)}>Сбросить оформление ряда</button>
    </>
  }
  const renderSeriesRow = (row: { name: string; color: string; label?: string }) => {
    const reference = config.panelReferenceLines?.find((item) => `reference:${item.id}` === row.name)
    const rowConfig = reference ? { ...reference.source, showValues: false, seriesStyles: config.seriesStyles } : config
    return <section className={`settings-group inline-series-editor${!selectedElement && selectedSeries?.name === row.name ? ' series-editor' : ''}`} tabIndex={-1}>
      <h3 className="sr-only">{row.label ?? row.name}</h3>
      <button type="button" hidden data-settings-search-open onClick={() => selectSeriesRow(row)}/>
      <div>
        {reference && <small>Оформление связано с исходным рядом и всеми его копиями</small>}
        {renderSeriesFields(row, rowConfig)}
      </div>
    </section>
  }

  const canResetElement = hasParent ? hasIndividualAppearance : Object.values(selectedElementStyle ?? {}).some((value) => value !== undefined)
  const resetElementAppearance = selectedElement && canResetElement ? () => {
    setConfig((current) => {
      const elementStyles = { ...current.elementStyles }
      const { label, showLabel, showName, showValue } = elementStyles[selectedElement.key] ?? {}
      const labelSettings = { label, showLabel, showName, showValue }
      if (hasParent && Object.values(labelSettings).some((value) => value !== undefined)) elementStyles[selectedElement.key] = labelSettings
      else delete elementStyles[selectedElement.key]
      return { ...current, elementStyles }
    })
  } : undefined
  const resetElementLabel = parentSeries ? 'Вернуть стиль ряда' : parentCategory ? 'Вернуть стиль категории' : 'Сбросить настройки элемента'
  const slopePointLabelShown = selectedElement && config.kind === 'slope'
    ? chartModule?.slopeSelectedValueVisible(chartTable, plotConfig, selectedElement.seriesName, selectedElement.key)
    : undefined
  const intervalPointLabelShown = selectedElement && interval
    ? config.kind === 'confidence-line' && configuredIntervalGroups(config).some((group) => group.main === selectedElement.seriesName)
      ? config.intervalShowMainValues ?? config.showValues
      : config.intervalShowBoundValues ?? config.showValues
    : undefined
  const selectedElementLabelShown = selectedElementStyle?.showLabel ?? intervalPointLabelShown ?? (isMapChart(config.kind) ? Boolean((config.mapShowNames ?? isTileMapChart(config.kind)) || config.showValues) : isScatterChart(config.kind) ? config.scatterShowLabels ?? config.showValues : isDistributionKind(config.kind) ? config.distributionShowLabels ?? false : config.kind === 'slope' ? slopePointLabelShown ?? config.slopeShowValues ?? true : config.showValues)
  const selectedElementLabelPosition = selectedElementStyle?.labelPosition ?? (isScatterChart(config.kind) ? config.scatterLabelPosition ?? 'auto' : isDistributionKind(config.kind) ? config.distributionLabelPosition ?? ((config.distributionOrientation ?? 'horizontal') === 'horizontal' ? 'right' : 'top') : isLineLikeChart(selectionConfig.kind) && selectionConfig.valueLabelPosition === 'bottom' ? 'bottom' : 'top')

  const exportCanvas = async (format: 'svg' | 'png', options: import('./features/chart-export/chartExport').ChartExportOptions) => {
    try {
      setError('')
      const handle = multiplesMode ? multiplesRef.current : chartRef.current
      if (!handle) throw new Error('График ещё не готов к экспорту. Дождитесь завершения отрисовки.')
      if (format === 'svg') await handle.exportSvg(options); else await handle.exportPng(options)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Ошибка экспорта') }
  }
  const copyChartImage = async (options: import('./features/chart-export/chartExport').ChartExportOptions) => {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      throw new Error('Браузер не поддерживает копирование изображения. Скачайте PNG.')
    }
    const handle = multiplesMode ? multiplesRef.current : chartRef.current
    if (!handle) throw new Error('Дождитесь завершения отрисовки графика.')
    const png = Promise.all([handle.getSvg(), import('./features/chart-export/chartExport')]).then(([svg, { renderChartPng }]) => {
      const panelFonts = multiplesMode ? documentConfig.multiples?.panels.flatMap((panel) => panel?.config.customFonts ?? []) ?? [] : []
      return renderChartPng(svg, { ...documentConfig, customFonts: [...(documentConfig.customFonts ?? []), ...panelFonts] }, options)
    })
    // Clipboard access must start in the click handler, before the PNG finishes rendering.
    void png.catch(() => {})
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    } catch {
      throw new Error('Не удалось скопировать график. Попробуйте ещё раз или скачайте PNG.')
    }
  }

  const selectInset = () => {
    if (insetMode === 'selected' && settingsCategory === 'annotations') return
    clearCanvasSelection()
    setSettingsCategory('annotations')
    setInsetMode('selected')
  }
  const pickInset = () => {
    clearCanvasSelection()
    if (insetMode !== 'range') setInsetMode('range')
  }
  const renderCanvas = (panelConfig: ChartConfig, ref: Ref<ChartCanvasHandle>, active: boolean) => <ChartCanvas onAxisScaleReadout={active && step === 'design' && (settingsCategory === 'axes' || settingsCategory === 'annotations' && canEditInset && config.lineInset) ? reportAxisScales : undefined} spacingFocus={active && step === 'design' ? spacingFocus : null} resizable={step === 'design' && !multiplesMode} key={projectRevision} directLabelControlsHost={active ? directLabelControlsHost : null} onDirectLabelPositionsChange={active ? (directLabelPositions) => setConfig((current) => ({ ...current, directLabelPositions })) : undefined} onDecorationLayout={active ? updateDecorationLayouts : undefined} pickingDecorationText={active && pickingDecorationAnchor === 'text'} onDecorationAnchorRequest={(kind, endpoint) => { setPickingDecorationEndpoint(endpoint ?? (kind === 'text' ? 'start' : 'end')); setPickingDecorationAnchor(kind) }} onDecorationTextPick={(annotationId, position) => { const decoration = decorationLayouts.find((item) => item.id === selectedDecoration); if (decoration) updateDecoration({ ...decoration, type: decoration.type === 'horizontal-line' || decoration.type === 'vertical-line' ? 'line' : decoration.type, [pickingDecorationEndpoint === 'start' ? 'startAnchor' : 'endAnchor']: { annotationId, position, side: 'auto' } }); setPickingDecorationAnchor(null) }} pickingDecorationPoint={active && pickingDecorationAnchor === 'data'} onDecorationPointCancel={() => setPickingDecorationAnchor(null)} onDecorationPointPick={(elementKey) => { const decoration = decorationLayouts.find((item) => item.id === selectedDecoration); if (decoration) updateDecoration({ ...decoration, type: decoration.type === 'horizontal-line' || decoration.type === 'vertical-line' ? 'line' : decoration.type, [pickingDecorationEndpoint === 'start' ? 'startAnchor' : 'endAnchor']: { elementKey } }); setPickingDecorationAnchor(null) }} insetEditor={active && step === 'design' && canEditInset ? { picking: settingsCategory === 'annotations' && insetMode === 'range', selected: settingsCategory === 'annotations' && insetMode === 'selected', onSelect: selectInset, onCancel: () => setInsetMode(config.lineInset ? 'selected' : null) } : undefined} annotationTool={active ? annotationTool : null} onAnnotationPlace={placeAnnotation} onAnnotationCancel={() => setAnnotationTool(null)} ref={ref} table={table} config={panelConfig} disableViewGestures={multiplesMode} embedded={multiplesMode} viewZoom={multiplesMode ? 1 : canvasZoom} selectedSettingsSection={active ? selectedSettingsSection : null} onConfigChange={active ? (next) => setConfig((current) => mergeCanvasTextChanges(panelConfig, next, current)) : undefined} onSettingsFocus={focusSettings} onClearSettingsFocus={() => setSelectedSettingsSection(null)} onTextStyleChange={(field, style) => setConfig((current) => { const key = `${field}Text` as 'titleText' | 'subtitleText' | 'noteText' | 'sourceText'; return updateChartTextStyle(current, key, style) })} onRichTextChange={(field, html, text) => setConfig((current) => updateChartTextContent(current, field as 'title' | 'subtitle' | 'note' | 'source', text, html))} onCategoryLabelChange={(axis, category, text) => setConfig((current) => ({ ...current, categoryLabelOverrides: { ...current.categoryLabelOverrides, [axis]: { ...current.categoryLabelOverrides?.[axis], [category]: text } } }))} onTreemapMove={moveTreemapElement} selectedSeriesName={active ? selectedSeries?.name : undefined} selectedElementKey={active ? selectedElement?.key : undefined} selectedElementTarget={active ? selectedElement?.target : undefined} selectedAnnotationId={active ? selectedAnnotation : null} selectedDecorationId={active ? selectedDecoration : null} onDecorationChange={updateDecoration} onSeriesSelect={arrowPlot ? undefined : (selection) => { setSelectedSettingsSection(null); setSettingsCategory('chart'); setSelectedSeries(selection); setSelectedElement(config.kind === 'treemap' ? { key: `treemap-group:${selection.name}`, seriesName: selection.name, category: selection.name, value: '', color: selection.color, target: 'value-label' } : null); setSelectedAnnotation(null); setSelectedDecoration(null) }} onSelect={(selection) => { setSelectedSettingsSection(null); setSettingsCategory('chart'); const resolved = getValueLabels().find((item) => item.key === selection.key); setSelectedElement({ ...resolved, ...selection, target: selection.target ?? 'element' }); setSelectedAnnotation(null); setSelectedDecoration(null) }} onAnnotationSelect={(id) => { if (!id) { clearCanvasSelection(); return } setInsetMode(null); setSettingsCategory('annotations'); setSelectedAnnotation(id); setSelectedSettingsSection(null); setSelectedDecoration(null); setSelectedElement(null); setSelectedSeries(null) }} onAnnotationChange={(changed) => setConfig((current) => ({ ...current, annotations: current.annotations.map((item) => item.id === changed.id ? changed : item) }))} onAnnotationDuplicate={duplicateAnnotation} onAnnotationDelete={(id) => { setConfig((current) => ({ ...current, annotations: current.annotations.filter((item) => item.id !== id), decorations: current.decorations?.map((item) => detachDecorationText(item, id, decorationLayouts.find((layout) => layout.id === item.id))) })); setSelectedAnnotation(null) }}/>

  const editorHeader = <EditorHeader projectName={hasData ? project?.name ?? table.name : 'Новый проект'} projectMeta={hasData ? `${table.rows.length.toLocaleString('ru-RU')} строк · ${autosave.status}` : 'не сохранён'} canSave={hasData} busy={loading || !autosave.ready} saveStatus={autosave.status} onSaveProject={saveProjectFile} onProjectLibrary={() => { void autosave.preserveCurrent().then(() => navigate('/projects')).catch(() => setProjectError('Не удалось сохранить проект. Скачайте файл проекта перед переходом.')) }} onNewProject={() => { void newProject() }} onOpenProject={(file) => { void openProjectFile(file) }} canExport={step === 'design' && (!multiplesMode || !!documentConfig.multiples?.panels.some(Boolean))} onExportSvg={(options) => { void exportCanvas('svg', options) }} onExportPng={(options) => { void exportCanvas('png', options) }} onCopyImage={copyChartImage}/>
  if (!autosave.ready) return <div className="app-shell">{editorHeader}<main className="source-step data-settings"><p role="status">Восстанавливаем проект…</p></main></div>
  return (
    <RichTextSelectionContext value={richTextContext}><div className={`app-shell${step === 'data' ? ' app-shell--data' : step === 'chart' || step === 'design' ? ' app-shell--workspace' : ''}`}>
      {editorHeader}
      {(projectError || autosave.error) && <p className="project-error" role="alert">{projectError || autosave.error}</p>}
      <EditorStepper step={step} canVisit={canVisit} onChange={visitStep}/>{error && (step === 'chart' || step === 'design') && <p className="source-error" role="alert">{error}</p>}

      {step === 'source' && <main className={`source-step data-settings${fileDragging ? ' file-dragging' : ''}`} aria-busy={loading}>
        <div className="step-heading"><h1>Добавьте данные</h1><p>{hasData ? 'Добавьте данные, чтобы создать отдельный проект. Текущий проект останется в «Моих проектах».' : 'Загрузите файл, подключите Google Sheets или вставьте таблицу.'}</p></div>
        <div className="source-grid">
          <label className="source-card upload-card">{(fileDragging || fileDropBurst) && <div className="file-drop-effect" aria-hidden="true"><HeroSymbolTrail fileDrop initialPoint={fileDragOrigin.current}/></div>}<input type="file" accept=".csv,.xlsx,.parquet,.viiiz" disabled={loading} onChange={(event) => { const file = event.target.files?.[0]; if (file) openFile(file); event.target.value = '' }} /><span className="source-icon"><FileUp size={22}/></span><strong aria-live="polite">{loading ? 'Читаем данные…' : fileDragging ? 'Отпустите файл для загрузки' : 'Загрузить файл'}</strong><p>CSV, XLSX, Parquet или проект .viiiz</p><span className="source-card-action">{loading ? 'Подождите…' : 'Выбрать с компьютера'}</span></label>
          <div className="source-card sheet-card"><span className="source-icon sheets"><Sheet size={21}/></span><strong>Google Sheets</strong><p>Вставьте ссылку на таблицу с доступом для просмотра</p><div className="source-sheet-form"><label>Ссылка на таблицу<input className="text-input" aria-label="Ссылка на Google Sheets" value={sheetUrl} disabled={loading} onChange={(event) => setSheetUrl(event.target.value)} placeholder="https://docs.google.com/spreadsheets/…"/></label><button className="button primary" disabled={!sheetUrl || loading} onClick={openGoogleSheet}>Подключить</button></div></div>
          <form className="source-card source-paste" onSubmit={(event) => {
            event.preventDefault()
            if (!loading && pastedTable.trim()) void run(async () => (await import('./core/importers')).importPastedTable(pastedTable))
          }}>
            <label htmlFor="pasted-table"><span className="source-icon" aria-hidden="true"><ClipboardPaste size={22}/></span>Вставить таблицу</label>
            <textarea id="pasted-table" className="text-input" rows={2} value={pastedTable} onChange={(event) => setPastedTable(event.target.value)} disabled={loading} placeholder="Ячейки с заголовками из Excel или Google Sheets"/>
            <button type="submit" className="button primary" disabled={loading || !pastedTable.trim()}>Проверить данные</button>
          </form>
        </div>
        {error && <p className="source-error" role="alert"><CircleAlert size={16}/>{error}</p>}
        {loading && <div className="processing-progress"><div><span>{processingProgress === 100 ? 'Создаём проект' : 'Обработка данных'}</span><b>{processingProgress}%</b></div><progress max="100" value={processingProgress}/><button disabled={processingProgress === 0 || processingProgress === 100} onClick={() => processingController.current?.abort()}>Отменить</button></div>}
        <div className="source-examples">
          <section aria-labelledby="single-chart-examples">
            <h2 id="single-chart-examples">Примеры графиков</h2>
            <div className="demo-links">
              <button className="demo-link" disabled={loading} onClick={() => run(async () => (await import('./features/editor/model/kyotoBloomDemo')).createKyotoBloomDemo())}>Сакура в Киото</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => (await import('./features/editor/model/era5RidgelineDemo')).createEra5RidgelineDemo(), 'ridgeline')}>Температура Земли по дням</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { usMeaslesDemoTable, createUsMeaslesDemoConfig } = await import('./features/editor/model/usMeaslesDemo')
                return { table: usMeaslesDemoTable, config: createUsMeaslesDemoConfig() }
              })}>Корь и вакцинация в США</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { aiComputeScatterDemoTable, createAiComputeScatterDemoConfig } = await import('./features/editor/model/aiComputeScatterDemo')
                return { table: aiComputeScatterDemoTable, config: createAiComputeScatterDemoConfig() }
              })}>Вычисления для обучения ИИ — 1950–2026</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(zywooDemoTable), 'marimekko', createZywooDemoConfig())}>Арсенал ZywOo</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { keyRateDemoTable, createTimeSeriesDemoConfig } = await import('./features/editor/model/timeSeriesDemo')
                return { table: keyRateDemoTable, config: createTimeSeriesDemoConfig('step-line') }
              })}>Ключевая ставка Банка России</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { usInflationDemoTable, createTimeSeriesDemoConfig } = await import('./features/editor/model/timeSeriesDemo')
                return { table: usInflationDemoTable, config: createTimeSeriesDemoConfig('line') }
              })}>Инфляция в США</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(perthClimateDemoTable), 'dual-axis', createPerthClimateDemoConfig())}>{perthClimateDemoTable.name}</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(demoTable))}>Временной ряд</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(categoricalDemoTable))}>Топ стран</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(dumbbellDemoTable))}>До → после</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(distributionDemoTable), 'boxplot')}>Распределения</button>
              {([
                ['map-russia', russiaTurnoutDemoTable, createRussiaTurnoutDemoConfig, russiaTurnoutDemoTable.name],
                ['map-usa', usBornInSameStateDemoTable, createUsBornInSameStateDemoConfig, usBornInSameStateDemoTable.name],
                ['map-europe', putinVisitsEuropeDemoTable, createPutinVisitsEuropeDemoConfig, putinVisitsEuropeDemoTable.name],
              ] as const).map(([kind, table, createConfig, label]) => <button key={kind} className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(table), kind, createConfig())}>{label}</button>)}
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { lifeExpectancyDemoTable, createLifeExpectancyDemoConfig } = await import('./features/editor/model/lifeExpectancyDemo')
                return { table: lifeExpectancyDemoTable, config: createLifeExpectancyDemoConfig('map-world') }
              })}>Продолжительность жизни</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(f1ConstructorsDemoTable), 'bump', createF1ConstructorsDemoConfig())}>{f1ConstructorsDemoTable.name}</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => (await import('./features/editor/model/hogwartsSankeyDemo')).createHogwartsSankeyDemo())}>Гарри Поттер · Санкей</button>
              <button className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { streamGraphDemoTable, createStreamGraphDemoConfig } = await import('./features/editor/model/streamGraphDemo')
                return { table: streamGraphDemoTable, config: createStreamGraphDemoConfig() }
              })}>Музыка в США · 1973–2025</button>
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(entrepreneurshipDifficultiesDemoTable), 'treemap')}>Трудности бизнеса</button>
            </div>
          </section>
          <section aria-labelledby="grid-chart-examples">
            <h2 id="grid-chart-examples">Примеры сеток</h2>
            <div className="demo-links">
              {(Object.keys(gridExampleNames) as Array<keyof typeof gridExampleNames>).map((id) => <button key={id} className="demo-link" disabled={loading} onClick={() => run(async () => {
                const { table, createConfig } = (await import('./features/editor/model/gridExamples')).gridExamples[id]
                return { table, config: createConfig() }
              })}>{gridExampleNames[id]}</button>)}
              <button className="demo-link" disabled={loading} onClick={() => run(() => Promise.resolve(respondentGroupsDemoTable), undefined, createRespondentGroupsDemoConfig())}>Группы респондентов</button>
            </div>
          </section>
        </div>
      </main>}

      {step === 'data' && <main className="data-step data-settings">
        <div className="data-step-content">
        <div className="data-step-header"><div><h1>Проверьте данные</h1><p>Проверьте данные. Если для графика нужна только часть таблицы, отметьте нужные строки или столбцы.</p></div></div>
        <div className="data-source-review-toolbar"><label>Источник<select aria-label="Источник для проверки" value={reviewSource?.id ?? PRIMARY_SOURCE} onChange={(event) => { setReviewSourceId(event.target.value); setShowTransformDialog(null); setDateFormatColumn(null) }}><option value={PRIMARY_SOURCE}>{sourceTable.name}</option>{sourceTable.sources?.map((source) => <option value={source.id} key={source.id}>{source.name}</option>)}</select></label><button type="button" className="button" onClick={() => setShowAddSources(true)}>＋ Добавить источник</button></div>
        <div className="history-toolbar"><div><button aria-label="Отменить" disabled={!past.length} onClick={undo} title="Отменить"><RotateCcw size={15}/></button><button aria-label="Повторить" disabled={!future.length} onClick={redo} title="Повторить"><RotateCw size={15}/></button></div><button className="transform-open" onClick={() => setShowTransformDialog({})}><SlidersHorizontal size={14}/>Преобразовать данные</button><details><summary><History size={14}/>История <b>{past.length}</b></summary><div>{past.length ? [...past].reverse().map((entry, index) => <div className="history-entry" key={`${entry.time}-${index}`}><span>{entry.label}</span><time>{new Date(entry.time).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time></div>) : <p>Изменений пока нет</p>}</div></details>{past.length > 0 && <span className="history-current">{past.at(-1)?.label}</span>}</div>
        <DataReview key={reviewSource?.id ?? PRIMARY_SOURCE} dataSelection={reviewSelection} onSelectionChange={(selection) => {
          if (reviewSource) setTable((current) => ({ ...current, sources: current.sources?.map((source) => source.id === reviewSource.id ? { ...source, selection } : source) }))
          else setDataSelection(selection)
        }} onTransform={(column, operation) => setShowTransformDialog({ column, operation })} table={reviewTable} types={reviewTypes} issues={issues} onRename={changeName} onEditHeader={(column, value) => {
          const index = reviewTable.columns.indexOf(column)
          const base = value.trim() || `column_${index + 1}`
          let name = base, suffix = 2
          while (reviewTable.columns.some((candidate) => candidate !== column && candidate === name)) name = `${base}_${suffix++}`
          return changeName(column, name, value) ?? name
        }} onType={changeType} onConfigureDate={setDateFormatColumn} onEditCell={(row, column, value) => commitTable(editCell(reviewTable, row, column, value, reviewTypes[column]), reviewTypes, `Изменена ячейка ${column}, строка ${row + 1}`)} onRemoveDuplicates={() => commitTable(removeDuplicateRows(reviewTable), reviewTypes, 'Удалены точные дубликаты')} onDeleteRows={(indices) => {
          const next = removeReviewRows(reviewTable, indices)
          const nextTypes = indices.includes(0) ? inferTypes(next) : reviewTypes
          commitTable(next, nextTypes, `Удалено строк: ${indices.length}`, indices.includes(0) && !reviewSource ? reconcileChartConfig(next, nextTypes) : documentConfig, true)
        }} onDeleteColumns={(columns) => { const next = removeColumns(reviewTable, columns); const nextTypes = Object.fromEntries(Object.entries(reviewTypes).filter(([column]) => next.columns.includes(column))); commitTable(next, nextTypes, `Удалено столбцов: ${columns.length}`, reviewSource ? documentConfig : reconcileChartConfig(next, nextTypes)) }} onTranspose={() => { const next = transposeTable(reviewTable); const nextTypes = inferTypes(next); commitTable(next, nextTypes, 'Таблица транспонирована', reviewSource ? documentConfig : reconcileChartConfig(next, nextTypes), true) }}/>
        {error && <p className="source-error" role="alert"><CircleAlert size={16}/>{error}</p>}
        </div>
        <div className="step-footer"><div className="data-source-actions"><button className="button" disabled={loading} onClick={() => setStep('source')}><ArrowLeft size={15} aria-hidden="true"/>Другой источник</button>{activeSheet && !sourceTable.sources?.length && <button className="button" disabled={loading} onClick={() => { setError(''); setExcelWorkbook(activeSheet.workbook) }}>{loading ? 'Открываем лист…' : 'Сменить лист'}</button>}</div><button className="button primary" disabled={loading} onPointerEnter={() => { void preloadChartEditor() }} onFocus={() => { void preloadChartEditor() }} onClick={() => visitStep('chart')}>{dataSelection ? 'Построить по выбранному' : 'Выбрать график'}<ArrowRight size={15} aria-hidden="true"/></button></div>
      </main>}
      <Suspense fallback={<div className="dialog-backdrop" aria-busy="true" aria-label="Подготовка окна"><div className="dialog-skeleton"><span/><span/><span/><span/></div></div>}>
        {showAddSources && <AddDataSourcesDialog existingNames={[sourceTable.name, ...(sourceTable.sources ?? []).map((source) => source.name)]} availableSheets={activeSheet?.workbook.sheets.map(({ table }) => table)} onAdd={addSources} onClose={() => setShowAddSources(false)}/>}
        {showGridBuilder && <MultiplesFromDataDialog table={table} types={types} config={documentConfig} onCreate={generateGrid} onClose={() => setShowGridBuilder(false)}/>}
        {dateFormatColumn && <DateFormatDialog table={reviewTable} column={dateFormatColumn} onClose={() => setDateFormatColumn(null)} onApply={(next) => { commitTable(next, { ...reviewTypes, [dateFormatColumn]: 'date' }, `Настроен формат «${dateFormatColumn}»`); setDateFormatColumn(null) }}/>}
        {excelWorkbook && <ExcelSheetDialog fileName={excelWorkbook.fileName} sheets={excelWorkbook.sheets} source={excelWorkbook.source} onClose={() => setExcelWorkbook(null)} currentIndex={activeSheet?.workbook === excelWorkbook ? activeSheet.index : undefined} warnOnSwitch={activeSheet?.workbook === excelWorkbook && (activeSheet.originalTable !== sourceTable || activeSheet.originalConfig !== documentConfig || Boolean(dataSelection))} onSelect={(index) => {
          setExcelWorkbook(null)
          void run(() => Promise.resolve(excelWorkbook.sheets[index].table), undefined, undefined, { workbook: excelWorkbook, index })
        }}/>}
        {showTransformDialog && <DataTransformDialog initialColumn={showTransformDialog.column} initialOperation={showTransformDialog.operation} table={reviewTable} types={reviewTypes} onClose={() => setShowTransformDialog(null)} onApply={(next, label) => { const inferred = inferTypes(next); const nextTypes = Object.fromEntries(next.columns.map((column) => [column, reviewTypes[column] ?? inferred[column]])); commitTable(next, nextTypes, label, reviewSource ? documentConfig : reconcileChartConfig(next, nextTypes)); setShowTransformDialog(null) }}/>}
      </Suspense>

      {(step === 'chart' || step === 'design') && !chartPlugin && <main className={`chart-workspace step-${step} editor-workspace-skeleton`} aria-busy="true" aria-label="Подготовка редактора графика"><aside><span/><span/><span/><span/><span/></aside><section className="stage" onClick={(event) => {
          if (!event.defaultPrevented && event.target instanceof Element && event.target.matches('.stage,.paper-frame,.canvas-paper')) { if (multiplesMode) selectPanel(null); else clearCanvasSelection() }
        }}><div className="paper"><div className="chart-canvas chart-skeleton"><span/><span/><span/><span/></div></div></section></main>}
      {(step === 'chart' || step === 'design') && chartPlugin && <main className={`chart-workspace step-${step}${multiplesMode ? ' has-multiples' : ''}`}>
        {step === 'chart' && (multiplesMode ? <div className="multiples-picker-shell">{modeControls}{graphControls}{activePanel ? <ChartTypePicker sourceSelection onAddSource={() => setShowAddSources(true)} table={chartTable} numericColumns={numericColumns} config={config} onChange={setConfig} onToggleField={toggleYField} onChooseChart={chooseChart}/> : <div className="multiples-instructions"><h2>Соберите композицию</h2><p>Нажмите на свободную ячейку или добавьте график из списка. Для каждого графика можно назначить свои данные и тип.</p><small>Источники доступны всем графикам. Показатели выбираются отдельно для каждой панели. Расположение и общие шкалы настраиваются на этапе оформления.</small></div>}</div> : <ChartTypePicker onAddSource={() => setShowAddSources(true)} header={modeControls} table={chartTable} numericColumns={numericColumns} config={config} onChange={setConfig} onToggleField={toggleYField} onChooseChart={chooseChart}/>)}

        <section className="stage" onClick={(event) => {
          if (!event.defaultPrevented && event.target instanceof Element && event.target.matches('.stage,.paper-frame,.canvas-paper')) { if (multiplesMode) selectPanel(null); else clearCanvasSelection() }
        }}>{step === 'design' && <span className="canvas-size-label" aria-label="Размер холста">{documentConfig.canvasWidth ?? 1000} × {documentConfig.canvasHeight ?? 563} px</span>}<div className="canvas-floating-menu" aria-label="Управление холстом"><button type="button" disabled={canvasZoom <= .5} onClick={() => changeCanvasZoom(canvasZoom - .1)} title="Уменьшить масштаб" aria-label="Уменьшить масштаб" data-tip="Уменьшить"><Minus size={14}/></button><span className="canvas-zoom-value">{zoomPercent}</span><button type="button" disabled={canvasZoom >= 2} onClick={() => changeCanvasZoom(canvasZoom + .1)} title="Увеличить масштаб" aria-label="Увеличить масштаб" data-tip="Увеличить"><Plus size={14}/></button><span className="canvas-action-divider"/><button type="button" disabled={!designPast.length} onClick={undoDesign} title="Отменить (Ctrl/⌘ Z)" aria-label="Отменить" data-tip="Отменить"><RotateCcw size={13}/></button><button type="button" disabled={!designFuture.length} onClick={redoDesign} title="Повторить (Ctrl/⌘ Shift Z)" aria-label="Повторить"><RotateCw size={13}/></button><button type="button" className="clear-selection-button" disabled={!selectedElement && !selectedSeries && !selectedAnnotation && !selectedDecoration && !selectedSettingsSection} onClick={clearCanvasSelection} title="Снять выделение" aria-label="Снять выделение" data-tip="Снять выделение"><CircleX size={13}/></button></div><div className="paper-frame"><div className="paper canvas-paper"><Suspense fallback={<div className="chart-canvas chart-skeleton" aria-busy="true" aria-label="Подготовка графика"><span/><span/><span/><span/></div>}>{multiplesMode && documentConfig.multiples ? <MultiplesCanvas spacingFocus={step === 'design' && !activePanel ? spacingFocus : null} sharedLegendSelected={!activePanel && selectedSettingsSection === 'legend'} onSharedLegendSelect={step === 'design' ? (selected) => {
          if (selected) { selectPanel(null); setSettingsCategory('layout'); setSelectedSettingsSection('legend') }
          else setSelectedSettingsSection((current) => current === 'legend' ? null : current)
        } : undefined} onCanvasResize={step === 'design' ? ({ width, height }) => setDocumentConfig((current) => ({ ...current, canvasPreset: 'custom', canvasWidth: width, canvasHeight: height })) : undefined} onResize={step === 'design' ? (values) => updateMultiples((current) => ({ ...current, ...values })) : undefined} selectedText={!activePanel && (selectedSettingsSection === 'title' || selectedSettingsSection === 'subtitle' || selectedSettingsSection === 'note' || selectedSettingsSection === 'source') ? selectedSettingsSection : null} onTextSelect={(field) => { selectPanel(null); setSettingsCategory('text'); setSelectedSettingsSection(field) }} onTextChange={(values) => setDocumentConfig((current) => ({ ...current, ...values }))} onPanelSizeChange={updatePanelCanvasSize} onObjectLayoutsReady={rememberObjectLayouts} ref={multiplesRef} table={table} config={documentConfig} selected={activePanel ? selectedPanel : null} zoom={canvasZoom} onSelect={selectPanel} onAdd={addPanel} renderPanel={renderCanvas}/> : renderCanvas(config, chartRef, true)}</Suspense></div></div>{step === 'chart' && <div className="chart-preview-actions"><div><small>Выбранный тип</small><strong>{multiplesMode ? `${documentConfig.multiples?.panels.filter(Boolean).length ?? 0} графиков в композиции` : chartPlugin.label}</strong></div><button type="button" className="button primary" disabled={multiplesMode && !documentConfig.multiples?.panels.some(Boolean)} onClick={openDesign}>Настроить оформление<ArrowRight size={15} aria-hidden="true"/></button></div>}</section>

        {step === 'design' && <aside className="settings-panel">{graphControls}<div className="panel-title"><h2>Оформление</h2>{multiplesMode && <p>{activePanel ? `График ${(selectedPanel ?? 0) + 1} · ${config.title}` : 'Вся композиция'}</p>}<ChartTemplates config={config} table={table} seriesNames={chartSeries.map((series) => series.name)} documentConfig={multiplesMode ? documentConfig : undefined} selectedPanel={activePanel ? selectedPanel : null} onApplyDocument={(next) => { clearCanvasSelection(); setDocumentConfig(next) }} onApply={(next) => { clearCanvasSelection(); setConfig(next) }}/></div>{multiplesMode && !activePanel ? <SettingsCategoryTabs key="composition" scopeControls={designScopeControls} composition value={compositionCategory} chartLabel="Композиция" showAxes={false} onChange={setSettingsCategory} onNavigate={clearCanvasSelection}>{(category) => <section className="form-section visual-settings">{(category === 'layout' || category === 'shared') && compositionControls(category)}{category === 'canvas' && <CanvasSettings config={documentConfig} onChange={setDocumentConfig} onSpacingFocus={setSpacingFocus}/>} {category === 'text' && <ChartSettingsPanel category="text" config={documentConfig} plugin={chartPlugin} seriesNames={[]} xKind="other" onChange={setDocumentConfig}/>}</section>}</SettingsCategoryTabs> : <SettingsCategoryTabs key="chart" scopeControls={designScopeControls} value={settingsCategory} chartLabel={chartPlugin.label} showAxes={!isMapChart(config.kind) && config.kind !== 'sankey' && config.kind !== 'treemap' && config.kind !== 'calendar-heatmap' && !isCompositionChart(config.kind)} onChange={setSettingsCategory} onNavigate={() => {
          if (!selectedListedSeries || selectedElement) clearCanvasSelection()
        }}>{(category, searching) => {
          const selectedSankeyNode = config.kind === 'sankey' && selectedElement?.key.startsWith('sankey-node:') && selectedElement.target !== 'value-label' ? selectedElement : null
          const sharesHeatmapColors = category === 'chart' && (config.kind === 'heatmap' || config.kind === 'calendar-heatmap')
            && Boolean(activePanel && documentConfig.multiples?.sharedLegend && sharedHeatmapReference(table, documentConfig.multiples))
          const butterfly = config.kind === 'butterfly'
          const sides = butterfly ? butterflyFields(config) : undefined
          const lineSeriesList = hasSeriesList && lineSeriesSettings
          const chartSelectionActive = category === 'chart' && Boolean(selectedElement || (selectedSeries && !selectedListedSeries))
          return <section className="form-section visual-settings" data-chart-kind={category === 'chart' ? config.kind : undefined} onToggle={(event) => { const opened = event.target as HTMLDetailsElement; if (opened.tagName !== 'DETAILS' || !opened.open || opened.parentElement !== event.currentTarget) return; event.currentTarget.querySelectorAll<HTMLDetailsElement>(':scope > details[open]').forEach((details) => { if (details !== opened) details.open = false }) }}>
          {category === 'canvas' && <CanvasSettings config={config} onChange={setConfig} onSpacingFocus={setSpacingFocus} sizeLocked={multiplesMode} hideMargins={multiplesMode && !documentConfig.multiples?.usePanelMargins} hideLocalLegend={multiplesMode && documentConfig.multiples?.sharedLegend}/>}
          {category === 'axes' && config.kind !== 'dual-axis' && <><NumberFormatSettings config={config} onChange={setConfig}/><NumberAffixSettings config={config} hideXAxis={isDistributionKind(config.kind) || !usesHorizontalAxes(config) && types[config.xField] !== 'number'} onChange={setConfig}/></>}
          {category === 'chart' && chartPlugin.settings.sections.includes('series') && <>
          {selectedElement && config.kind === 'treemap' && <ValueLabelSelectionControls config={config} element={selectedElement} color={selectedElementColor} swatches={pickerSwatches} canPaste={copiedStyle?.kind === 'element'} onCopy={copyElementStyle} onPaste={pasteElementStyle} onChange={updateElement} onClose={() => setSelectedElement(null)} onOpenParent={openParent} onReset={resetElementAppearance} resetLabel={resetElementLabel}/>}
          {selectedElement && config.kind !== 'treemap' && <section className="element-editor"><header><div><span>Выбран элемент</span><strong>{selectedElement.category || selectedElement.label || selectedElement.value}</strong>{!arrowPlot && <ElementSelectionParent element={selectedElement} onOpen={openParent}/>}</div><button type="button" aria-label="Снять выделение элемента" onClick={() => setSelectedElement(null)}>×</button></header><div>{isBarChart(selectionConfig.kind) && !isLollipopChart(selectionConfig.kind) ? <BarSelectionControls config={selectionConfig} element={selectedElement} series={selectedSeries} color={selectedElementColor} onElementChange={updateElement} onSeriesChange={updateSeries}/> : <label>{arrowPlot ? 'Цвет линии' : 'Цвет элемента'}<ColorControl value={selectedElementColor} swatches={pickerSwatches} onChange={(color) => updateElement({ color })}/></label>}{(isAreaChart(selectionConfig.kind) || selectionConfig.kind === 'spline') && <div className="element-note">Цвет элемента применяется к маркеру выбранного значения.</div>}{(selectionConfig.kind === 'line' || selectionConfig.kind === 'step-line') && <><div className="element-note">Настройки применяются к участку линии, ведущему к выбранной точке.</div><label>Толщина участка, px<NumberInput min="0.5" max="12" step="0.5" value={selectedElementStyle?.lineWidth ?? config.seriesStyles[selectedElement.seriesName]?.lineWidth ?? 3} onValueChange={(value) => updateElement({ lineWidth: value })}/></label><label>Тип участка<select value={selectedElementStyle?.lineType ?? config.seriesStyles[selectedElement.seriesName]?.lineType ?? 'solid'} onChange={(event) => updateElement({ lineType: event.target.value as 'solid' | 'dashed' | 'dotted' })}><option value="solid">Сплошной</option><option value="dashed">Пунктирный</option><option value="dotted">Точечный</option></select></label></>}{(isLineLikeChart(selectionConfig.kind) || isScatterChart(config.kind) || isLollipopChart(selectionConfig.kind) || isPairedComparisonChart(config.kind) && !arrowPlot || isDistributionKind(config.kind) && ['boxplot', 'violinplot', 'raincloud', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot'].includes(config.kind) && !selectedElement.key.includes('string:group:')) && <MarkerSettings individual value={{ ...config.seriesStyles[selectedElement.seriesName], ...selectedElementStyle }} lineColor={selectedElementColor} onChange={updateElement} defaultSize={config.seriesStyles[selectedElement.seriesName]?.markerSize ?? (isScatterChart(config.kind) ? config.scatterPointSize ?? 10 : isDistributionKind(config.kind) ? config.distributionPointSize ?? 9 : isLollipopChart(selectionConfig.kind) || isPairedComparisonChart(config.kind) ? 12 : config.kind === 'slope' ? 11 : 8)} defaultVisible={config.seriesStyles[selectedElement.seriesName]?.showMarker ?? config.kind === 'bump'} alwaysVisible={isScatterChart(config.kind) || isDistributionKind(config.kind) || isLollipopChart(selectionConfig.kind) || isPairedComparisonChart(config.kind) || config.kind === 'slope' || config.kind === 'moving-average-scatter'}/>}{config.kind === 'sankey' && selectedElement.key.startsWith('sankey-link:') && <label>Непрозрачность потока, %<NumberInput min="0" max="100" value={Math.round((selectedElementStyle?.fillOpacity ?? config.sankeyLinkOpacity ?? .45) * 100)} onValueChange={(value) => updateElement({ fillOpacity: value / 100 })}/></label>}{!isAreaChart(selectionConfig.kind) && !(config.kind === 'sankey' && selectedElement.key.startsWith('sankey-link:')) && <fieldset><legend>Подпись выбранного элемента</legend>{isMapChart(config.kind) || isBarChart(selectionConfig.kind) ? <ValueLabelFields config={selectionConfig} element={selectedElement} onChange={updateElement}/> : <><SettingsCheckbox isSelected={selectedElementLabelShown} onChange={(showLabel) => updateElement({ showLabel })}>Показывать подпись</SettingsCheckbox><label>Текст подписи{isMapChart(config.kind) || config.kind === 'waffle' || config.kind === 'sankey' ? <textarea rows={3} value={selectedElementStyle?.label ?? ''} onChange={(event) => updateElement({ label: event.target.value || undefined, showLabel: true })} placeholder={selectedElement.label ?? selectedElement.value}/> : <input className="text-input" value={selectedElementStyle?.label ?? ''} onChange={(event) => updateElement({ label: event.target.value, showLabel: true })} placeholder={selectedElement.label ?? selectedElement.value}/>}</label>{(isScatterChart(config.kind) || isDistributionKind(config.kind) || isLineLikeChart(selectionConfig.kind) || isPairedComparisonChart(config.kind)) && <label>Положение<select value={selectedElementLabelPosition} onChange={(event) => updateElement({ labelPosition: event.target.value === 'auto' ? undefined : event.target.value as NonNullable<ChartConfig['elementStyles'][string]['labelPosition']>, showLabel: true })}>{isScatterChart(config.kind) && (config.scatterLabelPosition ?? 'auto') === 'auto' && <option value="auto">Автоматически</option>}<option value="top">Сверху</option><option value="right">Справа</option><option value="bottom">Снизу</option><option value="left">Слева</option></select></label>}<TextStyleEditor label="Стиль этой подписи" value={selectedElementStyle?.valueText ?? config.valueText} customFonts={config.customFonts} onChange={(valueText) => updateElement({ valueText, showLabel: true })} align={!(isScatterChart(config.kind) || isDistributionKind(config.kind))}/></>}</fieldset>}<StyleTransferActions canPaste={copiedStyle?.kind === "element"} onCopy={copyElementStyle} onPaste={pasteElementStyle}/>{resetElementAppearance && <button type="button" className="reset-element" onClick={resetElementAppearance}>{resetElementLabel}</button>}</div></section>}
          {!heatmap && !stream && (hasSeriesList || pieChart) && (!chartSelectionActive || searching) && <details
            className={lineSeriesList ? 'settings-group series-settings line-appearance-settings' : 'settings-group series-settings'}
            open={config.kind !== 'bubble'}
          >
            <summary>{butterfly ? 'Стороны' : lineSeriesList ? 'Линия и маркеры' : config.kind === 'scatter' || config.kind === 'bubble' ? 'Точки' : pieChart ? 'Секторы' : config.kind === 'waffle' ? 'Категории' : 'Ряды данных'}</summary>
            <div>
              {config.kind === 'pie' && <label>Угол начала, °<NumberInput min={0} max={359} value={config.pieStartAngle ?? 0} onValueChange={(pieStartAngle) => setConfig((current) => ({ ...current, pieStartAngle }))}/><small>От верхней точки по часовой стрелке.</small></label>}
              {config.kind === 'donut' && <label>Размер отверстия, %<NumberInput min={10} max={85} value={config.pieInnerRadius ?? 55} onValueChange={(pieInnerRadius) => setConfig((current) => ({ ...current, pieInnerRadius }))}/></label>}
              {sides ? (['left', 'right'] as const).map((side) => {
                const rows = seriesRows.filter(({ name }) => sides[side].includes(name))
                return <fieldset key={side}>
                  <legend>{side === 'left' ? 'Левая сторона' : 'Правая сторона'}</legend>
                  <SeriesOrderList series={rows} selected={selectedElement ? undefined : selectedSeries?.name} onSelect={toggleSeriesRow}
                    onMove={(name, index) => moveSeries(name, chartSeries.findIndex((row) => row.name === rows[index]?.name))} renderDetails={renderSeriesRow}/>
                </fieldset>
              }) : <>
              {chartSeries.length > 1 && <p className="series-order-hint">{pieChart ? 'Стрелки и перетаскивание меняют порядок секторов.' : config.kind === 'waffle' ? 'Стрелки и перетаскивание меняют порядок категорий.' : 'Выберите ряд для оформления. Стрелки и перетаскивание меняют порядок.'}</p>}
              <SeriesOrderList series={seriesRows} selected={selectedElement ? undefined : selectedSeries?.name} onSelect={toggleSeriesRow} onMove={moveSeries} renderDetails={renderSeriesRow}/>
              {config.kind === 'seasonal-line' && !config.colorEncoding && <SeasonalLineOpacity config={config} patch={(values) => setConfig((current) => ({ ...current, ...values }))}/>}
              {scatterSeriesSettings && <ScatterSeriesDefaults config={config} patch={(values) => setConfig((current) => ({ ...current, ...values }))}/>}
              </>}
            </div>
          </details>}
          {!arrowPlot && (!chartSelectionActive || searching) && referenceRows.length > 0 && <details className="settings-group repeated-series-settings" open>
            <summary>Повторяемые ряды</summary>
            <div><SeriesOrderList series={referenceRows} selected={selectedElement ? undefined : selectedSeries?.name} onSelect={toggleSeriesRow} renderDetails={renderSeriesRow}/></div>
          </details>}
          {!arrowPlot && !heatmap && config.kind !== 'calendar-heatmap' && config.kind !== 'dual-axis' && selectedSeries && !selectedElement && !selectedListedSeries && <section className="element-editor series-editor" tabIndex={-1}>
            <header>
              <div><span>Выбран ряд</span><strong>{selectedSeries.name}</strong><small>Нажмите на элемент этого ряда, чтобы настроить его отдельно</small></div>
              <button type="button" aria-label="Снять выделение ряда" onClick={() => setSelectedSeries(null)}>×</button>
            </header>
            <div>{renderSeriesFields(selectedSeries, selectionConfig)}</div>
          </section>}

          </>}
          {category === 'annotations' && chartPlugin.settings.sections.includes('annotations') && <AnnotationSettings canRepeat={!!activePanel} resolvedDecorations={decorationLayouts} pointLabels={isMapChart(config.kind) || config.kind === 'sankey' || isCompositionChart(config.kind) || config.kind === 'treemap' || config.kind === 'heatmap' || config.kind === 'calendar-heatmap' ? [] : getValueLabels()} pickingAnchor={pickingDecorationAnchor} onPickAnchor={(kind) => { setPickingDecorationEndpoint(kind === 'text' ? 'start' : 'end'); setPickingDecorationAnchor((current) => current === kind ? null : kind) }} onConnectText={connectAnnotation} canvasWidth={annotationCanvasWidth} canvasHeight={annotationCanvasHeight} config={config} selectedAnnotation={selectedAnnotation} selectedDecoration={selectedDecoration} tool={annotationTool} insetDateFrequency={chartTable.timeProfiles?.[config.xField]?.frequency} insetAxes={scaleReadout?.scope === scaleReadoutScope ? scaleReadout.value : undefined} inset={canEditInset ? { picking: insetMode === 'range', selected: insetMode === 'selected', onPick: pickInset, onSelect: selectInset } : undefined} onTool={(tool) => { clearCanvasSelection(); setAnnotationTool(tool) }} onPlace={placeAnnotation} onSelect={chooseAnnotation} onChange={setConfig}/>}
          {category === 'chart' && config.kind === 'dual-axis' && <DualAxisAppearanceSettings config={config} series={seriesRows} selected={selectedElement ? undefined : selectedSeries?.name} xKind={types[config.xField] === 'date' ? 'date' : types[config.xField] === 'number' ? 'number' : 'other'} onChange={setConfig} onSelect={(series) => { setSelectedSeries(series); setSelectedElement(null); setSelectedAnnotation(null) }} onClear={clearCanvasSelection} onMove={moveSeries} actions={(name) => <StyleTransferActions canPaste={copiedStyle?.kind === 'series'} onCopy={() => copySeriesStyle(name)} onPaste={() => pasteSeriesStyle(name)}/>}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && !stream && !interval && !lineSeriesList && isLineLikeChart(config.kind) && <LineAppearanceSettings dateAxis={types[config.xField] === 'date'} canRepeat={!!activePanel} config={config} series={chartSeries} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && chartPlugin.settings.features.scatterLayout && <ScatterSettings config={config} table={chartTable} series={chartSeries} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && isMapChart(config.kind) && <MapSettings config={config} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && (heatmap || config.kind === 'calendar-heatmap') && <HeatmapSettings config={config} onChange={setConfig}>
            {heatmap && hasSeriesList && <SeriesOrderList series={seriesRows} selected={selectedElement ? undefined : selectedSeries?.name} onSelect={toggleSeriesRow} showColorMarkers={false}
              onMove={(config.heatmapRowSort ?? 'none') === 'none' ? moveSeries : undefined}/>}
          </HeatmapSettings>}
          {(!chartSelectionActive || searching) && category === 'chart' && config.kind === 'waffle' && <WaffleSettings config={config} valueLabels={getValueLabels()} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && pieChart && <PieSettings config={config} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && config.kind === 'sankey' && <SankeySettings config={config} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && config.kind === 'treemap' && <TreemapSettings config={config} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && chartPlugin.settings.features.distributionLayout && <DistributionSettings config={config} table={chartTable} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && isLollipopChart(config.kind) && <LollipopSettings config={config} seriesNames={chartSeries.map((series) => series.name)} xKind={types[config.xField] === 'date' ? 'date' : types[config.xField] === 'number' ? 'number' : 'other'} onChange={setConfig}/>}
          {(!chartSelectionActive || searching) && category === 'chart' && chartPlugin.settings.features.lineVariant && <LineVariantSettings config={config} series={chartSeries} table={chartTable} xKind={types[config.xField] === 'date' ? 'date' : types[config.xField] === 'number' ? 'number' : 'other'} onChange={setConfig}
            selectedSeriesName={selectedSeries?.name} onSelectSeries={(name) => selectSeriesRow(chartSeries.find((row) => row.name === name) ?? null)} renderStreamRows={hasSeriesList ? (manual) => <SeriesOrderList series={seriesRows} selected={selectedElement ? undefined : selectedSeries?.name}
              onSelect={toggleSeriesRow} onMove={manual ? moveSeries : undefined} renderDetails={renderSeriesRow}/> : undefined}/>}
          {(!chartSelectionActive || searching || selectedSankeyNode) && <ChartSettingsPanel axisScaleReadout={scaleReadout?.scope === scaleReadoutScope ? scaleReadout.value : undefined} sharedHeatmapColors={sharesHeatmapColors} selectedSankeyNode={selectedSankeyNode} table={chartTable} dualAxisTarget={dualAxisTarget} onDualAxisTargetChange={(target) => { setDualAxisTarget(target); setSelectedSettingsSection(null) }} columns={table.columns} directLabelControlsRef={setDirectLabelControlsHost} isPanel={Boolean(activePanel)} category={category} config={config} plugin={chartPlugin} seriesColors={Object.fromEntries(chartSeries.map(({ name, color }) => [name, color]))} seriesNames={config.kind === 'sankey' ? getValueLabels().filter((item) => item.key.startsWith('sankey-node:')).map((item) => item.seriesName) : chartSeries.map((series) => series.name)} xKind={types[config.xField] === 'date' ? 'date' : types[config.xField] === 'number' ? 'number' : 'other'} frequency={table.timeProfiles?.[config.xField]?.frequency} onOpenSeriesColor={hasSeriesColors ? openSeriesColor : undefined} onChange={setConfig}/>}
        </section> }}</SettingsCategoryTabs>}</aside>}
      </main>}
    </div></RichTextSelectionContext>
  )
}

export default App
