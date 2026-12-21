import { sourceFieldLabel } from '../core/dataSources'
import { configuredIntervalGroups } from '../features/chart-types/interval/compiler'
import { seriesColorSourceLabel } from './SeriesColorSettings'
import { activeLineColorDistribution, lineChangeColors, supportsLineColorDistribution } from '../core/lineSeriesColors'
import { barLabelPosition, supportsBarLabelAbsorption } from '../core/chartLabels'
import { BarLabelPositionOptions } from './ValueLabelSelectionControls'
import { PlaceholderTextarea } from './PlaceholderTextarea'
import { chartTextPlaceholders } from '../core/textPlaceholders'
import { StrokeStylePicker } from './StrokeStylePicker'
import type { AxisScaleReadout } from '../features/chart-renderer/echarts/axisScaleReadout'
import { butterflyFields } from '../features/chart-types/butterfly/compiler'
import { MarimekkoLayoutSettings } from './MarimekkoSettings'
import { SankeyColorSettings } from './SankeySettings'
import { TreemapColorSettings } from './TreemapSettings'
import { compileNativeTreemapScene } from '../features/chart-types/treemap/compiler'
import { clearSankeyColors } from '../features/chart-types/sankey/model'
import { setWaterfallRoleColor } from '../features/editor/model/waterfallAppearance'
import { WaterfallConnectorSettings } from './WaterfallConnectorSettings'
import { PercentControl } from './PercentControl'
import { WaterfallDataSettings, WaterfallTotalFields } from './WaterfallDataSettings'
import { PointLabelSettings } from './PointLabelSettings'
import { DistributionCategoryLabels, DistributionColorFields, usesDistributionSettingsGroups } from './DistributionSettings'
import { IntervalBoundaryLegendFields, IntervalColorFields, IntervalLabelFields } from './IntervalSettings'
import { isNativeIntervalKind } from '../features/chart-types/interval/compiler'
import { AreaMissingField, PairedComparisonColorFields, PairedComparisonLabelFields, SeasonalColorFields } from './LineVariantSettings'
import { RichTextSelectionContext } from './RichTextSelectionContext'
import { BarLayoutSettings } from './BarLayoutSettings'
import { dualAxisLayerConfig, dualAxisSettings, dualAxisSide } from '../features/chart-types/dual-axis/config'
import { DualAxisAxesSettings, DualAxisLegendSettings, type DualAxisTarget } from './DualAxisSettings'
import { isMapChart, isTileMapChart } from '../features/chart-types/map/catalog'
import { editableMapColorConfig } from '../features/chart-types/map/compiler'
import { heatmapAxisLineDefaults, heatmapGridDefaults, isCompositionChart, isScatterChart, isBarChart, isLollipopChart, isPairedComparisonChart, isLineLikeChart, isStackedBarChart, isMarimekkoChart, isAbsoluteMarimekko, isAreaChart, supportsValueLabelsAboveGrid, } from '../core/chartKinds'
import { getSeriesColor, seriesColorOverride, seriesPalette } from '../core/seriesColor'
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Tabs } from '@heroui/react'
import type { ChartConfig, ChartElementSelection, ChartPlugin, ChartSettingsCapabilities, ChartTextStyle, DataTable, TimeFrequency } from '../core/types'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { TextStyleEditor } from './TextStyleEditor'
import { CalendarLabelFields, HeatmapColorFields } from './HeatmapSettings'
import { MapLabelFields } from './MapSettings'
import { ColorEncodingMode, ColorEncodingSettings } from './ColorEncodingSettings'
import { PalettePresets } from './PalettePresets'
import { isNativeBarKind } from '../features/chart-types/bar/compiler'
import { isNativeLineKind } from '../features/chart-types/line/compiler'
import { ColorControl } from './PickerControls'
import { AxisLabelLayoutFields, AxisScaleFields, DateAxisLabelFields } from './AxisScaleSettings'
import { LegendAppearanceFields } from './LegendAppearanceFields'
import { BubbleSizeLegendSettings } from './BubbleSizeLegendSettings'
import { ScatterColorField } from './ScatterSettings'
import { SettingsCheckbox } from './SettingsCheckbox'
import { SettingHelp, SettingLabel } from './SettingHelp'
import { LegendSeriesRow } from './LegendSeriesRow'
import { textFonts } from '../core/textFonts'
import { contrastText } from '../core/color'
import { applyChartTextStyle, canvasThemeColors, updateChartTextStyle, updateChartTextContent } from '../core/chartTextStyle'
import { capturePalette, restorePalette, mixColor, randomPalette, gradientPalette, DEFAULT_GRADIENT_COLORS as defaultGradientColors } from '../core/colorPalettes'
import { colorCategoriesWithPalette, defaultColorThresholds, defaultLineColorThresholds, intervalPalette } from '../core/colorEncoding'
import { DEFAULT_COMPOSITION_SPACING } from '../entities/chart/model/defaults'
import { SEASONAL_OTHERS_LEGEND_ITEM_ID, SEASONAL_OTHERS_LEGEND_LABEL } from '../core/legend'
import type { SettingsCategory } from './SettingsCategoryTabs'

interface Props {
  isPanel?: boolean
  sharedHeatmapColors?: boolean
  selectedSankeyNode?: ChartElementSelection | null
  category: SettingsCategory
  config: ChartConfig
  plugin: ChartPlugin
  table?: DataTable
  columns?: string[]
  seriesColors?: Record<string, string>
  seriesNames: string[]
  xKind: 'date' | 'number' | 'other'
  dualAxisTarget?: DualAxisTarget
  onDualAxisTargetChange?(target: DualAxisTarget): void
  axisScaleReadout?: AxisScaleReadout
  frequency?: TimeFrequency
  onChange(config: ChartConfig): void
  onOpenSeriesColor?(name: string): void
  directLabelControlsRef?(host: HTMLDivElement | null): void
}

type Section = ChartSettingsCapabilities['sections'][number]
type TextStyleKey = 'titleText' | 'subtitleText' | 'axisTitleText' | 'axisLabelText' | 'legendText' | 'valueText' | 'noteText' | 'sourceText' | 'xAxisTitleText' | 'yAxisTitleText' | 'xAxisLabelText' | 'yAxisLabelText'
const fontWeight = (name: string) => /thin/i.test(name) ? 100 : /extra.?light/i.test(name) ? 200 : /light/i.test(name) ? 300 : /medium/i.test(name) ? 500 : /semi.?bold/i.test(name) ? 600 : /extra.?bold/i.test(name) ? 800 : /black|heavy/i.test(name) ? 900 : /bold/i.test(name) ? 700 : 400
const fontFamilyName = (fileName: string) => fileName.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/(thin|extra.?light|light|regular|normal|medium|semi.?bold|extra.?bold|bold|black|heavy|italic|oblique)/ig, '').replace(/[-_]+/g, ' ').replace(/["'\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)
const monochromePalette = (base: string, steps: number) => steps === 1 ? [base] : gradientPalette([mixColor(base, '#000000', .42), base, mixColor(base, '#ffffff', .7)], steps)
const defaultText = (size: number, weight = 400, color = '#2b2b2b'): ChartTextStyle => ({ fontFamily: 'Onest, sans-serif', size, color, weight, italic: false, lineHeight: 120, align: 'left' })

function SeriesLegendItemSettings({ name, displayName, color, config, onChange }: { name: string; displayName: string; color: string; config: ChartConfig; onChange(values: Partial<ChartConfig['seriesStyles'][string]>): void }) {
  const style = config.seriesStyles[name]
  const visible = style?.showLegendItem ?? true
  return <LegendSeriesRow name={displayName} color={color} label={style?.legendLabel?.trim() || displayName} visible={visible} onVisibleChange={(showLegendItem) => onChange({ showLegendItem })}>
    <label>Подпись<input className="text-input" value={style?.legendLabel ?? ''} placeholder={displayName} onChange={(event) => onChange({ legendLabel: event.target.value })}/></label>
  </LegendSeriesRow>
}

function SeriesDirectLabelSettings({ name, displayName, color, config, defaultVisible = true, onChange }: { name: string; displayName: string; color: string; config: ChartConfig; defaultVisible?: boolean; onChange(values: Partial<ChartConfig['seriesStyles'][string]>): void }) {
  const style = config.seriesStyles[name]
  const visible = style?.showDirectLabel ?? defaultVisible
  const lineMode = style?.showLegendLine == null ? 'auto' : style.showLegendLine ? 'on' : 'off'
  return <LegendSeriesRow name={displayName} color={color} visible={visible} onVisibleChange={(showDirectLabel) => onChange({ showDirectLabel })}>
    <label>Подпись<input className="text-input" value={style?.legendLabel ?? ''} placeholder={displayName} onChange={(event) => onChange({ legendLabel: event.target.value })}/></label>
    <label>Примечание<textarea rows={2} value={style?.legendNote ?? ''} placeholder="Необязательное примечание · Enter для переноса" onChange={(event) => onChange({ legendNote: event.target.value })}/></label>
    <TextStyleEditor label="Индивидуальный стиль" value={style?.directLabelText ?? config.directLabelText ?? config.legendText} customFonts={config.customFonts} onChange={(directLabelText) => onChange({ directLabelText })}/>
    {style?.directLabelText && <button type="button" className="reset-element compact" onClick={() => onChange({ directLabelText: undefined })}>Использовать общий стиль</button>}
    {config.kind !== 'stream-graph' && <label>Выноска<select value={lineMode} onChange={(event) => onChange({ showLegendLine: event.target.value === 'auto' ? undefined : event.target.value === 'on' })}><option value="auto">Общая настройка</option><option value="on">Всегда</option><option value="off">Выключена</option></select></label>}
  </LegendSeriesRow>
}

export function ChartSettingsPanel({ axisScaleReadout, isPanel = false, sharedHeatmapColors = false, selectedSankeyNode, category, config: sourceConfig, plugin, seriesNames, seriesColors, table, columns = [], xKind, frequency, dualAxisTarget, onDualAxisTargetChange, onChange, onOpenSeriesColor, directLabelControlsRef }: Props) {
  const config = useMemo(() => category === 'chart' && isMapChart(sourceConfig.kind) ? editableMapColorConfig(sourceConfig) : sourceConfig, [category, sourceConfig])
  const richSelection = useContext(RichTextSelectionContext)?.selection
  const selectedFragment = (key: TextStyleKey) => richSelection && richSelection.field.replace(/^composition-/, '') === key.replace(/Text$/, '') ? richSelection : null
  const textStyle = (key: 'titleText' | 'subtitleText' | 'noteText' | 'sourceText') => { const selected = selectedFragment(key); return selected ? { ...selected.style, align: config[key].align, lineHeight: config[key].lineHeight } : config[key] }
  const [localDualAxisTarget, setLocalDualAxisTarget] = useState<DualAxisTarget>('common')
  const axisTarget = dualAxisTarget ?? localDualAxisTarget
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const updateText = (key: TextStyleKey, value: ChartTextStyle) => {
    const selected = selectedFragment(key)
    if (!selected) return onChange(updateChartTextStyle(config, key, value))
    const block = { align: config[key]?.align, lineHeight: config[key]?.lineHeight }
    const before = { ...selected.style, ...block }
    const changes = Object.fromEntries(Object.entries(value).filter(([name, next]) => next !== before[name as keyof ChartTextStyle])) as Partial<ChartTextStyle>
    const { align, lineHeight, ...fragment } = changes
    if (Object.keys(fragment).length) selected.apply(fragment)
    if (align !== undefined || lineHeight !== undefined) onChange(updateChartTextStyle(config, key, { ...(align !== undefined ? { align } : {}), ...(lineHeight !== undefined ? { lineHeight } : {}) }))
  }
  const updateAllText = (values: Partial<ChartTextStyle>) => onChange(applyChartTextStyle(config, values))
  const legendMode = config.showDirectLabels && plugin.settings.features.directLabels ? 'direct' : config.showLegend ? 'standard' : 'none'
  const pickerSwatches = config.palette?.length ? config.palette : [config.color]
  const distribution = plugin.settings.features.distributionLayout
  const groupedDistribution = usesDistributionSettingsGroups(config.kind)
  const distributionColorByCategory = distribution && config.distributionGroupField && (config.distributionLayoutMode ?? 'measures') === 'measures'
  const dualBars = config.kind === 'dual-axis' && (dualAxisSettings(config).left.type === 'bar' || dualAxisSettings(config).right.type === 'bar')
  const areaLayout = plugin.settings.features.areaLayout
  const stream = config.kind === 'stream-graph'
  const butterfly = config.kind === 'butterfly'
  const marimekko = isMarimekkoChart(config.kind)
  const butterflySides = butterfly ? butterflyFields(config) : undefined
  const barChart = plugin.settings.features.barLayout && !butterfly || dualBars
  const pairedComparison = isPairedComparisonChart(config.kind)
  const interval = isNativeIntervalKind(config.kind)
  const lollipop = isLollipopChart(config.kind)
  const pointLayout = lollipop || config.kind === 'dot-plot'
  const horizontalComparison = (config.dumbbellOrientation ?? 'horizontal') === 'horizontal'
  const horizontalBar = config.kind !== 'dual-axis' && (plugin.category === 'bar-horizontal' || (barChart && config.barOrientation === 'horizontal') || (distribution && (config.distributionOrientation ?? 'horizontal') === 'horizontal'))
  const verticalCategoryAxis = horizontalBar || config.kind === 'heatmap'
  const categoryAxisHeading = horizontalBar ? 'Вертикальная ось категорий' : 'Ось X'
  const valueAxisHeading = horizontalBar ? 'Горизонтальная ось значений' : 'Ось Y'
  const butterflyLayoutControl = <label>Положение категорий<select value={config.butterflyCategoryPosition ?? 'center'} onChange={(event) => {
    const butterflyCategoryPosition = event.target.value as NonNullable<ChartConfig['butterflyCategoryPosition']>
    patch({ butterflyCategoryPosition, ...(butterflyCategoryPosition === 'center' ? {} : { yAxisPosition: butterflyCategoryPosition }) })
  }}><option value="center">По центру, между сторонами</option><option value="left">Слева от графика</option><option value="right">Справа от графика</option></select></label>
  const scatter = isScatterChart(config.kind)
  const histogram = config.kind === 'histogram'
  const labelsShown = interval ? (config.intervalShowBoundValues ?? config.showValues) || config.kind === 'confidence-line' && (config.intervalShowMainValues ?? config.showValues) : scatter ? config.scatterShowLabels ?? config.showValues : histogram ? (config.distributionHistogramLabels ?? 'none') !== 'none' : distribution ? config.distributionShowLabels ?? false : config.showValues
  const colorDistribution = activeLineColorDistribution(config)
  const canDistributeLineColors = supportsLineColorDistribution(config.kind)
  const slope = config.kind === 'slope'
  const bump = config.kind === 'bump'
  const slopeStartShown = config.slopeShowStartValue ?? config.slopeShowValues ?? true
  const slopeEndShown = config.slopeShowEndValue ?? config.slopeShowValues ?? true
  const resetSlopeChange = () => patch({ slopeShowChange: false, slopeChangeFormat: 'absolute', slopeChangePosition: 'middle', slopeChangePercentDecimals: 0 })
  const setLegendMode = (mode: 'none' | 'standard' | 'direct') => patch({
    showLegend: mode === 'standard', showDirectLabels: mode === 'direct',
    ...(mode === 'direct' && (config.kind === 'butterfly' || config.kind === 'dumbbell' || config.kind === 'dot-plot') ? { showDirectLabelLines: true } : {}),
  })
  const directAbovePoints = horizontalComparison && (config.kind === 'dumbbell' || config.kind === 'dot-plot')
  const directAbove = horizontalBar || config.kind === 'butterfly' || directAbovePoints
  const legendTabs = [['none', 'Без легенды'], ['standard', 'Обычная'], ...(!plugin.settings.features.directLabels ? [] : [['direct', config.kind === 'stream-graph' ? 'Внутри областей' : directAbovePoints ? 'Над точками' : directAbove ? 'Над рядами' : config.yAxisPosition === 'right' ? 'Слева у рядов' : 'Справа у рядов']])] as const
  const updateSeriesSettings = (name: string, values: Partial<ChartConfig['seriesStyles'][string]>) => patch({ seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], ...values } } })
  const updateLegendItem = (id: string, values: NonNullable<ChartConfig['legendItemOverrides']>[string]) => patch({ legendItemOverrides: { ...config.legendItemOverrides, [id]: { ...config.legendItemOverrides?.[id], ...values } } })
  const seasonalAccents = new Set(config.seasonalAccentYears ?? [])
  const standardSeriesNames = config.kind === 'seasonal-line'
    ? [...seriesNames.filter((name) => seasonalAccents.has(name)), ...seriesNames.filter((name) => !seasonalAccents.has(name) && (colorDistribution || seriesColorOverride(config, name) != null))]
    : seriesNames
  const seasonalOthers = config.kind === 'seasonal-line' && !colorDistribution && seriesNames.some((name) => !seasonalAccents.has(name) && seriesColorOverride(config, name) == null)
  useEffect(() => { config.customFonts?.forEach(({ name, dataUrl, weight = 400, style = 'normal' }) => { if (!document.fonts.check(`${style} ${weight} 12px "${name}"`)) new FontFace(name, `url(${dataUrl})`, { weight: String(weight), style }).load().then((font) => document.fonts.add(font)).catch(() => undefined) }) }, [config.customFonts])
  useEffect(() => { if (!plugin.settings.features.directLabels && config.showDirectLabels) onChange({ ...config, showDirectLabels: false, ...(config.kind === 'dual-axis' || config.kind === 'bar' || config.kind === 'horizontal-bar' ? { showLegend: true } : {}) }) }, [config, onChange, plugin.settings.features.directLabels])
  const addFonts = async (files: FileList | null) => {
    const loaded = await Promise.all([...files ?? []].filter((file) => file.size <= 5 * 1024 * 1024).map((file) => new Promise<NonNullable<ChartConfig['customFonts']>[number] | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = async () => {
        const dataUrl = String(reader.result), name = fontFamilyName(file.name) || 'Свой шрифт', weight = fontWeight(file.name), style = /italic|oblique/i.test(file.name) ? 'italic' as const : 'normal' as const
        try { document.fonts.add(await new FontFace(name, `url(${dataUrl})`, { weight: String(weight), style }).load()); resolve({ name, dataUrl, fileName: file.name, weight, style }) } catch { resolve(null) }
      }
      reader.onerror = () => resolve(null); reader.readAsDataURL(file)
    })))
    const faces = loaded.filter((face): face is NonNullable<typeof face> => Boolean(face))
    if (faces.length) patch({ customFonts: [...(config.customFonts ?? []).filter((old) => !faces.some((face) => face.fileName === old.fileName)), ...faces] })
  }
  const updateFontFace = (index: number, values: Partial<NonNullable<ChartConfig['customFonts']>[number]>) => patch({ customFonts: config.customFonts?.map((face, current) => current === index ? { ...face, ...values } : face) })
  const palettePress = useRef<{ item: HTMLElement; index: number; pointerId: number; x: number; y: number } | null>(null)
  const [paletteDrag, setPaletteDrag] = useState<{ from: number; to: number } | null>(null)
  const encoding = config.colorEncoding
  const palettePatch = (colors: string[]): Partial<ChartConfig> => encoding && encoding.mode !== 'single' ? {
    palette: colors, color: colors[0],
    ...(encoding.mode === 'categories' && { colorEncoding: { ...encoding, categories: colorCategoriesWithPalette(config, colors) } }),
  } : ({
    palette: colors,
    color: colors[0],
    seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([name, style]) => [
      name, style.linkedPaletteColor ? { ...style, color: undefined, linkedPaletteColor: undefined } : style,
    ])),
    ...(config.kind === 'sankey' ? {
      sankeyUniformLinkColor: config.sankeyUniformLinkColor ?? config.color,
      elementStyles: clearSankeyColors(config, 'node'),
    } : {}),
  })
  const paletteColors = seriesPalette(config)
  const originalPalette = config.paletteOriginal
  const selectPalette = (name: string, colors: string[]) =>
    patch({ paletteName: name, paletteReversed: false, paletteOriginal: undefined, ...palettePatch(colors) })
  const editPalette = (colors: string[]) =>
    patch({ paletteName: 'custom', paletteReversed: false, paletteOriginal: capturePalette(config, paletteColors), ...palettePatch(colors) })
  const treemapNodes = useMemo(() => category === 'chart' && config.kind === 'treemap' && table
    ? compileNativeTreemapScene(table, config).plot.nodes : undefined, [category, config, table])
  const binCount = category === 'chart' && encoding?.mode === 'bins' && table
    ? (encoding.thresholds?.length ? encoding.thresholds.length + 1 : (encoding.numericScale ?? encoding.mapScale)?.count ?? 1 + (isNativeLineKind(config.kind)
      ? defaultLineColorThresholds(table, config, encoding.field)
      : defaultColorThresholds(table, encoding.field ?? config.yField)).length)
    : undefined
  const shadeCount = binCount ?? Math.max(1, treemapNodes?.length ?? seriesNames.length)
  const previewPalette = (colors: readonly string[]) => binCount ? intervalPalette(colors, binCount) : colors
  const applyMonochrome = (base = config.paletteBaseColor ?? '#596273', steps = config.paletteMonoSteps ?? config.palette?.length ?? shadeCount, editing = true) => {
    const palette = monochromePalette(base, steps)
    const reversed = editing && Boolean(config.paletteReversed)
    const colors = reversed ? palette.toReversed() : palette
    patch({ paletteName: 'mono', paletteMonoSteps: colors.length, paletteReversed: reversed, paletteBaseColor: base, paletteOriginal: editing ? capturePalette(config, paletteColors) : undefined, ...palettePatch(colors) })
  }
  const applyGradient = (anchors = config.paletteGradientColors ?? defaultGradientColors, steps = config.paletteGradientSteps ?? config.palette?.length ?? shadeCount, editing = true) => {
    const colors = gradientPalette(anchors, steps)
    patch({ paletteName: 'diverging', paletteReversed: false, paletteGradientSteps: colors.length, paletteGradientColors: anchors, paletteOriginal: editing ? capturePalette(config, paletteColors) : undefined, ...palettePatch(colors) })
  }
  const updateGradientColor = (index: number, color: string) => {
    const anchors = [...(config.paletteGradientColors ?? defaultGradientColors)] as NonNullable<ChartConfig['paletteGradientColors']>
    anchors[index] = color
    applyGradient(anchors)
  }
  const maxShadeCount = Math.max(24, shadeCount, paletteColors.length)
  const movePaletteColor = (from: number, to: number) => {
    if (from === to || to < 0 || to >= paletteColors.length) return
    const colors = [...paletteColors]
    colors.splice(to, 0, colors.splice(from, 1)[0])
    editPalette(colors)
  }
  const paletteIndexAtPointer = (event: PointerEvent<HTMLDivElement>) => {
    const item = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-palette-index]')
    return item && event.currentTarget.contains(item) ? Number(item.dataset.paletteIndex) : undefined
  }
  const clearPalettePress = () => {
    palettePress.current = null
    setPaletteDrag(null)
  }
  const reversePalette = () => {
    if (config.paletteName === 'diverging') applyGradient((config.paletteGradientColors ?? defaultGradientColors).toReversed() as NonNullable<ChartConfig['paletteGradientColors']>)
    else patch({ paletteReversed: !config.paletteReversed, paletteOriginal: capturePalette(config, paletteColors), ...palettePatch(paletteColors.toReversed()) })
  }
  const resetSection = (section: 'grid' | 'headings' | 'axes' | 'legend' | 'values' | 'credits') => {
    const dark = contrastText(config.canvasBackground ?? '#ffffff', 4.5) === '#ffffff' ? canvasThemeColors.dark : undefined
    const text = (size: number, weight?: number, color?: string) => defaultText(size, weight, dark ? color === '#666666' ? dark.muted : dark.text : color)
    if (section === 'grid') patch({ ...(config.kind === 'heatmap' ? heatmapGridDefaults : { showHorizontalGrid: true, showVerticalGrid: false }), gridColor: dark?.grid ?? '#d9d7df', gridWidth: 1, gridType: 'solid', showZeroLine: false, zeroLineColor: '#8a8791', zeroLineWidth: 1, zeroLineType: 'solid' })
    if (section === 'headings') patch({ showTitle: true, showSubtitle: true, titleText: text(isPanel ? 20 : 42, 700), subtitleText: text(isPanel ? 14 : 25, 400, '#666666'), titleHtml: undefined, subtitleHtml: undefined })
    if (section === 'axes') patch({ xAxisPosition: 'bottom', yAxisPosition: 'left', categoryAxisLabelAlignment: 'plot', valueAxisLabelPlacement: 'outside', showXAxisTitle: false, showYAxisTitle: false, showXAxisLabels: true, showYAxisLabels: true, ...(config.kind === 'heatmap' ? heatmapAxisLineDefaults : { showXAxisLine: true, showYAxisLine: false, showXTicks: true, showYTicks: false }), tickLength: DEFAULT_COMPOSITION_SPACING.tickLength, axisLineColor: dark?.axis ?? '#55515e', axisLineWidth: 1, axisLineType: 'solid', xAxisTitleGap: DEFAULT_COMPOSITION_SPACING.xAxisLabelTitle, yAxisTitleGap: DEFAULT_COMPOSITION_SPACING.yAxisLabelTitle, xAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel, yAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel, yAxisScaleType: 'linear', xAxisTitleText: text(20, 600), yAxisTitleText: text(20, 600), xAxisLabelText: text(18, 400, '#555555'), yAxisLabelText: text(18, 400, '#555555') })
    if (section === 'legend') patch({ directLabelWrap: undefined, directLabelMaxWidth: undefined, directLabelPositions: undefined, showLegend: config.kind === 'dual-axis', ...(config.kind === 'dual-axis' ? { dualAxis: { ...dualAxisSettings(config), legendLayout: 'split' as const, legendLabels: 'groups' as const, legendSideLabels: true } } : {}), showDirectLabels: false, ...(config.kind === 'bump' ? { bumpShowStartLabels: false } : {}), legendPosition: 'top', legendLabelColorByCategory: false, legendText: text(19), directLabelText: text(19, 600), directLabelGap: DEFAULT_COMPOSITION_SPACING.directLabelPlot, showDirectLabelLines: false, directLabelLineWidth: 1, directLabelLineType: 'solid', legendItemOverrides: undefined, seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([name, style]) => { const { legendLabel: _label, showLegendItem: _legend, legendNote: _note, showDirectLabel: _show, directLabelText: _text, showLegendLine: _line, ...rest } = style; return [name, rest] })) })
    if (section === 'values') patch({ showValues: false, ...(interval ? { intervalShowMainValues: undefined, intervalShowBoundValues: undefined } : {}), ...(pairedComparison ? { dumbbellShowStartValue: undefined, dumbbellShowEndValue: undefined, dumbbellShowDifference: false, dumbbellDifferenceFormat: 'absolute' as const, dumbbellDifferencePosition: 'middle' as const, dumbbellPercentDecimals: 0 } : {}), valueLabelMode: undefined, valueLabelCount: undefined, valueLabelEnds: undefined, showValueLabelMarkers: undefined, valueLabelColorBySeries: undefined, showStackTotals: false, scatterShowLabels: false, scatterLabelField: '', scatterLabelPosition: 'auto', distributionShowLabels: false, distributionLabelField: '', distributionLabelPosition: undefined, distributionHistogramLabels: 'none', slopeShowValues: false, ...(config.kind === 'slope' ? { slopeShowStartValue: undefined, slopeShowEndValue: undefined, slopeShowSeriesNames: true, slopeShowChange: false, slopeChangeFormat: 'absolute' as const, slopeChangePosition: 'middle' as const, slopeChangePercentDecimals: 0 } : {}), valueText: text(17, 600), valueLabelPosition: 'auto', valueLabelAutoContrast: true, valueLabelHideOverlap: true, barValueLabelAbsorption: false, barValueLabelInsidePosition: 'end', barValueLabelOutsidePosition: 'end', barValueLabelAbsorptionPadding: 10, waterfallLabelContent: 'change', waterfallSignMode: 'negative-only', waterfallPositivePrefix: '', waterfallNegativePrefix: '', waterfallShowTotalValue: true, waterfallLabelGap: 6, treemapShowGroupValues: false, treemapShowLeafValues: false, treemapGroupText: text(16, 700), treemapLeafText: text(14, 400) })
    if (section === 'credits') patch({ showNote: true, showSource: true, noteText: text(isPanel ? 12 : 18, 400, '#666666'), sourceText: text(isPanel ? 12 : 18, 400, '#666666'), noteHtml: undefined, sourceHtml: undefined })
  }

  const zeroLineScale = config.kind === 'dual-axis' ? dualAxisLayerConfig(config, dualAxisSettings(config).gridSide) : config
  const zeroLineDisabled = zeroLineScale.yAxisScaleType === 'log'
  const zeroLineAvailable = config.kind === 'dual-axis' || scatter || isLineLikeChart(config.kind) && !slope && !bump
    || isNativeBarKind(config.kind)

  const map = isMapChart(config.kind)
  const calendar = config.kind === 'calendar-heatmap'
  const nativeBar = isNativeBarKind(config.kind)
  const waterfall = config.kind === 'waterfall'
  const stackedBar = nativeBar && isStackedBarChart(config.kind)
  const absoluteMarimekko = isAbsoluteMarimekko(config)
  const supportsStackTotals = config.kind === 'stacked-bar' || config.kind === 'horizontal-stacked-bar' || absoluteMarimekko || butterfly
  const butterflySingleSide = Boolean(butterflySides && (butterflySides.left.length === 1 || butterflySides.right.length === 1))
  const barLabelAbsorption = supportsBarLabelAbsorption(config.kind) || butterflySingleSide
  const barLabels = nativeBar || marimekko || butterfly || dualBars
  const barLabelsInsideOnly = isStackedBarChart(config.kind) && (!butterfly || !butterflySingleSide)
  const mixedButterflySides = butterflySingleSide && butterflySides && (butterflySides.left.length > 1 || butterflySides.right.length > 1)
  const stackTotalsShown = (stackedBar || absoluteMarimekko) && supportsStackTotals && config.showStackTotals
  const valueTextEditor = <TextStyleEditor label="Стиль подписей" value={config.valueText} customFonts={config.customFonts} onChange={(value) => updateText('valueText', value)}/>
  const usesColorScale = map || calendar || config.kind === 'heatmap'
  const canHideOverlappingLabels = !scatter && !usesColorScale
    && (!distribution || ['boxplot', 'violinplot', 'raincloud', 'strip-plot', 'jitter-plot', 'counts-plot'].includes(config.kind))
  const mapNamesShown = map && (config.mapShowNames ?? isTileMapChart(config.kind))

  const othersLegendItem = config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]
  const seriesDisplayName = (name: string) => table && !isCompositionChart(config.kind) ? sourceFieldLabel(table, name) : name
  const seriesColor = (name: string) => seriesColors?.[name] ?? getSeriesColor(config, name, seriesNames.indexOf(name))
  const standardLegendOptions = <div className="legend-options">
    {config.kind === 'dual-axis' && <DualAxisLegendSettings config={config} onChange={onChange}/>}
    <LegendAppearanceFields value={config} sidePositions={config.kind !== 'dual-axis'} onChange={patch}/>
    <TextStyleEditor label="Текст легенды" value={config.legendText} customFonts={config.customFonts} onChange={(value) => updateText('legendText', value)}/>
    <div className="series-label-list">
      <span>Элементы легенды</span>
      {standardSeriesNames.map((name) => <SeriesLegendItemSettings name={name} displayName={seriesDisplayName(name)} color={seriesColor(name)} config={config} onChange={(values) => updateSeriesSettings(name, values)} key={name}/>)}
      {seasonalOthers && <LegendSeriesRow name={SEASONAL_OTHERS_LEGEND_LABEL} color={config.seasonalMutedColor ?? '#d9d7df'} label={othersLegendItem?.label?.trim() || SEASONAL_OTHERS_LEGEND_LABEL}
        visible={othersLegendItem?.visible ?? true} onVisibleChange={(visible) => updateLegendItem(SEASONAL_OTHERS_LEGEND_ITEM_ID, { visible })}>
        <label>Подпись<input className="text-input" value={othersLegendItem?.label ?? ''} placeholder={SEASONAL_OTHERS_LEGEND_LABEL}
          onChange={(event) => updateLegendItem(SEASONAL_OTHERS_LEGEND_ITEM_ID, { label: event.target.value })}/></label>
      </LegendSeriesRow>}
    </div>
  </div>

  const horizontalAxisPosition = <label>Положение {horizontalBar ? 'горизонтальной оси значений' : 'оси X'}<select value={config.xAxisPosition} onChange={(event) => patch({ xAxisPosition: event.target.value as ChartConfig['xAxisPosition'] })}><option value="bottom">Снизу</option><option value="top">Сверху</option></select></label>
  const verticalAxisPosition = !butterfly && <label>Положение {horizontalBar ? 'вертикальной оси категорий' : 'оси Y'}<select value={config.yAxisPosition} onChange={(event) => patch({ yAxisPosition: event.target.value as ChartConfig['yAxisPosition'] })}><option value="left">Слева</option><option value="right">Справа</option></select></label>

  const categoryAxisAlignment = verticalCategoryAxis && <label>Выравнивание категорий<select value={config.categoryAxisLabelAlignment ?? 'plot'} onChange={(event) => patch({ categoryAxisLabelAlignment: event.target.value as ChartConfig['categoryAxisLabelAlignment'] })}><option value="plot">По {config.yAxisPosition === 'left' ? 'правому' : 'левому'} краю — у графика</option><option value="outer">По {config.yAxisPosition === 'left' ? 'левому' : 'правому'} краю — по общей линии</option></select></label>

  const sections: Record<Exclude<Section, 'series' | 'annotations'>, React.ReactNode> = {
    grid: <details className="settings-group grid-settings" key="grid"><summary>Линии сетки</summary><div>
      <SettingsCheckbox isDisabled={config.kind === 'dual-axis' && dualAxisSettings(config).tickAlignment === 'independent'} isSelected={config.kind === 'dual-axis' && dualAxisSettings(config).tickAlignment === 'independent' ? false : config.showHorizontalGrid} onChange={(showHorizontalGrid) => patch({ showHorizontalGrid })}>Горизонтальные линии</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showVerticalGrid} onChange={(showVerticalGrid) => patch({ showVerticalGrid })}>Вертикальные линии</SettingsCheckbox>
      <StrokeStylePicker label="Тип линии" value={config.gridType} onChange={(gridType) => patch({ gridType })}/>
      <div className="stroke-style-row">
        <label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.gridWidth} onValueChange={(gridWidth) => patch({ gridWidth })}/></label>
        <label>Цвет<ColorControl value={config.gridColor} swatches={pickerSwatches} onChange={(gridColor) => patch({ gridColor })}/></label>
      </div>
      {zeroLineAvailable && <>
        <div className="settings-divider"/>
        <SettingsCheckbox ariaLabel="Выделить нулевую линию" isDisabled={zeroLineDisabled} isSelected={config.showZeroLine ?? false} onChange={(showZeroLine) => patch({ showZeroLine })}><SettingLabel clip="zero-line" text={config.kind === 'dual-axis' ? 'Подчёркивает ноль на шкале, по которой строится сетка.' : 'Подчёркивает ноль на оси, чтобы было видно, где положительные значения сменяются отрицательными.'}>Выделить нулевую линию</SettingLabel></SettingsCheckbox>
        {config.showZeroLine && !zeroLineDisabled && <>
          <StrokeStylePicker label="Тип нулевой линии" value={config.zeroLineType ?? 'solid'} onChange={(zeroLineType) => patch({ zeroLineType })}/>
          <div className="stroke-style-row zero-line-fields">
            <label>Толщина нулевой линии, px<OptionalNumberInput min={0.5} value={config.zeroLineWidth ?? 1} onValueChange={(value) => patch({ zeroLineWidth: value ?? 1 })}/></label>
            <label>Цвет нулевой линии<ColorControl value={config.zeroLineColor ?? '#8a8791'} swatches={pickerSwatches} onChange={(zeroLineColor) => patch({ zeroLineColor })}/></label>
          </div>
        </>}
      </>}
      <button type="button" className="reset-element" onClick={() => resetSection('grid')}>Сбросить раздел</button>
    </div></details>,
    text: <details className="settings-group general-text-settings" key="text"><summary>{config.multiples ? 'Шрифт и цвет всех надписей' : 'Общий стиль текста'}</summary><div>
      <label>Шрифт всех надписей<select value={config.titleText.fontFamily} onChange={(event) => updateAllText({ fontFamily: event.target.value })}>{textFonts.map(([value, label]) => <option value={value} key={value}>{label}</option>)}{[...new Set(config.customFonts?.map((font) => font.name) ?? [])].map((name) => <option value={`"${name}", sans-serif`} key={name}>{name} · свой</option>)}</select></label>
      <div className="settings-field-stack">
        <label className="custom-font-upload">Добавить семейство шрифтов<input multiple type="file" accept=".woff,.woff2,.ttf,.otf" onChange={(event) => { void addFonts(event.target.files); event.currentTarget.value = '' }}/><span>＋ Выбрать Regular, Bold, Italic…</span></label>
        {!config.multiples && <small className="font-upload-hint">Можно выбрать несколько файлов одного семейства. Начертания определяются по именам файлов.</small>}
      </div>
      {!!config.customFonts?.length && <div className="custom-font-list">{config.customFonts.map((font, index) => <div className="custom-font-face" key={`${font.fileName ?? font.name}-${index}`}><div><input aria-label="Название семейства" value={font.name} style={{ fontFamily: `"${font.name}"`, fontWeight: font.weight ?? 400, fontStyle: font.style ?? 'normal' }} onChange={(event) => updateFontFace(index, { name: event.target.value.replace(/["'\\]/g, '').slice(0, 80) })}/><small>{font.fileName ?? 'Загруженный файл'}</small></div><select aria-label="Начертание" value={font.weight ?? 400} onChange={(event) => updateFontFace(index, { weight: Number(event.target.value) })}><option value="300">Light</option><option value="400">Regular</option><option value="500">Medium</option><option value="600">SemiBold</option><option value="700">Bold</option><option value="800">ExtraBold</option><option value="900">Black</option></select><button type="button" className={font.style === 'italic' ? 'active' : ''} title="Курсив" onClick={() => updateFontFace(index, { style: font.style === 'italic' ? 'normal' : 'italic' })}><i>К</i></button><button type="button" title="Удалить файл" onClick={() => patch({ customFonts: config.customFonts?.filter((_, current) => current !== index) })}>×</button></div>)}</div>}
      <label>Цвет всех надписей<ColorControl value={config.titleText.color} swatches={pickerSwatches} onChange={(color) => updateAllText({ color })}/></label>
    </div></details>,
    headings: <details className="settings-group heading-settings" key="headings"><summary>Заголовок и подзаголовок</summary><div>
      <SettingsCheckbox isSelected={config.showTitle ?? true} onChange={(showTitle) => patch({ showTitle, ...(showTitle && !config.title.trim() ? { title: chartTextPlaceholders.title, titleHtml: undefined } : {}) })}>Показывать заголовок</SettingsCheckbox>
      {(config.showTitle ?? true) && <><label>Заголовок<PlaceholderTextarea value={config.title} starterText={config.titleHtml == null ? chartTextPlaceholders.title : undefined} onChange={(value) => onChange(updateChartTextContent(config, 'title', value))}/></label><TextStyleEditor label={selectedFragment('titleText') ? 'Стиль заголовка · фрагмент' : 'Стиль заголовка'} rich value={textStyle('titleText')} customFonts={config.customFonts} onChange={(value) => updateText('titleText', value)} align/></>}
      <SettingsCheckbox isSelected={config.showSubtitle ?? true} onChange={(showSubtitle) => patch({ showSubtitle, ...(showSubtitle && !config.subtitle.trim() ? { subtitle: chartTextPlaceholders.subtitle, subtitleHtml: undefined } : {}) })}>Показывать подзаголовок</SettingsCheckbox>
      {(config.showSubtitle ?? true) && <><label>Подзаголовок<PlaceholderTextarea value={config.subtitle} starterText={config.subtitleHtml == null ? chartTextPlaceholders.subtitle : undefined} onChange={(value) => onChange(updateChartTextContent(config, 'subtitle', value))}/></label><TextStyleEditor label={selectedFragment('subtitleText') ? 'Стиль подзаголовка · фрагмент' : 'Стиль подзаголовка'} rich value={textStyle('subtitleText')} customFonts={config.customFonts} onChange={(value) => updateText('subtitleText', value)} align/></>}
      <button type="button" className="reset-element" onClick={() => resetSection('headings')}>Сбросить оформление раздела</button>
    </div></details>,
    axes: config.kind === 'dual-axis' ? <DualAxisAxesSettings target={axisTarget} onTargetChange={onDualAxisTargetChange ?? setLocalDualAxisTarget} key="axes" config={config} onChange={onChange} xKind={xKind} frequency={frequency}/> : <Fragment key="axes">
    <details className="settings-group axis-layout-settings"><summary>Положение и подписи</summary><div>
      <section className="axis-layout-fields" aria-label={categoryAxisHeading}>
        <strong className="axis-settings-heading">{categoryAxisHeading}</strong>
        {horizontalBar ? verticalAxisPosition : horizontalAxisPosition}
        {horizontalBar && <SettingsCheckbox ariaLabel="Категории и даты сверху вниз" isSelected={config.categoryAxisInverse ?? true} onChange={(categoryAxisInverse) => patch({ categoryAxisInverse })}><SettingLabel clip="category-order" text="Помещает первую категорию из таблицы сверху. При выключении порядок на оси разворачивается.">Категории и даты сверху вниз</SettingLabel></SettingsCheckbox>}
        <SettingsCheckbox isSelected={config.showXAxisTitle} onChange={(showXAxisTitle) => patch({ showXAxisTitle })}>Заголовок {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}</SettingsCheckbox>
        {config.showXAxisTitle && <label>Текст {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}<PlaceholderTextarea rows={2} value={config.xAxisTitle} starterText={chartTextPlaceholders.xAxisTitle} onChange={(xAxisTitle) => patch({ xAxisTitle })}/></label>}
        <SettingsCheckbox isSelected={config.showXAxisLabels ?? true} onChange={(showXAxisLabels) => patch({ showXAxisLabels })}>Подписи {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}</SettingsCheckbox>
        {horizontalBar && categoryAxisAlignment}
        {!marimekko && !distribution && <AxisLabelLayoutFields config={config} onChange={patch}/>}
      </section>
      <section className="axis-layout-fields" aria-label={valueAxisHeading}>
        <strong className="axis-settings-heading">{valueAxisHeading}</strong>
        {horizontalBar ? horizontalAxisPosition : verticalAxisPosition}
        <SettingsCheckbox isSelected={config.showYAxisTitle} onChange={(showYAxisTitle) => patch({ showYAxisTitle })}>Заголовок {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}</SettingsCheckbox>
        {config.showYAxisTitle && <label>Текст {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}<PlaceholderTextarea rows={2} value={config.yAxisTitle} starterText={chartTextPlaceholders.yAxisTitle} onChange={(yAxisTitle) => patch({ yAxisTitle })}/></label>}
        <SettingsCheckbox isSelected={config.showYAxisLabels ?? true} onChange={(showYAxisLabels) => patch({ showYAxisLabels })}>Подписи {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}</SettingsCheckbox>
        {!horizontalBar && categoryAxisAlignment}
        {supportsValueLabelsAboveGrid(config) && config.showYAxisLabels !== false && <SettingsCheckbox ariaLabel="Подписи над линиями сетки" isSelected={config.valueAxisLabelPlacement === 'above-grid'} onChange={(enabled) => patch({ valueAxisLabelPlacement: enabled ? 'above-grid' : 'outside' })}><SettingLabel clip="grid-labels" text="Переносит числа шкалы из бокового поля над соответствующими линиями сетки.">Подписи над линиями сетки</SettingLabel></SettingsCheckbox>}
      </section>
    </div></details>
    <details className="settings-group axis-text-settings"><summary>Стиль текста осей</summary><div>
      <strong className="axis-settings-heading">{categoryAxisHeading}</strong>
      <TextStyleEditor label={horizontalBar ? 'Заголовок вертикальной оси категорий' : 'Заголовок оси X'} value={config.xAxisTitleText ?? config.axisTitleText} customFonts={config.customFonts} onChange={(value) => updateText('xAxisTitleText', value)} align/>
      {(config.showXAxisLabels ?? true) && <TextStyleEditor label={horizontalBar ? 'Подписи категорий' : 'Подписи шкалы X'} value={config.xAxisLabelText ?? config.axisLabelText} customFonts={config.customFonts} onChange={(value) => updateText('xAxisLabelText', value)}/>}
      <strong className="axis-settings-heading">{valueAxisHeading}</strong>
      <TextStyleEditor label={horizontalBar ? 'Заголовок горизонтальной оси значений' : 'Заголовок оси Y'} value={config.yAxisTitleText ?? config.axisTitleText} customFonts={config.customFonts} onChange={(value) => updateText('yAxisTitleText', value)} align/>
      {(config.showYAxisLabels ?? true) && (
        <TextStyleEditor label={horizontalBar ? 'Подписи значений на оси' : 'Подписи шкалы Y'} value={config.yAxisLabelText ?? config.axisLabelText} customFonts={config.customFonts} onChange={(value) => updateText('yAxisLabelText', value)}/>
      )}
    </div></details>
    <details className="settings-group axis-line-settings"><summary>Линии и засечки</summary><div>
      <SettingsCheckbox isSelected={config.showXAxisLine} onChange={(showXAxisLine) => patch({ showXAxisLine })}>Линия оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showYAxisLine} onChange={(showYAxisLine) => patch({ showYAxisLine })}>Линия оси Y</SettingsCheckbox>
      <StrokeStylePicker label="Тип линий осей" value={config.axisLineType} onChange={(axisLineType) => patch({ axisLineType })}/>
      <div className="stroke-style-row">
        <label>Толщина осей, px<NumberInput min="0.5" max="8" step="0.5" value={config.axisLineWidth} onValueChange={(axisLineWidth) => patch({ axisLineWidth })}/></label>
        <label>Цвет осей<ColorControl value={config.axisLineColor} swatches={pickerSwatches} onChange={(axisLineColor) => patch({ axisLineColor })}/></label>
      </div>
      <SettingsCheckbox isSelected={config.showXTicks} onChange={(showXTicks) => patch({ showXTicks })}>Засечки на оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showYTicks} onChange={(showYTicks) => patch({ showYTicks })}>Засечки на оси Y</SettingsCheckbox>
      {(config.showXTicks || config.showYTicks) && <label>Длина засечек, px<NumberInput min="1" max="20" value={config.tickLength} onValueChange={(tickLength) => patch({ tickLength })}/></label>}
      {config.kind === 'heatmap' && xKind === 'other' && <button type="button" className="reset-element" onClick={() => resetSection('axes')}>Сбросить настройки осей</button>}
    </div></details>
    {!marimekko && (config.kind !== 'heatmap' || xKind !== 'other') && <details className="settings-group axis-scale-settings"><summary>Шкалы и диапазоны</summary><div>
      <AxisScaleFields readout={axisScaleReadout} config={config} xKind={xKind} frequency={frequency} hideValueAxis={config.kind === 'heatmap'} distributionOrientation={distribution ? config.distributionOrientation ?? 'horizontal' : undefined} onChange={onChange}/>
      <button type="button" className="reset-element" onClick={() => resetSection('axes')}>Сбросить настройки осей</button>
    </div></details>}
    {!marimekko && !distribution && config.kind !== 'seasonal-line' && xKind === 'date' && <details className="settings-group date-axis-label-settings"><summary>Подписи дат</summary><div>
      <DateAxisLabelFields config={config} table={table} frequency={frequency} onChange={onChange}/>
    </div></details>}</Fragment>,
    'legend-values': <Fragment key="legend-values">
    {!slope && !waterfall && config.kind !== 'waffle' && config.kind !== 'treemap' && !usesColorScale && !config.colorEncoding && <details className="settings-group legend-settings"><summary>{bump ? 'Участники' : 'Легенда'}</summary><div>
      {config.kind === 'bubble' ? <>
        <details className="settings-group bubble-color-legend-settings">
          <summary>Легенда цвета</summary>
          <div>
            <SettingsCheckbox isSelected={config.showLegend} onChange={(showLegend) => setLegendMode(showLegend ? 'standard' : 'none')}>Показывать легенду цвета</SettingsCheckbox>
            {config.showLegend && standardLegendOptions}
            <button type="button" className="reset-element" onClick={() => resetSection('legend')}>Сбросить легенду цвета</button>
          </div>
        </details>
        <BubbleSizeLegendSettings config={config} onChange={onChange}/>
      </> : <>
      <div className="legend-mode-label">{bump ? 'Где показывать названия' : 'Способ обозначения рядов'} <SettingHelp clip={plugin.settings.features.directLabels ? "legend-mode" : "legend-standard"} text={plugin.settings.features.directLabels ? "Обычная легенда перечисляет ряды отдельно. Прямые подписи размещают их названия рядом с данными." : "Легенда показывает, каким цветом обозначен каждый ряд."}/></div><Tabs className="settings-tabs legend-mode" selectedKey={legendMode} onSelectionChange={(key) => setLegendMode(String(key) as 'none' | 'standard' | 'direct')}>
        <Tabs.ListContainer><Tabs.List aria-label="Способ обозначения рядов">{legendTabs.map(([value, label]) => <Tabs.Tab id={value} key={value}><Tabs.Indicator/>{label}</Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
        <Tabs.Panel id="none">{null}</Tabs.Panel>
        <Tabs.Panel id="standard">{standardLegendOptions}</Tabs.Panel>
        {plugin.settings.features.directLabels && <Tabs.Panel id="direct"><div className="legend-options direct-legend-options">
          {bump && <SettingsCheckbox isSelected={config.bumpShowStartLabels ?? false} onChange={(bumpShowStartLabels) => patch({ bumpShowStartLabels })}>Названия в начале линий</SettingsCheckbox>}
          <TextStyleEditor label={config.kind === 'stream-graph' ? 'Стиль подписей внутри областей' : directAbove ? 'Стиль подписей над графиком' : config.yAxisPosition === 'right' ? 'Стиль левых подписей' : 'Стиль правых подписей'} value={config.directLabelText ?? config.legendText} customFonts={config.customFonts} onChange={(directLabelText) => patch({ directLabelText })}/>
          <SettingsCheckbox isSelected={config.directLabelWrap ?? true} onChange={(directLabelWrap) => patch({ directLabelWrap })}>Переносить длинные названия на две строки</SettingsCheckbox>
          {(config.directLabelWrap ?? true) && <label>Ширина названия для переноса, px<NumberInput min="40" max="600" value={config.directLabelMaxWidth ?? 160} onValueChange={(directLabelMaxWidth) => patch({ directLabelMaxWidth })}/></label>}
          <small className="settings-note">Включите «Расположение подписей», чтобы переместить и закрепить название ряда.</small>
          <div className="direct-label-controls" ref={directLabelControlsRef}/>
          {config.kind !== 'stream-graph' && <><label><SettingLabel clip={horizontalBar ? "bar-label-gap" : "label-gap"} text={horizontalBar ? 'Увеличьте, если подписи над рядами близко к подзаголовку или столбцам.' : `Увеличьте, если подписи слишком близко к ${config.yAxisPosition === 'right' ? 'начальным' : 'последним'} точкам.`}>{horizontalBar ? 'Отступ от ряда' : 'Отступ от графика'}, px</SettingLabel><NumberInput aria-label={horizontalBar ? "Отступ от ряда, px" : "Отступ от графика, px"} min="4" max="80" value={config.directLabelGap ?? 14} onValueChange={(directLabelGap) => patch({ directLabelGap })}/></label>
          <SettingsCheckbox ariaLabel="Всегда показывать выноски" isSelected={config.showDirectLabelLines ?? false} onChange={(showDirectLabelLines) => patch({ showDirectLabelLines })}><SettingLabel clip="label-leaders" text="Выноски помогают связать подпись с рядом, если автоматическое расположение сдвинуло текст.">Всегда показывать выноски</SettingLabel></SettingsCheckbox>
          {(config.showDirectLabelLines || seriesNames.some((name) => config.seriesStyles[name]?.showLegendLine)) && <div className="legend-line-grid"><label>Толщина, px<NumberInput min="0.5" max="5" step="0.5" value={config.directLabelLineWidth ?? 1} onValueChange={(directLabelLineWidth) => patch({ directLabelLineWidth })}/></label><StrokeStylePicker label="Тип выносок" value={config.directLabelLineType ?? 'solid'} onChange={(directLabelLineType) => patch({ directLabelLineType })}/></div>}
          </>}
          {config.kind === 'stream-graph' && <small className="settings-note">Подписи размещаются в просторных участках потока. В узких областях силуэт цвета потока помогает прочитать текст, который немного выходит за границы. Цвет текста подбирается по заливке; индивидуальный цвет можно изменить.</small>}
          {config.kind === 'confidence-line' && <IntervalBoundaryLegendFields config={config} patch={patch}/>}
          <div className="series-label-list"><span>Подписи по рядам</span>{seriesNames.map((name) => <SeriesDirectLabelSettings name={name} displayName={seriesDisplayName(name)} color={seriesColor(name)} config={config} defaultVisible={config.kind !== 'seasonal-line' || seasonalAccents.has(name)} onChange={(values) => updateSeriesSettings(name, values)} key={name}/>)}</div>
        </div></Tabs.Panel>}
      </Tabs>
      <button type="button" className="reset-element" onClick={() => resetSection('legend')}>{bump ? 'Сбросить подписи участников' : 'Сбросить легенду'}</button>
      </>}
    </div></details>}
    {slope && <details className="settings-group value-label-settings slope-label-settings"><summary>Подписи</summary><div>
      <fieldset><legend>Начало</legend>
        <SettingsCheckbox isSelected={slopeStartShown} onChange={(slopeShowStartValue) => patch({ slopeShowStartValue })}>Показывать начальное значение</SettingsCheckbox>
      </fieldset>
      <fieldset><legend>Конец</legend>
        <SettingsCheckbox isSelected={slopeEndShown} onChange={(slopeShowEndValue) => patch({ slopeShowEndValue })}>Показывать конечное значение</SettingsCheckbox>
        <SettingsCheckbox isSelected={config.slopeShowSeriesNames ?? true} onChange={(slopeShowSeriesNames) => patch({ slopeShowSeriesNames })}>Подписывать названия рядов справа</SettingsCheckbox>
      </fieldset>
      <fieldset className="slope-change-settings"><legend>Изменение</legend>
        <SettingsCheckbox isSelected={config.slopeShowChange ?? false} onChange={(slopeShowChange) => patch({ slopeShowChange })}>Показывать изменение</SettingsCheckbox>
        {config.slopeShowChange && <>
          <label>Формат<select value={config.slopeChangeFormat ?? 'absolute'} onChange={(event) => patch({ slopeChangeFormat: event.target.value as ChartConfig['slopeChangeFormat'] })}><option value="absolute">Абсолютное значение</option><option value="percent">Процентное изменение</option></select></label>
          {(config.slopeChangeFormat ?? 'absolute') === 'percent' && <label>Знаков после запятой<NumberInput min="0" max="6" value={config.slopeChangePercentDecimals ?? 0} onValueChange={(slopeChangePercentDecimals) => patch({ slopeChangePercentDecimals: Math.round(slopeChangePercentDecimals) })}/></label>}
          <label>Расположение<select value={config.slopeChangePosition ?? 'middle'} onChange={(event) => patch({ slopeChangePosition: event.target.value as ChartConfig['slopeChangePosition'] })}><option value="start">Ближе к началу</option><option value="middle">Посередине</option><option value="end">Ближе к концу</option></select></label>
          <button type="button" className="reset-element" onClick={resetSlopeChange}>Сбросить изменение</button>
        </>}
      </fieldset>
      {(slopeStartShown || slopeEndShown || (config.slopeShowSeriesNames ?? true) || config.slopeShowChange) && valueTextEditor}
      <button type="button" className="reset-element" onClick={() => resetSection('values')}>Сбросить подписи</button>
    </div></details>}
    {pairedComparison && <details className="settings-group value-label-settings"><summary>Подписи</summary><div>
      <PairedComparisonLabelFields config={config} patch={patch}/>
      {((config.showValues && (config.dumbbellShowStartValue !== false || config.dumbbellShowEndValue !== false)) || config.dumbbellShowDifference) && valueTextEditor}
      <button type="button" className="reset-element" onClick={() => resetSection('values')}>Сбросить подписи</button>
    </div></details>}
    {!slope && !pairedComparison && !isAreaChart(config.kind) && config.kind !== 'treemap' && !isCompositionChart(config.kind) && <details className="settings-group value-label-settings"><summary>{bump ? 'Подписи мест' : usesColorScale || pointLayout || interval || groupedDistribution ? 'Подписи' : 'Подписи значений'}</summary><div>
      {map && <MapLabelFields config={config} onChange={onChange}/>}
      {calendar && <CalendarLabelFields config={config} onChange={onChange}/>}
      {groupedDistribution && table && <DistributionCategoryLabels config={config} table={table} onChange={onChange}/>}
      {interval ? <IntervalLabelFields config={config} patch={patch}/> : <SettingsCheckbox isSelected={labelsShown} onChange={(shown) => patch(scatter ? { scatterShowLabels: shown } : histogram ? { distributionHistogramLabels: shown ? 'count' : 'none' } : distribution ? { distributionShowLabels: shown, ...(shown && config.kind === 'boxplot' ? { distributionShowAllPoints: true } : {}), ...(shown && (config.kind === 'violinplot' || config.kind === 'raincloud') ? { distributionShowPoints: true } : {}) } : { showValues: shown })}>{bump ? 'Показывать места у точек' : stackedBar ? 'Показывать значения сегментов' : 'Показывать подписи значений'}</SettingsCheckbox>}
      {lollipop && labelsShown && <small>Подписи значений располагаются у конечной точки каждого леденца.</small>}
      {(config.kind === 'violinplot' || config.kind === 'raincloud') && config.distributionShowPoints === false && !labelsShown && <small>Включение подписей также покажет точки наблюдений.</small>}
      {supportsStackTotals && <SettingsCheckbox isSelected={config.showStackTotals ?? false} onChange={(showStackTotals) => patch({ showStackTotals })}>Показывать суммы столбцов</SettingsCheckbox>}
      {stackTotalsShown && !labelsShown && valueTextEditor}
      {(labelsShown || mapNamesShown) && <>
      {['line', 'spline', 'step-line', 'indexed-line', 'seasonal-line', 'bump', 'moving-average-line', 'moving-average-scatter', 'range-line', 'step-range-line', 'confidence-line', 'dual-axis'].includes(config.kind) && <PointLabelSettings config={config} onChange={patch}/>}
      {(scatter || distribution && !histogram && !['kde-plot', 'ridgeline', 'counts-plot'].includes(config.kind)) && <label>Текст подписи<select value={(scatter ? config.scatterLabelField : config.distributionLabelField) ?? ''} onChange={(event) => patch(scatter ? { scatterLabelField: event.target.value } : { distributionLabelField: event.target.value })}><option value="">{scatter ? 'Автоматически' : 'Значение наблюдения'}</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>}
      {histogram && <><label>Что показывать<select value={config.distributionHistogramLabels ?? 'count'} onChange={(event) => patch({ distributionHistogramLabels: event.target.value as ChartConfig['distributionHistogramLabels'] })}><option value="count">Частота</option><option value="range">Диапазон</option></select></label>{config.distributionHistogramLabels === 'range' && <label>Знаков в границах<NumberInput min="0" max="6" value={config.distributionHistogramRangeDecimals ?? 1} onValueChange={(distributionHistogramRangeDecimals) => patch({ distributionHistogramRangeDecimals })}/></label>}</>}
      {!waterfall && valueTextEditor}
      {(['line', 'spline', 'step-line', 'indexed-line', 'seasonal-line', 'bump', 'moving-average-line', 'moving-average-scatter', 'bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'scatter', 'bubble', 'connected-scatter', 'range-line', 'step-range-line', 'confidence-line', 'lollipop', 'horizontal-lollipop', 'dot-plot', 'boxplot', 'violinplot', 'raincloud', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot', 'barcode-plot', 'dual-axis', 'histogram'].includes(config.kind)) && <SettingsCheckbox isSelected={config.valueLabelColorBySeries ?? false} onChange={(valueLabelColorBySeries) => patch({ valueLabelColorBySeries })}>Цвет подписей как у ряда</SettingsCheckbox>}
      {waterfall ? <fieldset className="waterfall-label-settings">
        <legend>Подписи шагов и итогов</legend>
        <label>Что показывать<select value={config.waterfallLabelContent ?? 'change'} onChange={(event) => patch({ waterfallLabelContent: event.target.value as NonNullable<ChartConfig['waterfallLabelContent']> })}><option value="change">Изменение шага</option><option value="cumulative">Накопленный итог</option><option value="both">Изменение → итог</option></select></label>
        {((config.waterfallShowTotal ?? true) || config.waterfallSubtotals) && <SettingsCheckbox isSelected={config.waterfallShowTotalValue ?? true} onChange={(waterfallShowTotalValue) => patch({ waterfallShowTotalValue })}>{config.waterfallSubtotals ? 'Показывать значения итогов' : 'Показывать значение итога'}</SettingsCheckbox>}
        <label>Положение<select value={barLabelPosition(config.valueLabelPosition, false)} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">Автоматически</option><option value="top">Снаружи у нового итога</option><option value="inside-top">Внутри у нового итога</option><option value="inside-center">Внутри по центру</option><option value="inside-bottom">Внутри у предыдущего итога</option></select></label>
          <label>Знаки изменений<select value={config.waterfallSignMode ?? 'negative-only'} onChange={(event) => patch({ waterfallSignMode: event.target.value as NonNullable<ChartConfig['waterfallSignMode']> })}><option value="negative-only">Минус у снижения</option><option value="plus-minus">Плюс и минус</option><option value="none">Без знаков</option><option value="custom">Свои префиксы</option></select></label>
          {config.waterfallSignMode === 'custom' && <div className="fred-grid"><label>Префикс роста<input maxLength={20} placeholder="+" value={config.waterfallPositivePrefix ?? ''} onChange={(event) => patch({ waterfallPositivePrefix: event.target.value })}/></label><label>Префикс снижения<input maxLength={20} placeholder="−" value={config.waterfallNegativePrefix ?? ''} onChange={(event) => patch({ waterfallNegativePrefix: event.target.value })}/></label></div>}
          {config.waterfallSignMode === 'custom' && <small>Префиксы роста и снижения добавляются перед префиксом единиц измерения.</small>}
        <label>Отступ подписи, px<NumberInput min="0" max="40" value={config.waterfallLabelGap ?? 6} onValueChange={(waterfallLabelGap) => patch({ waterfallLabelGap })}/></label>
      </fieldset> : barLabelAbsorption && <SettingsCheckbox ariaLabel="Автоматически помещать подпись внутрь" isSelected={config.barValueLabelAbsorption ?? false} onChange={(barValueLabelAbsorption) => patch({ barValueLabelAbsorption })}><SettingLabel clip="label-fit" text="Подпись сохраняет заданный размер: помещается внутрь, если хватает места, иначе переносится наружу.">Автоматически помещать подпись внутрь</SettingLabel></SettingsCheckbox>}
      {waterfall && valueTextEditor}
      {barLabelAbsorption && config.barValueLabelAbsorption ? <div className="bar-value-label-placement">
        <label>Положение внутри<select value={config.barValueLabelInsidePosition ?? 'end'} onChange={(event) => patch({ barValueLabelInsidePosition: event.target.value as NonNullable<ChartConfig['barValueLabelInsidePosition']> })}><option value="end">У края значения</option><option value="center">По центру</option><option value="start">У нулевой линии</option></select></label>
        <label>Свободное место вокруг подписи, px<NumberInput min="2" max="32" value={config.barValueLabelAbsorptionPadding ?? 10} onValueChange={(barValueLabelAbsorptionPadding) => patch({ barValueLabelAbsorptionPadding })}/></label>
        {mixedButterflySides && <label>Положение подписей в накоплении<select value={barLabelPosition(config.valueLabelPosition, true)} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><BarLabelPositionOptions butterfly horizontal insideOnly/></select></label>}
      </div> : (scatter || distribution && !histogram) ? <label>Положение подписей<select value={(scatter ? config.scatterLabelPosition : config.distributionLabelPosition) ?? (scatter ? 'auto' : distribution && (config.distributionOrientation ?? 'horizontal') === 'vertical' ? 'top' : 'right')} onChange={(event) => patch(scatter ? { scatterLabelPosition: event.target.value as ChartConfig['scatterLabelPosition'] } : { distributionLabelPosition: event.target.value as ChartConfig['distributionLabelPosition'] })}>{scatter && <option value="auto">Автоматически</option>}<option value="top">Сверху</option><option value="right">Справа</option><option value="bottom">Снизу</option><option value="left">Слева</option></select></label> : barLabels ? <label>Положение подписей<select value={barLabelPosition(config.valueLabelPosition, barLabelsInsideOnly)} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}>
        {!barLabelsInsideOnly && <option value="auto">Автоматически</option>}
        <BarLabelPositionOptions butterfly={butterfly} horizontal={horizontalBar || marimekko && config.barOrientation === 'horizontal'} insideOnly={barLabelsInsideOnly}/>
      </select></label> : !waterfall && !lollipop && !histogram && !usesColorScale && <label>Положение подписей<select value={config.valueLabelPosition ?? 'auto'} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">Автоматически</option><option value="top">Сверху</option>{!isLineLikeChart(config.kind) && <><option value="inside-top">{horizontalBar ? 'Внутри справа' : 'Внутри сверху'}</option><option value="inside-center">Внутри по центру</option><option value="inside-bottom">{horizontalBar ? 'Внутри слева' : 'Внутри снизу'}</option></>}<option value="bottom">Снизу</option></select></label>}
      {((isBarChart(config.kind) && !lollipop) || usesColorScale) && <SettingsCheckbox ariaLabel="Автоматический контраст подписей" isSelected={config.valueLabelAutoContrast ?? true} onChange={(valueLabelAutoContrast) => patch({ valueLabelAutoContrast })}><SettingLabel clip="label-contrast" text="Цвет подписи на цветной заливке меняется автоматически для лучшей читаемости.">Автоматический контраст подписей</SettingLabel></SettingsCheckbox>}
      {canHideOverlappingLabels && <SettingsCheckbox ariaLabel="Скрывать пересекающиеся подписи" isSelected={config.valueLabelHideOverlap ?? (marimekko || isLineLikeChart(config.kind))} onChange={(valueLabelHideOverlap) => patch({ valueLabelHideOverlap })}><SettingLabel clip="label-overlap" text="Скрывает часть пересекающихся подписей. Размер остальных подписей сохраняется.">Скрывать пересекающиеся подписи</SettingLabel></SettingsCheckbox>}</>}
      {labelsShown && seriesNames.length > 1 && ['line', 'spline', 'step-line', 'indexed-line', 'seasonal-line', 'bump', 'bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'scatter', 'bubble', 'connected-scatter', 'moving-average-line', 'moving-average-scatter', 'range-line', 'step-range-line', 'confidence-line', 'lollipop', 'horizontal-lollipop', 'dot-plot', 'boxplot', 'violinplot', 'raincloud', 'beeswarm', 'strip-plot', 'jitter-plot', 'counts-plot', 'barcode-plot', 'dual-axis', 'histogram'].includes(config.kind) && <div className="series-label-list"><span>Подписи по рядам</span>{seriesNames.map((name) => {
        const style = config.seriesStyles[name]
        const dualGroup = config.kind === 'dual-axis' ? dualAxisSettings(config)[dualAxisSide(config, name, seriesNames)] : undefined
        if (dualGroup?.type === 'area') return null
        const line = dualGroup ? dualGroup.type === 'line' : isLineLikeChart(config.kind)
        const canAbsorb = dualGroup ? dualGroup.type === 'bar' : barLabelAbsorption
        const insideOnly = dualGroup?.type === 'bar' ? dualGroup.stacking !== 'none' : barLabelsInsideOnly
        const pointComparison = lollipop || config.kind === 'dot-plot'
        return <LegendSeriesRow key={name} name={seriesDisplayName(name)} color={seriesColor(name)} visible={style?.showValueLabels !== false && style?.valueLabelMode !== 'none'} onVisibleChange={(visible) => updateSeriesSettings(name, { showValueLabels: visible ? undefined : false, ...(visible && style?.valueLabelMode === 'none' ? { valueLabelMode: undefined } : {}) })}>
          {line && <PointLabelSettings config={config} name={name} onChange={(values) => updateSeriesSettings(name, values)}/>}
          {(scatter || distribution && !histogram && !['counts-plot', 'barcode-plot'].includes(config.kind)) && <label>Текст подписи<select value={(scatter ? style?.scatterLabelField ?? config.scatterLabelField : style?.distributionLabelField ?? config.distributionLabelField) ?? ''} onChange={(event) => updateSeriesSettings(name, scatter ? { scatterLabelField: event.target.value } : { distributionLabelField: event.target.value })}><option value="">{scatter ? 'Автоматически' : 'Значение наблюдения'}</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>}
          {histogram && <><label>Что показывать<select value={style?.distributionHistogramLabels ?? config.distributionHistogramLabels ?? 'count'} onChange={(event) => updateSeriesSettings(name, { distributionHistogramLabels: event.target.value as ChartConfig['distributionHistogramLabels'] })}><option value="count">Частота</option><option value="range">Диапазон</option></select></label>{(style?.distributionHistogramLabels ?? config.distributionHistogramLabels) === 'range' && <label>Знаков в границах<NumberInput min="0" max="6" value={style?.distributionHistogramRangeDecimals ?? config.distributionHistogramRangeDecimals ?? 1} onValueChange={(distributionHistogramRangeDecimals) => updateSeriesSettings(name, { distributionHistogramRangeDecimals })}/></label>}</>}
          <TextStyleEditor label="Стиль подписей" value={{ ...config.valueText, ...style?.valueText }} customFonts={config.customFonts} onChange={(value) => { const previous = { ...config.valueText, ...style?.valueText }; const changed = Object.keys(value).filter((key) => value[key as keyof typeof value] !== previous[key as keyof typeof previous]); updateSeriesSettings(name, { valueText: { ...style?.valueText, ...Object.fromEntries(changed.map((key) => [key, value[key as keyof typeof value]])) } }) }}/>
          <SettingsCheckbox isSelected={style?.valueLabelColorBySeries ?? config.valueLabelColorBySeries ?? false} onChange={(valueLabelColorBySeries) => updateSeriesSettings(name, { valueLabelColorBySeries })}>Цвет подписей как у ряда</SettingsCheckbox>
          {!line && !scatter && !distribution && canAbsorb && <SettingsCheckbox isSelected={style?.barValueLabelAbsorption ?? config.barValueLabelAbsorption ?? false} onChange={(barValueLabelAbsorption) => updateSeriesSettings(name, { barValueLabelAbsorption })}>Автоматически помещать подпись внутрь</SettingsCheckbox>}
          {!line && !scatter && !distribution && canAbsorb && (style?.barValueLabelAbsorption ?? config.barValueLabelAbsorption) ? <div className="bar-value-label-placement">
            <label>Положение внутри<select value={style?.barValueLabelInsidePosition ?? config.barValueLabelInsidePosition ?? 'end'} onChange={(event) => updateSeriesSettings(name, { barValueLabelInsidePosition: event.target.value as ChartConfig['barValueLabelInsidePosition'] })}><option value="end">У края значения</option><option value="center">По центру</option><option value="start">У нулевой линии</option></select></label>
            <label>Свободное место вокруг подписи, px<NumberInput min="2" max="32" value={style?.barValueLabelAbsorptionPadding ?? config.barValueLabelAbsorptionPadding ?? 10} onValueChange={(barValueLabelAbsorptionPadding) => updateSeriesSettings(name, { barValueLabelAbsorptionPadding })}/></label>
          </div> : pointComparison || histogram ? null : distribution ? <label>Положение подписей<select value={style?.distributionLabelPosition ?? config.distributionLabelPosition ?? ((config.distributionOrientation ?? 'horizontal') === 'horizontal' ? 'right' : 'top')} onChange={(event) => updateSeriesSettings(name, { distributionLabelPosition: event.target.value as ChartConfig['distributionLabelPosition'] })}><option value="top">Сверху</option><option value="right">Справа</option><option value="bottom">Снизу</option><option value="left">Слева</option></select></label> : scatter ? <label>Положение подписей<select value={style?.scatterLabelPosition ?? config.scatterLabelPosition ?? 'auto'} onChange={(event) => updateSeriesSettings(name, { scatterLabelPosition: event.target.value as ChartConfig['scatterLabelPosition'] })}><option value="auto">Автоматически</option><option value="top">Сверху</option><option value="right">Справа</option><option value="bottom">Снизу</option><option value="left">Слева</option></select></label> : <label>Положение подписей<select value={style?.valueLabelPosition ?? config.valueLabelPosition ?? 'auto'} onChange={(event) => updateSeriesSettings(name, { valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}>{line ? <><option value="auto">Автоматически</option><option value="top">Сверху</option><option value="bottom">Снизу</option></> : <>{!insideOnly && <option value="auto">Автоматически</option>}<BarLabelPositionOptions butterfly={butterfly} horizontal={horizontalBar} insideOnly={insideOnly}/></>}</select></label>}
          {!line && !scatter && !distribution && !pointComparison && <SettingsCheckbox isSelected={style?.valueLabelAutoContrast ?? config.valueLabelAutoContrast ?? true} onChange={(valueLabelAutoContrast) => updateSeriesSettings(name, { valueLabelAutoContrast })}>Автоматический контраст подписей</SettingsCheckbox>}
          {!scatter && !distribution && <SettingsCheckbox isSelected={style?.valueLabelHideOverlap ?? config.valueLabelHideOverlap ?? line} onChange={(valueLabelHideOverlap) => updateSeriesSettings(name, { valueLabelHideOverlap })}>Скрывать пересекающиеся подписи</SettingsCheckbox>}
          <button type="button" className="reset-element" onClick={() => updateSeriesSettings(name, { distributionHistogramLabels: undefined, distributionHistogramRangeDecimals: undefined, distributionLabelField: undefined, distributionLabelPosition: undefined, scatterLabelField: undefined, scatterLabelPosition: undefined, barValueLabelAbsorption: undefined, barValueLabelInsidePosition: undefined, barValueLabelOutsidePosition: undefined, barValueLabelAbsorptionPadding: undefined, showValueLabels: undefined, valueLabelAutoContrast: undefined, valueLabelHideOverlap: undefined, valueLabelMode: undefined, valueLabelCount: undefined, valueLabelEnds: undefined, showValueLabelMarkers: undefined, valueText: undefined, valueLabelColorBySeries: undefined, valueLabelPosition: undefined })}>Вернуть общие настройки</button>
        </LegendSeriesRow>
      })}</div>}
      <button type="button" className="reset-element" onClick={() => resetSection('values')}>Сбросить подписи</button>
    </div></details>}</Fragment>,
    credits: <details className="settings-group credits-settings" key="credits"><summary>Комментарий и источник</summary><div>
      <SettingsCheckbox isSelected={config.showNote ?? true} onChange={(showNote) => patch({ showNote, ...(showNote && !config.note.trim() ? { note: chartTextPlaceholders.note, noteHtml: undefined } : {}) })}>Показывать комментарий</SettingsCheckbox>
      {(config.showNote ?? true) && <label>Комментарий<PlaceholderTextarea value={config.note} starterText={config.noteHtml == null ? chartTextPlaceholders.note : undefined} onChange={(value) => onChange(updateChartTextContent(config, 'note', value))}/></label>}
      {(config.showNote ?? true) && <TextStyleEditor label={selectedFragment('noteText') ? 'Стиль комментария · фрагмент' : 'Стиль комментария'} rich value={textStyle('noteText')} customFonts={config.customFonts} onChange={(noteText) => updateText('noteText', noteText)} align/>}
      <SettingsCheckbox isSelected={config.showSource ?? true} onChange={(showSource) => patch({ showSource, ...(showSource && !config.source.trim() ? { source: chartTextPlaceholders.source, sourceHtml: undefined } : {}) })}>Показывать источник</SettingsCheckbox>
      {(config.showSource ?? true) && <label>Источник<PlaceholderTextarea value={config.source} starterText={config.sourceHtml == null ? chartTextPlaceholders.source : undefined} onChange={(value) => onChange(updateChartTextContent(config, 'source', value))} placeholder="Источник: Росстат"/></label>}
      {(config.showSource ?? true) && <TextStyleEditor label={selectedFragment('sourceText') ? 'Стиль источника · фрагмент' : 'Стиль источника'} rich value={textStyle('sourceText')} customFonts={config.customFonts} onChange={(sourceText) => updateText('sourceText', sourceText)} align/>}
      <button type="button" className="reset-element" onClick={() => resetSection('credits')}>Сбросить оформление раздела</button>
    </div></details>,
  }

  const visibleSections: Partial<Record<SettingsCategory, Section[]>> = {
    chart: ['legend-values'],
    axes: ['axes', 'grid'],
    text: ['text', 'headings', 'credits'],
  }
  if (category === 'canvas' || category === 'annotations') return null

  const lineDataColors = isNativeLineKind(config.kind)
  const dataColors = table && (nativeBar || lineDataColors || scatter)
  const colorEncodingTarget = scatter ? 'scatter' : lineDataColors ? 'line' : 'bar'
  const seriesColorsEnabled = config.kind !== 'arrow-plot' && config.kind !== 'waterfall' && !usesColorScale && !config.colorEncoding && plugin.settings.sections.includes('series')

  const visibleColorSeries = config.kind === 'confidence-line'
    ? seriesNames.filter((name) => configuredIntervalGroups(config).some((group) => group.main === name || group.showBounds && (group.upper === name || group.lower === name)))
    : seriesNames
  const seriesColorRows = (names: string[]) => <ul className="series-color-overview">{names.map((name) => {
    const color = seriesColor(name)
    const label = seriesColorSourceLabel(config, name)
    const displayName = seriesDisplayName(name)
    return <li key={name}><button type="button" aria-label={`Настроить цвет ряда ${displayName}`} aria-description={label} onClick={() => onOpenSeriesColor?.(name)}>
      <span className="series-color-sample" style={{ backgroundColor: color }} role="img" aria-label={color}/>
      <span className="series-color-overview-name">{displayName}</span>
      <small>{label}</small>
    </button></li>
  })}</ul>

  const paletteEditor = <>
      {config.kind === 'sankey' && <small>Новая палитра заменяет цвета узлов.</small>}
      <PalettePresets selected={originalPalette?.name ?? config.paletteName} current={previewPalette(paletteColors)}
        colors={(palette) => previewPalette(palette.colors)}
        onSelect={(palette) => {
          if (palette.id === 'mono') applyMonochrome(undefined, shadeCount, false)
          else if (palette.id === 'diverging') applyGradient(undefined, shadeCount, false)
          else selectPalette(palette.id, [...palette.colors])
        }}
        onRandom={() => selectPalette('random', randomPalette(paletteColors.length))}
        onReverse={paletteColors.length > 1 ? reversePalette : undefined}
        onReset={originalPalette ? () => patch({ ...palettePatch(originalPalette.colors), ...restorePalette(originalPalette) }) : undefined}
      >
      {config.paletteName === 'mono' && <div className="palette-gradient-editor">
        <label>Число оттенков<NumberInput min={1} max={maxShadeCount} step={1} value={config.paletteMonoSteps ?? paletteColors.length} onValueChange={(steps) => applyMonochrome(undefined, steps)}/></label>
        <label>Базовый цвет<div className="palette-base-color">
          <ColorControl value={config.paletteBaseColor ?? '#596273'} swatches={pickerSwatches} onChange={applyMonochrome}/>
          <span aria-label="Предпросмотр оттенков">{paletteColors.map((color, index) => <i style={{ background: color }} key={index}/>)}</span>
        </div></label>
      </div>}
      {config.paletteName === 'diverging' && <div className="palette-gradient-editor">
      <label>Число оттенков<NumberInput min={1} max={maxShadeCount} step={1} value={config.paletteGradientSteps ?? paletteColors.length} onValueChange={(steps) => applyGradient(undefined, steps)}/></label>
      <div className="palette-gradient-preview" aria-label="Предпросмотр градиента" style={{ background: `linear-gradient(to right, ${(config.paletteGradientColors ?? defaultGradientColors).join(', ')})` }}/>
      <div className="palette-gradient-colors" style={{ gridTemplateColumns: `repeat(${(config.paletteGradientColors ?? defaultGradientColors).length}, minmax(0, 1fr))` }}>
        {(config.paletteGradientColors ?? defaultGradientColors).map((color, index, anchors) => <label key={index}>{index === 0 ? 'Начальный' : index === anchors.length - 1 ? 'Конечный' : 'Средний'} цвет<ColorControl value={color} swatches={pickerSwatches} onChange={(color) => updateGradientColor(index, color)}/></label>)}
      </div>
      <button type="button" className="palette-middle-toggle" onClick={() => {
        const anchors = config.paletteGradientColors ?? defaultGradientColors
        applyGradient(anchors.length === 2 ? [anchors[0], mixColor(anchors[0], anchors[1], .5), anchors[1]] : [anchors[0], anchors[2]])
      }}>{(config.paletteGradientColors ?? defaultGradientColors).length === 2 ? '＋ Добавить средний цвет' : 'Убрать средний цвет'}</button>
    </div>}<div className="palette-custom-editor">
      <div className="custom-palette"
        onPointerDownCapture={(event) => {
          if (!event.isPrimary || event.button !== 0 || paletteColors.length < 2) return
          const item = (event.target as HTMLElement).closest('.hero-color-trigger')?.closest<HTMLElement>('[data-palette-index]')
          if (!item || !event.currentTarget.contains(item)) return
          palettePress.current = { item, index: Number(item.dataset.paletteIndex), pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        }}
        onPointerMoveCapture={(event) => {
          const press = palettePress.current
          if (!press || press.pointerId !== event.pointerId || !(event.buttons & 1)) return
          if (!press.item.hasPointerCapture(event.pointerId)) {
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return
            press.item.setPointerCapture(event.pointerId)
          }
          const to = paletteIndexAtPointer(event) ?? press.index
          setPaletteDrag((current) => current?.to === to && current.from === press.index ? current : { from: press.index, to })
        }}
        onPointerUpCapture={(event) => {
          const press = palettePress.current
          if (!press || press.pointerId !== event.pointerId) return
          const to = paletteIndexAtPointer(event)
          if (press.item.hasPointerCapture(event.pointerId) && to != null) movePaletteColor(press.index, to)
          clearPalettePress()
        }}
        onPointerCancel={clearPalettePress}
        onPointerLeave={(event) => {
          const press = palettePress.current
          if (press?.pointerId === event.pointerId && !press.item.hasPointerCapture(event.pointerId)) clearPalettePress()
        }}
        onLostPointerCapture={(event) => { if (event.target === palettePress.current?.item) clearPalettePress() }}>
        {paletteColors.map((color, index, colors) => <span key={index} data-palette-index={index} data-dragging={paletteDrag?.from === index || undefined} data-drop-target={paletteDrag?.to === index && paletteDrag.from !== index || undefined}
          onKeyDownCapture={(event) => {
            if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || !(event.target as HTMLElement).matches('.hero-color-trigger')) return
            const to = index + (event.key === 'ArrowLeft' ? -1 : 1)
            if (to < 0 || to >= colors.length) return
            event.preventDefault()
            event.stopPropagation()
            movePaletteColor(index, to)
            event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-palette-index="${to}"] .hero-color-trigger`)?.focus()
          }}>
        <ColorControl compact title={`Цвет палитры ${index + 1}`} value={color} swatches={pickerSwatches} onChange={(nextColor) => { const next = [...colors]; next[index] = nextColor; editPalette(next) }}/>
        {colors.length > 1 && <button type="button" className="palette-remove" aria-label={`Удалить цвет ${index + 1}`} title={`Удалить цвет ${index + 1}`} onClick={() => editPalette(colors.filter((_, current) => current !== index))}>×</button>}
        <small className="palette-position" aria-hidden="true">{index + 1}</small>
      </span>)}{paletteColors.length < 24 && <button type="button" aria-label="Добавить цвет" title="Добавить цвет" onClick={() => editPalette([...paletteColors, '#777580'])}>＋</button>}</div>
    </div></PalettePresets>
  </>

  return <>
    {category === 'chart' && usesColorScale && <details className={`settings-group color-scale-settings${map ? ' color-encoding-settings' : ''}`} open={!calendar}>
      <summary>Цветовая шкала</summary>
      <div>
        {map && table && <ColorEncodingMode table={table} config={config} onChange={onChange}/>}
        {map && config.colorEncoding
          ? table && <ColorEncodingSettings table={table} config={config} plugin={plugin} onChange={onChange} palette={paletteEditor}/>
          : <HeatmapColorFields config={config} onChange={onChange} shared={sharedHeatmapColors}/>}
      </div>
    </details>}
{category === 'chart' && <>
    {butterfly && <details className="settings-group butterfly-layout-settings"><summary>Компоновка</summary><div>
      {butterflyLayoutControl}
      <button type="button" className="reset-element" onClick={() => patch({ butterflyCategoryPosition: 'center' })}>Сбросить компоновку</button>
    </div></details>}
    {marimekko && <MarimekkoLayoutSettings config={config} patch={patch}/>}
    {areaLayout && !stream && <details className="settings-group area-layout-settings"><summary>Компоновка</summary><div>
      <AreaMissingField config={config} patch={patch}/>
    </div></details>}
    {config.kind === 'waterfall' && <details className="settings-group waterfall-colors"><summary>Цвета</summary><div>{([['waterfallIncreaseColor', 'Рост', '#36a476'], ['waterfallDecreaseColor', 'Снижение', '#db5a5a'], ['waterfallStartColor', 'Начало', '#1923e3'], ['waterfallTotalColor', 'Итог', '#1923e3']] as const).map(([key, label, fallback]) => <label key={key}>{label}<ColorControl title={`Цвет: ${label}`} value={config[key] ?? fallback} swatches={pickerSwatches} onChange={(value) => onChange(setWaterfallRoleColor(table, config, key, value))}/></label>)}</div></details>}
    {(areaLayout || interval) && <details className="settings-group fill-settings"><summary>Заливка</summary><div>
      <PercentControl label="Непрозрачность заливки, %" min={0} max={100}
        value={Math.round((interval ? config.intervalFillOpacity ?? .18 : config.areaFillOpacity ?? 1) * 1000) / 10}
        onValueChange={(value) => patch(interval ? { intervalFillOpacity: value / 100 } : { areaFillOpacity: value / 100 })}/>
    </div></details>}
    {(dataColors || seriesColorsEnabled) && <details className={`settings-group palette-settings${dataColors ? ' color-encoding-settings' : ''}`}><summary>{scatter || canDistributeLineColors ? 'Цвета и палитра' : 'Цвета'}</summary><div>
      {table && scatter && <ScatterColorField config={config} columns={columns} table={table} onChange={onChange}/>}
      {dataColors && !scatter && <ColorEncodingMode table={table} config={config} onChange={onChange} target={colorEncodingTarget}/>}
      {canDistributeLineColors && !config.colorEncoding && <div className="line-color-distribution">
        <label>Распределение цветов<select value={colorDistribution ?? ''} onChange={(event) => patch({
          lineColorDistribution: (event.target.value || undefined) as ChartConfig['lineColorDistribution'],
        })}>
          <option value="">По порядку рядов</option>
          <option value="first">По первому значению</option>
          <option value="last">По последнему значению</option>
          <option value="direction">По направлению изменения</option>
          <option value="change">По величине изменения</option>
        </select></label>
        {(colorDistribution === 'first' || colorDistribution === 'last') && <small className="settings-note">Цвета идут от меньшего значения к большему по первому или последнему наблюдению в видимом диапазоне.</small>}
        {(colorDistribution === 'direction' || colorDistribution === 'change') && <>
          <small className="settings-note">Сравниваются первое и последнее значения каждого ряда в видимом диапазоне.{colorDistribution === 'change' && ' Чем больше изменение, тем ближе цвет к крайнему образцу палитры.'}</small>
          <div className="line-change-colors">
            {Object.entries(lineChangeColors(config)).map(([key, color]) => <span key={key}>
              <i className="series-color-sample" style={{ backgroundColor: color }} aria-hidden="true"/>
              {{ decrease: 'Снижение', neutral: 'Без изменений', increase: 'Рост' }[key]}
            </span>)}
          </div>
        </>}
      </div>}
      {dataColors && config.colorEncoding && <ColorEncodingSettings table={table} config={config} plugin={plugin} onChange={onChange} palette={paletteEditor} target={colorEncodingTarget}/>}
      {distribution && table && <DistributionColorFields config={config} table={table} onChange={onChange}/>}
      {interval && <IntervalColorFields config={config} patch={patch} swatches={pickerSwatches}/>}
      {treemapNodes && treemapNodes.length > 0 && <TreemapColorSettings config={config} nodes={treemapNodes} swatches={pickerSwatches} onChange={onChange}/>}
      {pairedComparison && config.kind !== 'arrow-plot' && <PairedComparisonColorFields config={config} patch={patch}/>}
      {config.kind === 'seasonal-line' && table && !config.colorEncoding && <SeasonalColorFields config={config} table={table} patch={patch}/>}
      {seriesColorsEnabled && <>
      {slope && !colorDistribution && <fieldset><legend>Окраска линий</legend>
        <SettingsCheckbox isSelected={config.slopeColorByChange ?? false} onChange={(slopeColorByChange) => patch({ slopeColorByChange })}>Цвет по направлению изменения</SettingsCheckbox>
        {config.slopeColorByChange && <>
          <label>Рост<ColorControl title="Цвет роста" value={config.slopeIncreaseColor ?? '#168a72'} onChange={(slopeIncreaseColor) => patch({ slopeIncreaseColor })}/></label>
          <label>Снижение<ColorControl title="Цвет снижения" value={config.slopeDecreaseColor ?? '#db5a5a'} onChange={(slopeDecreaseColor) => patch({ slopeDecreaseColor })}/></label>
          <label>Без изменения<ColorControl title="Цвет без изменения" value={config.slopeNeutralColor ?? '#777580'} onChange={(slopeNeutralColor) => patch({ slopeNeutralColor })}/></label>
          <button type="button" className="reset-element" onClick={() => patch({ slopeColorByChange: false, slopeIncreaseColor: '#168a72', slopeDecreaseColor: '#db5a5a', slopeNeutralColor: '#777580' })}>Сбросить цвета изменения</button>
          <small>Цвета рядов применяются к рядам, у которых есть только одна точка.</small>
        </>}
      </fieldset>}
      {isPanel && seriesNames.length > 0 && config.kind !== 'waterfall' && config.kind !== 'sankey' && <small className="settings-note">Изменение цвета применяется к одноимённым рядам во всей сетке.</small>}
      {onOpenSeriesColor && !distributionColorByCategory && seriesNames.length > 0 && <>
        <div className="palette-custom-heading"><strong>Цвета рядов</strong></div>
        {butterflySides ? (['left', 'right'] as const).map((side) => <fieldset key={side}>
          <legend>{side === 'left' ? 'Левая сторона' : 'Правая сторона'}</legend>
          {seriesColorRows(seriesNames.filter((name) => butterflySides[side].includes(name)))}
        </fieldset>) : seriesColorRows(visibleColorSeries)}
      </>}
      {config.kind === 'sankey' && table
        ? <SankeyColorSettings config={config} table={table} onChange={onChange} palette={paletteEditor} selectedNode={selectedSankeyNode}/>
        : paletteEditor}</>}</div></details>}
    {config.kind !== 'dual-axis' && (nativeBar || butterfly || marimekko || waterfall) &&
      <BarLayoutSettings config={config} names={seriesNames} xKind={xKind} onChange={onChange}>
        {waterfall && <fieldset><legend>Данные и масштаб</legend><WaterfallDataSettings config={config} onChange={patch}/></fieldset>}
      </BarLayoutSettings>}
{waterfall && <>
  <details className="settings-group waterfall-totals-settings">
    <summary>Итоги</summary>
    <div>
      <WaterfallTotalFields config={config} table={table} onChange={patch}/>
    </div>
  </details>
  <details className="settings-group waterfall-connectors">
    <summary>Соединители</summary>
    <div>
      <WaterfallConnectorSettings config={config} swatches={pickerSwatches} onChange={patch}/>
    </div>
  </details>
</>}
</>}{(visibleSections[category] ?? []).filter((section): section is Exclude<Section, 'series' | 'annotations'> => section !== 'series' && section !== 'annotations' && plugin.settings.sections.includes(section)).filter((section) => config.kind !== 'dual-axis' || section !== 'grid' || axisTarget === 'common').map((section) => sections[section])}</>
}
