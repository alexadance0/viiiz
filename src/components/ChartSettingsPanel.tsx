import { PercentControl } from './PercentControl'
import { RichTextSelectionContext } from './RichTextSelectionContext'
import { BarLayoutSettings } from './BarLayoutSettings'
import { dualAxisLayerConfig, dualAxisSettings, dualAxisSide } from '../features/chart-types/dual-axis/config'
import { DualAxisAxesSettings, DualAxisLegendSettings, type DualAxisTarget } from './DualAxisSettings'
import { isMapChart } from '../features/chart-types/map/catalog'
import { isCompositionChart, isScatterChart, isBarChart, isPairedComparisonChart, supportsValueLabelsAboveGrid } from '../core/chartKinds'
import { getSeriesColor } from '../core/seriesColor'
import { Fragment, useContext, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Tabs } from '@heroui/react'
import { ArrowRightLeft, Shuffle } from 'lucide-react'
import type { ChartConfig, ChartElementSelection, ChartPlugin, ChartSettingsCapabilities, ChartTextStyle, DataTable, TimeFrequency } from '../core/types'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { TextStyleEditor } from './TextStyleEditor'
import { HeatmapSettings } from './HeatmapSettings'
import { ColorEncodingMode, ColorEncodingSettings } from './ColorEncodingSettings'
import { PalettePresets } from './PalettePresets'
import { isNativeBarKind } from '../features/chart-types/bar/compiler'
import { ColorControl } from './PickerControls'
import { AxisScaleFields } from './AxisScaleSettings'
import { LegendAppearanceFields } from './LegendAppearanceFields'
import { SettingsCheckbox } from './SettingsCheckbox'
import { SettingHelp, SettingLabel } from './SettingHelp'
import './LegendSettings.css'
import { textFonts } from '../core/textFonts'
import { contrastText } from '../core/color'
import { applyChartTextStyle, canvasThemeColors, updateChartTextStyle, updateChartTextContent } from '../core/chartTextStyle'
import { ValueLabelFields } from './ValueLabelSelectionControls'
import { mixColor, randomPalette, gradientPalette, DEFAULT_GRADIENT_COLORS as defaultGradientColors } from '../core/colorPalettes'
import { DEFAULT_COMPOSITION_SPACING } from '../entities/chart/model/defaults'
import { SEASONAL_OTHERS_LEGEND_ITEM_ID, SEASONAL_OTHERS_LEGEND_LABEL } from '../core/legend'
import type { SettingsCategory } from './SettingsCategoryTabs'

interface Props {
  isPanel?: boolean
  category: SettingsCategory
  config: ChartConfig
  plugin: ChartPlugin
  table?: DataTable
  columns?: string[]
  seriesColors?: Record<string, string>
  seriesNames: string[]
  valueLabels: ChartElementSelection[]
  xKind: 'date' | 'number' | 'other'
  dualAxisTarget?: DualAxisTarget
  onDualAxisTargetChange?(target: DualAxisTarget): void
  frequency?: TimeFrequency
  onChange(config: ChartConfig): void
  directLabelControlsRef?(host: HTMLDivElement | null): void
}

type Section = ChartSettingsCapabilities['sections'][number]
type TextStyleKey = 'titleText' | 'subtitleText' | 'axisTitleText' | 'axisLabelText' | 'legendText' | 'valueText' | 'noteText' | 'sourceText' | 'xAxisTitleText' | 'yAxisTitleText' | 'xAxisLabelText' | 'yAxisLabelText'
const fontWeight = (name: string) => /thin/i.test(name) ? 100 : /extra.?light/i.test(name) ? 200 : /light/i.test(name) ? 300 : /medium/i.test(name) ? 500 : /semi.?bold/i.test(name) ? 600 : /extra.?bold/i.test(name) ? 800 : /black|heavy/i.test(name) ? 900 : /bold/i.test(name) ? 700 : 400
const fontFamilyName = (fileName: string) => fileName.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/(thin|extra.?light|light|regular|normal|medium|semi.?bold|extra.?bold|bold|black|heavy|italic|oblique)/ig, '').replace(/[-_]+/g, ' ').replace(/["'\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)
const monochromePalette = (base: string) => [mixColor(base, '#000000', .42), mixColor(base, '#000000', .2), base, mixColor(base, '#ffffff', .25), mixColor(base, '#ffffff', .5), mixColor(base, '#ffffff', .7)]
const defaultText = (size: number, weight = 400, color = '#2b2b2b'): ChartTextStyle => ({ fontFamily: 'Onest, sans-serif', size, color, weight, italic: false, lineHeight: 120, align: 'left' })

function SeriesLegendItemSettings({ name, config, onChange }: { name: string; config: ChartConfig; onChange(values: Partial<ChartConfig['seriesStyles'][string]>): void }) {
  const style = config.seriesStyles[name]
  const visible = style?.showLegendItem ?? true
  return <div className={`series-label-card${visible ? '' : ' disabled'}`}>
    <SettingsCheckbox className="series-label-toggle" isSelected={visible} onChange={(showLegendItem) => onChange({ showLegendItem })}><strong>{style?.legendLabel?.trim() || name}</strong></SettingsCheckbox>
    {visible && <label>Подпись<input className="text-input" value={style?.legendLabel ?? ''} placeholder={name} onChange={(event) => onChange({ legendLabel: event.target.value })}/></label>}
  </div>
}

function SeriesDirectLabelSettings({ name, config, defaultVisible = true, onChange }: { name: string; config: ChartConfig; defaultVisible?: boolean; onChange(values: Partial<ChartConfig['seriesStyles'][string]>): void }) {
  const style = config.seriesStyles[name]
  const visible = style?.showDirectLabel ?? defaultVisible
  const lineMode = style?.showLegendLine == null ? 'auto' : style.showLegendLine ? 'on' : 'off'
  return <div className={`series-label-card${visible ? '' : ' disabled'}`}>
    <SettingsCheckbox className="series-label-toggle" isSelected={visible} onChange={(showDirectLabel) => onChange({ showDirectLabel })}><strong>{name}</strong></SettingsCheckbox>
    {visible && <>
      <label>Подпись<input className="text-input" value={style?.legendLabel ?? ''} placeholder={name} onChange={(event) => onChange({ legendLabel: event.target.value })}/></label>
      <label>Примечание<textarea rows={2} value={style?.legendNote ?? ''} placeholder="Необязательное примечание · Enter для переноса" onChange={(event) => onChange({ legendNote: event.target.value })}/></label>
      <TextStyleEditor label="Индивидуальный стиль" value={style?.directLabelText ?? config.directLabelText ?? config.legendText} customFonts={config.customFonts} onChange={(directLabelText) => onChange({ directLabelText })}/>
      {style?.directLabelText && <button type="button" className="reset-element compact" onClick={() => onChange({ directLabelText: undefined })}>Использовать общий стиль</button>}
      {config.kind !== 'stream-graph' && <label>Выноска<select value={lineMode} onChange={(event) => onChange({ showLegendLine: event.target.value === 'auto' ? undefined : event.target.value === 'on' })}><option value="auto">Общая настройка</option><option value="on">Всегда</option><option value="off">Выключена</option></select></label>}
    </>}
  </div>
}

export function ChartSettingsPanel({ isPanel = false, category, config, plugin, seriesNames, seriesColors, table, columns = [], valueLabels, xKind, frequency, dualAxisTarget, onDualAxisTargetChange, onChange, directLabelControlsRef }: Props) {
  const richSelection = useContext(RichTextSelectionContext)?.selection
  const selectedFragment = (key: TextStyleKey) => richSelection && richSelection.field.replace(/^composition-/, '') === key.replace(/Text$/, '') ? richSelection : null
  const textStyle = (key: 'titleText' | 'subtitleText' | 'noteText' | 'sourceText') => { const selected = selectedFragment(key); return selected ? { ...selected.style, align: config[key].align, lineHeight: config[key].lineHeight } : config[key] }
  const [localDualAxisTarget, setLocalDualAxisTarget] = useState<DualAxisTarget>('common')
  const axisTarget = dualAxisTarget ?? localDualAxisTarget
  const [selectedValueLabelKey, setSelectedValueLabelKey] = useState('')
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
  const legendMode = config.showDirectLabels && config.kind !== 'dual-axis' ? 'direct' : config.showLegend ? 'standard' : 'none'
  const pickerSwatches = config.palette?.length ? config.palette : [config.color]
  const distribution = plugin.settings.features.distributionLayout
  const dualBars = config.kind === 'dual-axis' && (dualAxisSettings(config).left.type === 'bar' || dualAxisSettings(config).right.type === 'bar')
  const barChart = plugin.settings.features.barLayout || dualBars
  const pairedComparison = isPairedComparisonChart(config.kind)
  const horizontalComparison = (config.dumbbellOrientation ?? 'horizontal') === 'horizontal'
  const horizontalBar = config.kind !== 'dual-axis' && (plugin.category === 'bar-horizontal' || (barChart && config.barOrientation === 'horizontal') || (distribution && (config.distributionOrientation ?? 'horizontal') === 'horizontal'))
  const verticalCategoryAxis = horizontalBar || config.kind === 'heatmap'
  const butterflyLayoutControl = <label>Положение категорий<select value={config.butterflyCategoryPosition ?? 'center'} onChange={(event) => {
    const butterflyCategoryPosition = event.target.value as NonNullable<ChartConfig['butterflyCategoryPosition']>
    patch({ butterflyCategoryPosition, ...(butterflyCategoryPosition === 'center' ? {} : { yAxisPosition: butterflyCategoryPosition }) })
  }}><option value="center">По центру, между сторонами</option><option value="left">Слева от графика</option><option value="right">Справа от графика</option></select></label>
  const scatter = isScatterChart(config.kind)
  const histogram = config.kind === 'histogram'
  const labelsShown = scatter ? config.scatterShowLabels ?? config.showValues : histogram ? (config.distributionHistogramLabels ?? 'none') !== 'none' : distribution ? config.distributionShowLabels ?? false : config.kind === 'slope' ? config.slopeShowValues ?? true : config.showValues
  const slope = config.kind === 'slope'
  const setLegendMode = (mode: 'none' | 'standard' | 'direct') => patch({ showLegend: mode === 'standard', showDirectLabels: mode === 'direct' })
  const legendTabs = [['none', 'Без легенды'], ['standard', 'Обычная'], ...(!plugin.settings.features.directLabels ? [] : [['direct', config.kind === 'stream-graph' ? 'Внутри областей' : horizontalBar ? 'Над рядами' : config.yAxisPosition === 'right' ? 'Слева у рядов' : 'Справа у рядов']])] as const
  const updateSeriesLegend = (name: string, values: Partial<ChartConfig['seriesStyles'][string]>) => patch({ seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], ...values } } })
  const updateLegendItem = (id: string, values: NonNullable<ChartConfig['legendItemOverrides']>[string]) => patch({ legendItemOverrides: { ...config.legendItemOverrides, [id]: { ...config.legendItemOverrides?.[id], ...values } } })
  const seasonalAccents = new Set(config.seasonalAccentYears ?? [])
  const standardSeriesNames = config.kind === 'seasonal-line'
    ? [...seriesNames.filter((name) => seasonalAccents.has(name)), ...seriesNames.filter((name) => !seasonalAccents.has(name) && config.seriesStyles[name]?.color != null)]
    : seriesNames
  const seasonalOthers = config.kind === 'seasonal-line' && seriesNames.some((name) => !seasonalAccents.has(name) && config.seriesStyles[name]?.color == null)
  const selectedValueLabel = valueLabels.find((label) => label.key === selectedValueLabelKey)
  const updateValueLabel = (values: Partial<ChartConfig['elementStyles'][string]>) => selectedValueLabel && patch({ elementStyles: { ...config.elementStyles, [selectedValueLabel.key]: { ...config.elementStyles[selectedValueLabel.key], ...values } } })
  useEffect(() => { config.customFonts?.forEach(({ name, dataUrl, weight = 400, style = 'normal' }) => { if (!document.fonts.check(`${style} ${weight} 12px "${name}"`)) new FontFace(name, `url(${dataUrl})`, { weight: String(weight), style }).load().then((font) => document.fonts.add(font)).catch(() => undefined) }) }, [config.customFonts])
  useEffect(() => { if (selectedValueLabelKey && !selectedValueLabel) setSelectedValueLabelKey('') }, [selectedValueLabel, selectedValueLabelKey])
  useEffect(() => { if (!plugin.settings.features.directLabels && config.showDirectLabels) onChange({ ...config, showDirectLabels: false, ...(config.kind === 'dual-axis' ? { showLegend: true } : {}) }) }, [config, onChange, plugin.settings.features.directLabels])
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
  const applyPalette = (name: string, colors: string[], reversed = false) => patch({ paletteName: name, paletteReversed: reversed, palette: colors, color: colors[0], seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([series, style]) => { const { color: _color, ...rest } = style; return [series, rest] })) })
  const applyMonochrome = (base = config.paletteBaseColor ?? '#596273') => {
    const colors = config.paletteName === 'mono' && config.paletteReversed ? monochromePalette(base).toReversed() : monochromePalette(base)
    patch({ paletteName: 'mono', paletteReversed: config.paletteName === 'mono' && config.paletteReversed, paletteBaseColor: base, palette: colors, color: colors[0], seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([series, style]) => { const { color: _color, ...rest } = style; return [series, rest] })) })
  }
  const applyGradient = (anchors = config.paletteGradientColors ?? defaultGradientColors, steps = config.paletteGradientSteps ?? 7) => {
    const colors = gradientPalette(anchors, steps)
    patch({ paletteName: 'diverging', paletteReversed: false, paletteGradientSteps: colors.length, paletteGradientColors: anchors, palette: colors, color: colors[0], seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([series, style]) => { const { color: _color, ...rest } = style; return [series, rest] })) })
  }
  const updateGradientColor = (index: number, color: string) => {
    const anchors = [...(config.paletteGradientColors ?? defaultGradientColors)] as NonNullable<ChartConfig['paletteGradientColors']>
    anchors[index] = color
    applyGradient(anchors)
  }
  const paletteColors = config.palette?.length ? config.palette : [config.color]
  const movePaletteColor = (from: number, to: number) => {
    if (from === to || to < 0 || to >= paletteColors.length) return
    const colors = [...paletteColors]
    colors.splice(to, 0, colors.splice(from, 1)[0])
    applyPalette('custom', colors)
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
    else applyPalette(config.paletteName ?? 'custom', paletteColors.toReversed(), !config.paletteReversed)
  }
  const resetSection = (section: 'grid' | 'headings' | 'axes' | 'legend' | 'values' | 'credits' | 'bars') => {
    const dark = contrastText(config.canvasBackground ?? '#ffffff', 4.5) === '#ffffff' ? canvasThemeColors.dark : undefined
    const text = (size: number, weight?: number, color?: string) => defaultText(size, weight, dark ? color === '#666666' ? dark.muted : dark.text : color)
    if (section === 'grid') patch({ showHorizontalGrid: true, showVerticalGrid: false, gridColor: dark?.grid ?? '#d9d7df', gridWidth: 1, gridType: 'solid', showZeroLine: false, zeroLineColor: '#8a8791', zeroLineWidth: 1, zeroLineType: 'solid' })
    if (section === 'headings') patch({ showTitle: true, showSubtitle: true, titleText: text(isPanel ? 20 : 42, 700), subtitleText: text(isPanel ? 14 : 25, 400, '#666666'), titleHtml: undefined, subtitleHtml: undefined })
    if (section === 'axes') patch({ xAxisPosition: 'bottom', yAxisPosition: 'left', categoryAxisLabelAlignment: 'plot', valueAxisLabelPlacement: 'outside', showXAxisTitle: false, showYAxisTitle: false, showXAxisLabels: true, showYAxisLabels: true, showXAxisLine: true, showYAxisLine: false, showXTicks: true, showYTicks: false, tickLength: DEFAULT_COMPOSITION_SPACING.tickLength, axisLineColor: dark?.axis ?? '#55515e', axisLineWidth: 1, axisLineType: 'solid', xAxisTitleGap: DEFAULT_COMPOSITION_SPACING.xAxisLabelTitle, yAxisTitleGap: DEFAULT_COMPOSITION_SPACING.yAxisLabelTitle, xAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel, yAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel, yAxisScaleType: 'linear', xAxisTitleText: text(20, 600), yAxisTitleText: text(20, 600), xAxisLabelText: text(18, 400, '#555555'), yAxisLabelText: text(18, 400, '#555555') })
    if (section === 'legend') patch({ directLabelWrap: undefined, directLabelMaxWidth: undefined, directLabelPositions: undefined, showLegend: config.kind === 'dual-axis', ...(config.kind === 'dual-axis' ? { dualAxis: { ...dualAxisSettings(config), legendLayout: 'split' as const, legendLabels: 'groups' as const, legendSideLabels: true } } : {}), showDirectLabels: false, legendPosition: 'top', legendLabelColorByCategory: false, legendText: text(19), directLabelText: text(19, 600), directLabelGap: DEFAULT_COMPOSITION_SPACING.directLabelPlot, showDirectLabelLines: false, directLabelLineWidth: 1, directLabelLineType: 'solid', legendItemOverrides: undefined, seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([name, style]) => { const { legendLabel: _label, showLegendItem: _legend, legendNote: _note, showDirectLabel: _show, directLabelText: _text, showLegendLine: _line, ...rest } = style; return [name, rest] })) })
    if (section === 'values') patch({ showValues: false, scatterShowLabels: false, scatterLabelField: '', scatterLabelPosition: 'right', distributionShowLabels: false, distributionLabelField: '', distributionLabelPosition: undefined, distributionHistogramLabels: 'none', slopeShowValues: false, valueText: text(17, 600), valueLabelPosition: 'auto', valueLabelAutoContrast: true, valueLabelHideOverlap: false, barValueLabelAbsorption: false, barValueLabelInsidePosition: 'end', barValueLabelOutsidePosition: 'end', barValueLabelAbsorptionPadding: 10, waterfallLabelContent: 'change', waterfallSignMode: 'negative-only', waterfallPositivePrefix: '', waterfallNegativePrefix: '', waterfallShowTotalValue: true, waterfallLabelGap: 6, treemapShowGroupValues: false, treemapShowLeafValues: false, treemapGroupText: text(16, 700), treemapLeafText: text(14, 400) })
    if (section === 'credits') patch({ showNote: true, showSource: true, noteText: text(isPanel ? 12 : 18, 400, '#666666'), sourceText: text(isPanel ? 12 : 18, 400, '#666666'), noteHtml: undefined, sourceHtml: undefined })
    if (section === 'bars') patch({ barFillColor: undefined, barFillOpacity: 1, barWidth: 68, barBorderColor: undefined, barBorderWidth: 0, barBorderRadius: 0, barSeriesGap: 30, barCategorySort: 'none', barCategorySortSeries: '', ...(config.kind === 'butterfly' ? { butterflyCategoryPosition: 'center' } : {}) })
  }

  const zeroLineScale = config.kind === 'dual-axis' ? dualAxisLayerConfig(config, dualAxisSettings(config).gridSide) : config
  const zeroLineDisabled = zeroLineScale.yAxisScaleType === 'log'

  const sections: Record<Exclude<Section, 'series' | 'annotations'>, React.ReactNode> = {
    grid: <details className="settings-group grid-settings" key="grid"><summary>Линии сетки</summary><div>
      <SettingsCheckbox isDisabled={config.kind === 'dual-axis' && dualAxisSettings(config).tickAlignment === 'independent'} isSelected={config.kind === 'dual-axis' && dualAxisSettings(config).tickAlignment === 'independent' ? false : config.showHorizontalGrid} onChange={(showHorizontalGrid) => patch({ showHorizontalGrid })}>Горизонтальные линии</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showVerticalGrid} onChange={(showVerticalGrid) => patch({ showVerticalGrid })}>Вертикальные линии</SettingsCheckbox>
      <label>Тип линии<select value={config.gridType} onChange={(event) => patch({ gridType: event.target.value as ChartConfig['gridType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label>
      <label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.gridWidth} onValueChange={(gridWidth) => patch({ gridWidth })}/></label>
      <label>Цвет<ColorControl value={config.gridColor} swatches={pickerSwatches} onChange={(gridColor) => patch({ gridColor })}/></label>
      {!distribution && config.kind !== 'bump' && config.kind !== 'marimekko' && <>
        <div className="settings-divider"/>
        <SettingsCheckbox ariaLabel="Выделить нулевую линию" isDisabled={zeroLineDisabled} isSelected={config.showZeroLine ?? false} onChange={(showZeroLine) => patch({ showZeroLine })}><SettingLabel clip="zero-line" text={config.kind === 'dual-axis' ? 'Подчёркивает ноль на шкале, по которой строится сетка.' : 'Подчёркивает ноль на оси, чтобы было видно, где положительные значения сменяются отрицательными.'}>Выделить нулевую линию</SettingLabel></SettingsCheckbox>
        {config.showZeroLine && !zeroLineDisabled && <>
          <div className="fred-grid zero-line-fields">
            <label>Цвет нулевой линии<ColorControl value={config.zeroLineColor ?? '#8a8791'} swatches={pickerSwatches} onChange={(zeroLineColor) => patch({ zeroLineColor })}/></label>
            <label>Толщина нулевой линии, px<OptionalNumberInput min={0.5} value={config.zeroLineWidth ?? 1} onValueChange={(value) => patch({ zeroLineWidth: value ?? 1 })}/></label>
          </div>
          <label>Тип нулевой линии<select value={config.zeroLineType ?? 'solid'} onChange={(event) => patch({ zeroLineType: event.target.value as ChartConfig['zeroLineType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label>
        </>}
      </>}
      <button type="button" className="reset-element" onClick={() => resetSection('grid')}>Сбросить раздел</button>
    </div></details>,
    text: <details className="settings-group general-text-settings" key="text"><summary>{config.multiples ? 'Шрифт и цвет всех надписей' : 'Общий стиль текста'}</summary><div>{config.multiples && <small>Изменения применяются к холсту, всем графикам и аннотациям. Размеры и начертания сохраняются при смене шрифта.</small>}
      <label>Шрифт всех надписей<select value={config.titleText.fontFamily} onChange={(event) => updateAllText({ fontFamily: event.target.value })}>{textFonts.map(([value, label]) => <option value={value} key={value}>{label}</option>)}{[...new Set(config.customFonts?.map((font) => font.name) ?? [])].map((name) => <option value={`"${name}", sans-serif`} key={name}>{name} · свой</option>)}</select></label>
      <label className="custom-font-upload">Добавить семейство шрифтов<input multiple type="file" accept=".woff,.woff2,.ttf,.otf" onChange={(event) => { void addFonts(event.target.files); event.currentTarget.value = '' }}/><span>＋ Выбрать Regular, Bold, Italic…</span></label>
      <small className="font-upload-hint">Можно выбрать несколько файлов одного семейства. Начертания определяются по именам файлов.</small>
      {!!config.customFonts?.length && <div className="custom-font-list">{config.customFonts.map((font, index) => <div className="custom-font-face" key={`${font.fileName ?? font.name}-${index}`}><div><input aria-label="Название семейства" value={font.name} style={{ fontFamily: `"${font.name}"`, fontWeight: font.weight ?? 400, fontStyle: font.style ?? 'normal' }} onChange={(event) => updateFontFace(index, { name: event.target.value.replace(/["'\\]/g, '').slice(0, 80) })}/><small>{font.fileName ?? 'Загруженный файл'}</small></div><select aria-label="Начертание" value={font.weight ?? 400} onChange={(event) => updateFontFace(index, { weight: Number(event.target.value) })}><option value="300">Light</option><option value="400">Regular</option><option value="500">Medium</option><option value="600">SemiBold</option><option value="700">Bold</option><option value="800">ExtraBold</option><option value="900">Black</option></select><button type="button" className={font.style === 'italic' ? 'active' : ''} title="Курсив" onClick={() => updateFontFace(index, { style: font.style === 'italic' ? 'normal' : 'italic' })}><i>К</i></button><button type="button" title="Удалить файл" onClick={() => patch({ customFonts: config.customFonts?.filter((_, current) => current !== index) })}>×</button></div>)}</div>}
      <label>Цвет всех надписей<ColorControl value={config.titleText.color} swatches={pickerSwatches} onChange={(color) => updateAllText({ color })}/></label>
    </div></details>,
    headings: <details className="settings-group heading-settings" key="headings"><summary>Заголовок и подзаголовок</summary><div>
      <SettingsCheckbox isSelected={config.showTitle ?? true} onChange={(showTitle) => patch({ showTitle, ...(showTitle && !config.title.trim() ? { title: 'Заголовок графика', titleHtml: undefined } : {}) })}>Показывать заголовок</SettingsCheckbox>
      {(config.showTitle ?? true) && <><label>Заголовок<textarea value={config.title} onChange={(event) => onChange(updateChartTextContent(config, 'title', event.target.value))}/></label><TextStyleEditor label={selectedFragment('titleText') ? 'Стиль заголовка · фрагмент' : 'Стиль заголовка'} rich value={textStyle('titleText')} customFonts={config.customFonts} onChange={(value) => updateText('titleText', value)} align/></>}
      <SettingsCheckbox isSelected={config.showSubtitle ?? true} onChange={(showSubtitle) => patch({ showSubtitle, ...(showSubtitle && !config.subtitle.trim() ? { subtitle: 'Подзаголовок графика', subtitleHtml: undefined } : {}) })}>Показывать подзаголовок</SettingsCheckbox>
      {(config.showSubtitle ?? true) && <><label>Подзаголовок<textarea value={config.subtitle} onChange={(event) => onChange(updateChartTextContent(config, 'subtitle', event.target.value))}/></label><TextStyleEditor label={selectedFragment('subtitleText') ? 'Стиль подзаголовка · фрагмент' : 'Стиль подзаголовка'} rich value={textStyle('subtitleText')} customFonts={config.customFonts} onChange={(value) => updateText('subtitleText', value)} align/></>}
      <button type="button" className="reset-element" onClick={() => resetSection('headings')}>Сбросить оформление раздела</button>
    </div></details>,
    axes: config.kind === 'dual-axis' ? <DualAxisAxesSettings target={axisTarget} onTargetChange={onDualAxisTargetChange ?? setLocalDualAxisTarget} key="axes" config={config} onChange={onChange} xKind={xKind} frequency={frequency}/> : <Fragment key="axes">
    <details className="settings-group axis-layout-settings"><summary>Положение и подписи</summary><div>
      {supportsValueLabelsAboveGrid(config) && config.showYAxisLabels !== false && (config.kind !== 'slope' || config.slopeShowYAxis) && <SettingsCheckbox ariaLabel="Подписи над линиями сетки" isSelected={config.valueAxisLabelPlacement === 'above-grid'} onChange={(enabled) => patch({ valueAxisLabelPlacement: enabled ? 'above-grid' : 'outside' })}><SettingLabel clip="grid-labels" text="Переносит числа шкалы из бокового поля над соответствующими линиями сетки.">Подписи над линиями сетки</SettingLabel></SettingsCheckbox>}
      {config.kind === 'butterfly' && butterflyLayoutControl}
      <label>Положение {horizontalBar ? 'горизонтальной оси значений' : 'оси X'}<select value={config.xAxisPosition} onChange={(event) => patch({ xAxisPosition: event.target.value as ChartConfig['xAxisPosition'] })}><option value="bottom">Снизу</option><option value="top">Сверху</option></select></label>
      <label>Положение {horizontalBar ? 'вертикальной оси категорий' : 'оси Y'}<select value={config.yAxisPosition} onChange={(event) => patch({ yAxisPosition: event.target.value as ChartConfig['yAxisPosition'] })}><option value="left">Слева</option><option value="right">Справа</option></select></label>
      {horizontalBar && <SettingsCheckbox ariaLabel="Категории и даты сверху вниз" isSelected={config.categoryAxisInverse ?? true} onChange={(categoryAxisInverse) => patch({ categoryAxisInverse })}><SettingLabel clip="category-order" text="Помещает первую категорию из таблицы сверху. При выключении порядок на оси разворачивается.">Категории и даты сверху вниз</SettingLabel></SettingsCheckbox>}
      <SettingsCheckbox isSelected={config.showXAxisTitle} onChange={(showXAxisTitle) => patch({ showXAxisTitle })}>Заголовок {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}</SettingsCheckbox>
      {config.showXAxisTitle && <label>Текст {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}<textarea rows={2} value={config.xAxisTitle} onChange={(event) => patch({ xAxisTitle: event.target.value })}/></label>}
      <SettingsCheckbox isSelected={config.showXAxisLabels ?? true} onChange={(showXAxisLabels) => patch({ showXAxisLabels })}>Подписи {horizontalBar ? 'вертикальной оси категорий' : 'оси X'}</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showYAxisTitle} onChange={(showYAxisTitle) => patch({ showYAxisTitle })}>Заголовок {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}</SettingsCheckbox>
      {config.showYAxisTitle && <label>Текст {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}<textarea rows={2} value={config.yAxisTitle} onChange={(event) => patch({ yAxisTitle: event.target.value })}/></label>}
      <SettingsCheckbox isSelected={config.showYAxisLabels ?? true} onChange={(showYAxisLabels) => patch({ showYAxisLabels })}>Подписи {horizontalBar ? 'горизонтальной оси значений' : 'оси Y'}</SettingsCheckbox>
      {verticalCategoryAxis && <label>Выравнивание категорий<select value={config.categoryAxisLabelAlignment ?? 'plot'} onChange={(event) => patch({ categoryAxisLabelAlignment: event.target.value as ChartConfig['categoryAxisLabelAlignment'] })}><option value="plot">По {config.yAxisPosition === 'left' ? 'правому' : 'левому'} краю — у графика</option><option value="outer">По {config.yAxisPosition === 'left' ? 'левому' : 'правому'} краю — по общей линии</option></select></label>}
    </div></details>
    <details className="settings-group axis-text-settings"><summary>Стиль текста осей</summary><div>
      <strong className="axis-settings-heading">{horizontalBar ? 'Вертикальная ось категорий' : 'Ось X'}</strong>
      <TextStyleEditor label={horizontalBar ? 'Заголовок вертикальной оси категорий' : 'Заголовок оси X'} value={config.xAxisTitleText ?? config.axisTitleText} customFonts={config.customFonts} onChange={(value) => updateText('xAxisTitleText', value)} align/>
      {(config.showXAxisLabels ?? true) && <TextStyleEditor label={horizontalBar ? 'Подписи категорий' : 'Подписи шкалы X'} value={config.xAxisLabelText ?? config.axisLabelText} customFonts={config.customFonts} onChange={(value) => updateText('xAxisLabelText', value)}/>}
      <strong className="axis-settings-heading">{horizontalBar ? 'Горизонтальная ось значений' : 'Ось Y'}</strong>
      <TextStyleEditor label={horizontalBar ? 'Заголовок горизонтальной оси значений' : 'Заголовок оси Y'} value={config.yAxisTitleText ?? config.axisTitleText} customFonts={config.customFonts} onChange={(value) => updateText('yAxisTitleText', value)} align/>
      {(config.showYAxisLabels ?? true) && (
        <TextStyleEditor label={horizontalBar ? 'Подписи значений на оси' : 'Подписи шкалы Y'} value={config.yAxisLabelText ?? config.axisLabelText} customFonts={config.customFonts} onChange={(value) => updateText('yAxisLabelText', value)}/>
      )}
    </div></details>
    <details className="settings-group axis-line-settings"><summary>Линии и засечки</summary><div>
      <SettingsCheckbox isSelected={config.showXAxisLine} onChange={(showXAxisLine) => patch({ showXAxisLine })}>Линия оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showYAxisLine} onChange={(showYAxisLine) => patch({ showYAxisLine })}>Линия оси Y</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showXTicks} onChange={(showXTicks) => patch({ showXTicks })}>Засечки на оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showYTicks} onChange={(showYTicks) => patch({ showYTicks })}>Засечки на оси Y</SettingsCheckbox>
      {(config.showXTicks || config.showYTicks) && <label>Длина засечек, px<NumberInput min="1" max="20" value={config.tickLength} onValueChange={(tickLength) => patch({ tickLength })}/></label>}
      <label>Тип линий осей<select value={config.axisLineType} onChange={(event) => patch({ axisLineType: event.target.value as ChartConfig['axisLineType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label>
      <label>Толщина осей, px<NumberInput min="0.5" max="8" step="0.5" value={config.axisLineWidth} onValueChange={(axisLineWidth) => patch({ axisLineWidth })}/></label>
      <label>Цвет осей<ColorControl value={config.axisLineColor} swatches={pickerSwatches} onChange={(axisLineColor) => patch({ axisLineColor })}/></label>
    </div></details>
    <details className="settings-group axis-scale-settings"><summary>Шкалы и диапазоны</summary><div>
      <AxisScaleFields config={config} xKind={xKind} frequency={frequency} distributionOrientation={distribution ? config.distributionOrientation ?? 'horizontal' : undefined} onChange={onChange}/>
      <button type="button" className="reset-element" onClick={() => resetSection('axes')}>Сбросить настройки осей</button>
    </div></details></Fragment>,
    'legend-values': <Fragment key="legend-values">
    {config.kind !== 'waffle' && !config.colorEncoding && <details className="settings-group legend-settings"><summary>Легенда</summary><div>
      {!slope && !isMapChart(config.kind) && config.kind !== 'heatmap' && config.kind !== 'calendar-heatmap' && config.kind !== 'treemap' && <><div className="legend-mode-label">Способ обозначения рядов <SettingHelp clip={plugin.settings.features.directLabels ? "legend-mode" : "legend-standard"} text={plugin.settings.features.directLabels ? "Обычная легенда перечисляет ряды отдельно. Прямые подписи размещают их названия рядом с данными." : "Легенда показывает, каким цветом обозначен каждый ряд."}/></div><Tabs className="settings-tabs legend-mode" selectedKey={legendMode} onSelectionChange={(key) => setLegendMode(String(key) as 'none' | 'standard' | 'direct')}>
        <Tabs.ListContainer><Tabs.List aria-label="Способ обозначения рядов">{legendTabs.map(([value, label]) => <Tabs.Tab id={value} key={value}><Tabs.Indicator/>{label}</Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
        <Tabs.Panel id="none">{null}</Tabs.Panel>
        <Tabs.Panel id="standard"><div className="legend-options">{config.kind === 'dual-axis' && <DualAxisLegendSettings config={config} onChange={onChange}/>}<LegendAppearanceFields value={config} sidePositions={config.kind !== 'dual-axis'} onChange={patch}/><TextStyleEditor label="Текст легенды" value={config.legendText} customFonts={config.customFonts} onChange={(value) => updateText('legendText', value)}/><div className="series-label-list"><span>Элементы легенды</span>{standardSeriesNames.map((name) => <SeriesLegendItemSettings name={name} config={config} onChange={(values) => updateSeriesLegend(name, values)} key={name}/>)}{seasonalOthers && <div className={`series-label-card${config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]?.visible === false ? ' disabled' : ''}`}><SettingsCheckbox className="series-label-toggle" isSelected={config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]?.visible ?? true} onChange={(visible) => updateLegendItem(SEASONAL_OTHERS_LEGEND_ITEM_ID, { visible })}><strong>{config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]?.label?.trim() || SEASONAL_OTHERS_LEGEND_LABEL}</strong></SettingsCheckbox>{config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]?.visible !== false && <label>Подпись<input className="text-input" value={config.legendItemOverrides?.[SEASONAL_OTHERS_LEGEND_ITEM_ID]?.label ?? ''} placeholder={SEASONAL_OTHERS_LEGEND_LABEL} onChange={(event) => updateLegendItem(SEASONAL_OTHERS_LEGEND_ITEM_ID, { label: event.target.value })}/></label>}</div>}</div></div></Tabs.Panel>
        {plugin.settings.features.directLabels && <Tabs.Panel id="direct"><div className="legend-options direct-legend-options">
          <TextStyleEditor label={config.kind === 'stream-graph' ? 'Стиль подписей внутри областей' : horizontalBar ? 'Стиль подписей над рядами' : config.yAxisPosition === 'right' ? 'Стиль левых подписей' : 'Стиль правых подписей'} value={config.directLabelText ?? config.legendText} customFonts={config.customFonts} onChange={(directLabelText) => patch({ directLabelText })}/>
          <SettingsCheckbox isSelected={config.directLabelWrap ?? true} onChange={(directLabelWrap) => patch({ directLabelWrap })}>Переносить длинные названия на две строки</SettingsCheckbox>
          {(config.directLabelWrap ?? true) && <label>Ширина названия для переноса, px<NumberInput min="40" max="600" value={config.directLabelMaxWidth ?? 160} onValueChange={(directLabelMaxWidth) => patch({ directLabelMaxWidth })}/></label>}
          <small className="settings-note">Включите «Расположение подписей», чтобы переместить и закрепить название ряда.</small>
          <div className="direct-label-controls" ref={directLabelControlsRef}/>
          {config.kind !== 'stream-graph' && <><label><SettingLabel clip={horizontalBar ? "bar-label-gap" : "label-gap"} text={horizontalBar ? 'Увеличьте, если подписи над рядами близко к подзаголовку или столбцам.' : `Увеличьте, если подписи слишком близко к ${config.yAxisPosition === 'right' ? 'начальным' : 'последним'} точкам.`}>{horizontalBar ? 'Отступ от ряда' : 'Отступ от графика'}, px</SettingLabel><NumberInput aria-label={horizontalBar ? "Отступ от ряда, px" : "Отступ от графика, px"} min="4" max="80" value={config.directLabelGap ?? 14} onValueChange={(directLabelGap) => patch({ directLabelGap })}/></label>
          <SettingsCheckbox ariaLabel="Всегда показывать выноски" isSelected={config.showDirectLabelLines ?? false} onChange={(showDirectLabelLines) => patch({ showDirectLabelLines })}><SettingLabel clip="label-leaders" text="Выноски помогают связать подпись с рядом, если автоматическое расположение сдвинуло текст.">Всегда показывать выноски</SettingLabel></SettingsCheckbox>
          {(config.showDirectLabelLines ?? false) && <div className="legend-line-grid"><label>Толщина, px<NumberInput min="0.5" max="5" step="0.5" value={config.directLabelLineWidth ?? 1} onValueChange={(directLabelLineWidth) => patch({ directLabelLineWidth })}/></label><label>Тип<select value={config.directLabelLineType ?? 'solid'} onChange={(event) => patch({ directLabelLineType: event.target.value as ChartConfig['directLabelLineType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label></div>}
          </>}
          {config.kind === 'stream-graph' && <small className="settings-note">Подписи размещаются в просторных участках потока. В узких областях силуэт цвета потока помогает прочитать текст, который немного выходит за границы. Цвет текста подбирается по заливке; индивидуальный цвет можно изменить.</small>}
          <div className="series-label-list"><span>Подписи по рядам</span>{seriesNames.map((name) => <SeriesDirectLabelSettings name={name} config={config} defaultVisible={config.kind !== 'seasonal-line' || seasonalAccents.has(name)} onChange={(values) => updateSeriesLegend(name, values)} key={name}/>)}</div>
        </div></Tabs.Panel>}
      </Tabs></>}
      {(config.kind === 'heatmap' || config.kind === 'calendar-heatmap') && <small className="settings-note">Цвета и границы шкалы можно изменить в настройках графика.</small>}
      {config.kind === 'treemap' && <small className="settings-note">Цвета обозначают общие категории, а площадь — величину значения.</small>}
      {slope && <small className="settings-note">Названия рядов выводятся рядом с конечными значениями, поэтому отдельная легенда не используется.</small>}
      <button type="button" className="reset-element" onClick={() => resetSection('legend')}>Сбросить легенду</button>
    </div></details>}
    {config.kind !== 'treemap' && !isCompositionChart(config.kind) && <details className="settings-group value-label-settings"><summary>Подписи значений</summary><div>
      <SettingsCheckbox isSelected={labelsShown} onChange={(shown) => patch(scatter ? { scatterShowLabels: shown } : histogram ? { distributionHistogramLabels: shown ? 'count' : 'none' } : distribution ? { distributionShowLabels: shown, ...(shown && config.kind === 'boxplot' ? { distributionShowAllPoints: true } : {}), ...(shown && config.kind === 'violinplot' ? { distributionShowPoints: true } : {}) } : slope ? { slopeShowValues: shown } : { showValues: shown })}>Показывать подписи значений</SettingsCheckbox>
      {labelsShown && <>
      {(scatter || distribution && !histogram && !['kde-plot', 'ridgeline', 'counts-plot'].includes(config.kind)) && <label>Текст подписи<select value={(scatter ? config.scatterLabelField : config.distributionLabelField) ?? ''} onChange={(event) => patch(scatter ? { scatterLabelField: event.target.value } : { distributionLabelField: event.target.value })}><option value="">{scatter ? 'Автоматически' : 'Значение наблюдения'}</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>}
      {histogram && <><label>Что показывать<select value={config.distributionHistogramLabels ?? 'count'} onChange={(event) => patch({ distributionHistogramLabels: event.target.value as ChartConfig['distributionHistogramLabels'] })}><option value="count">Частота</option><option value="range">Диапазон</option></select></label>{config.distributionHistogramLabels === 'range' && <label>Знаков в границах<NumberInput min="0" max="6" value={config.distributionHistogramRangeDecimals ?? 1} onValueChange={(distributionHistogramRangeDecimals) => patch({ distributionHistogramRangeDecimals })}/></label>}</>}
      <TextStyleEditor label="Стиль подписей" value={config.valueText} customFonts={config.customFonts} onChange={(value) => updateText('valueText', value)}/>
      {config.kind === 'waterfall' ? <div className="chart-role-fields waterfall-label-settings">
        <label>Что показывать<select value={config.waterfallLabelContent ?? 'change'} onChange={(event) => patch({ waterfallLabelContent: event.target.value as NonNullable<ChartConfig['waterfallLabelContent']> })}><option value="change">Изменение шага</option><option value="cumulative">Накопленный итог</option><option value="both">Изменение → итог</option></select></label>
        <label>Положение<select value={config.valueLabelPosition ?? 'auto'} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">Автоматически: внутри или снаружи</option><option value="top">Снаружи у нового итога</option><option value="inside-top">Внутри у нового итога</option><option value="inside-center">Внутри по центру</option><option value="inside-bottom">Внутри у предыдущего итога</option><option value="bottom">Снаружи у предыдущего итога</option></select></label>
        <label>Знаки изменений<select value={config.waterfallSignMode ?? 'negative-only'} onChange={(event) => patch({ waterfallSignMode: event.target.value as NonNullable<ChartConfig['waterfallSignMode']> })}><option value="negative-only">Минус у снижения</option><option value="plus-minus">Плюс и минус</option><option value="none">Без знаков</option><option value="custom">Свои префиксы</option></select></label>
        {config.waterfallSignMode === 'custom' && <div className="fred-grid"><label>Префикс роста<input maxLength={20} placeholder="+" value={config.waterfallPositivePrefix ?? ''} onChange={(event) => patch({ waterfallPositivePrefix: event.target.value })}/></label><label>Префикс снижения<input maxLength={20} placeholder="−" value={config.waterfallNegativePrefix ?? ''} onChange={(event) => patch({ waterfallNegativePrefix: event.target.value })}/></label></div>}
        <label>Отступ подписи, px<NumberInput min="0" max="40" value={config.waterfallLabelGap ?? 6} onValueChange={(waterfallLabelGap) => patch({ waterfallLabelGap })}/></label>
        {(config.waterfallShowTotal ?? true) && <SettingsCheckbox isSelected={config.waterfallShowTotalValue ?? true} onChange={(waterfallShowTotalValue) => patch({ waterfallShowTotalValue })}>Показывать значение итога</SettingsCheckbox>}
        <small>Префикс и суффикс единиц измерения задаются в разделе «Префиксы и суффиксы». Свои префиксы роста и снижения добавляются перед ними.</small>
      </div> : barChart && <SettingsCheckbox ariaLabel="Автоматически помещать подпись внутрь" isSelected={config.barValueLabelAbsorption ?? false} onChange={(barValueLabelAbsorption) => patch({ barValueLabelAbsorption })}><SettingLabel clip="label-fit" text="Подпись сохраняет заданный размер: помещается внутрь, если хватает места, иначе переносится наружу.">Автоматически помещать подпись внутрь</SettingLabel></SettingsCheckbox>}
      {config.kind !== 'waterfall' && barChart && config.barValueLabelAbsorption ? <div className="chart-role-fields">
        <label>Положение внутри<select value={config.barValueLabelInsidePosition ?? 'end'} onChange={(event) => patch({ barValueLabelInsidePosition: event.target.value as NonNullable<ChartConfig['barValueLabelInsidePosition']> })}><option value="end">У края значения</option><option value="center">По центру</option><option value="start">У нулевой линии</option></select></label>
        <label>Положение снаружи<select value={config.barValueLabelOutsidePosition ?? 'end'} onChange={(event) => patch({ barValueLabelOutsidePosition: event.target.value as NonNullable<ChartConfig['barValueLabelOutsidePosition']> })}><option value="end">За краем значения</option><option value="start">Перед нулевой линией</option></select></label>
        <label>Свободное место вокруг подписи, px<NumberInput min="2" max="32" value={config.barValueLabelAbsorptionPadding ?? 10} onValueChange={(barValueLabelAbsorptionPadding) => patch({ barValueLabelAbsorptionPadding })}/></label>
      </div> : (scatter || distribution && !histogram) ? <label>Положение подписей<select value={(scatter ? config.scatterLabelPosition : config.distributionLabelPosition) ?? (distribution && (config.distributionOrientation ?? 'horizontal') === 'vertical' ? 'top' : 'right')} onChange={(event) => patch(scatter ? { scatterLabelPosition: event.target.value as ChartConfig['scatterLabelPosition'] } : { distributionLabelPosition: event.target.value as ChartConfig['distributionLabelPosition'] })}><option value="top">Сверху</option><option value="right">Справа</option><option value="bottom">Снизу</option><option value="left">Слева</option></select></label> : pairedComparison ? <label>Положение подписей<select value={config.valueLabelPosition === 'top' || config.valueLabelPosition === 'bottom' ? config.valueLabelPosition : 'auto'} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">По краям пары</option><option value="top">{horizontalComparison ? 'Справа' : 'Сверху'}</option><option value="bottom">{horizontalComparison ? 'Слева' : 'Снизу'}</option></select></label> : config.kind !== 'waterfall' && config.kind !== 'marimekko' && !slope && !histogram && <label>Положение подписей<select value={config.valueLabelPosition ?? 'auto'} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">Автоматически</option><option value="top">{horizontalBar ? 'Снаружи справа' : 'Снаружи сверху'}</option><option value="inside-top">{horizontalBar ? 'Внутри справа' : 'Внутри сверху'}</option><option value="inside-center">Внутри по центру</option><option value="inside-bottom">{horizontalBar ? 'Внутри слева' : 'Внутри снизу'}</option><option value="bottom">{horizontalBar ? 'Снаружи слева' : 'Снаружи снизу'}</option></select></label>}
      {(isBarChart(config.kind) || isMapChart(config.kind) || config.kind === 'heatmap' || config.kind === 'calendar-heatmap') && <SettingsCheckbox ariaLabel="Автоматический контраст подписей" isSelected={config.valueLabelAutoContrast ?? true} onChange={(valueLabelAutoContrast) => patch({ valueLabelAutoContrast })}><SettingLabel clip="label-contrast" text="Цвет подписи на цветной заливке меняется автоматически для лучшей читаемости.">Автоматический контраст подписей</SettingLabel></SettingsCheckbox>}
      {config.kind !== 'marimekko' && <SettingsCheckbox ariaLabel="Скрывать пересекающиеся подписи" isSelected={config.valueLabelHideOverlap ?? false} onChange={(valueLabelHideOverlap) => patch({ valueLabelHideOverlap })}><SettingLabel clip="label-overlap" text="Скрывает часть пересекающихся подписей. Размер остальных подписей сохраняется.">Скрывать пересекающиеся подписи</SettingLabel></SettingsCheckbox>}</>}
      {!!valueLabels.length && <div className="individual-value-labels">
        <div><strong>Индивидуальные подписи</strong><small>{valueLabels.length} элементов</small></div>
        <label>{config.kind === 'waterfall' ? 'Выберите столбец' : 'Выберите элемент'}<select value={selectedValueLabelKey} onChange={(event) => setSelectedValueLabelKey(event.target.value)}><option value="">Не выбран</option>{[...new Set(valueLabels.map((label) => label.seriesName))].map((seriesName) => <optgroup label={seriesName} key={seriesName}>{valueLabels.filter((label) => label.seriesName === seriesName).map((label, index) => <option value={label.key} key={`${label.key}-${index}`}>{label.label || label.category || label.value} · {label.value}</option>)}</optgroup>)}</select></label>
        {selectedValueLabel && <div className="individual-value-label-editor"><ValueLabelFields config={config} element={selectedValueLabel} onChange={updateValueLabel}/><button type="button" className="reset-element compact" onClick={() => updateValueLabel({ valueText: undefined, label: undefined, labelPosition: undefined, waterfallLabelPosition: undefined, treemapLabelPosition: undefined, showLabel: undefined, showName: undefined, showValue: undefined })}>Вернуть общие настройки</button></div>}
      </div>}
      <button type="button" className="reset-element" onClick={() => resetSection('values')}>Сбросить подписи</button>
    </div></details>}</Fragment>,
    credits: <details className="settings-group credits-settings" key="credits"><summary>Комментарий и источник</summary><div>
      <SettingsCheckbox isSelected={config.showNote ?? true} onChange={(showNote) => patch({ showNote, ...(showNote && !config.note.trim() ? { note: 'Комментарий к графику', noteHtml: undefined } : {}) })}>Показывать комментарий</SettingsCheckbox>
      {(config.showNote ?? true) && <label>Комментарий<textarea value={config.note} onChange={(event) => onChange(updateChartTextContent(config, 'note', event.target.value))}/></label>}
      {(config.showNote ?? true) && <TextStyleEditor label={selectedFragment('noteText') ? 'Стиль комментария · фрагмент' : 'Стиль комментария'} rich value={textStyle('noteText')} customFonts={config.customFonts} onChange={(noteText) => updateText('noteText', noteText)} align/>}
      <SettingsCheckbox isSelected={config.showSource ?? true} onChange={(showSource) => patch({ showSource, ...(showSource && !config.source.trim() ? { source: 'Источник: данные пользователя', sourceHtml: undefined } : {}) })}>Показывать источник</SettingsCheckbox>
      {(config.showSource ?? true) && <label>Источник<textarea value={config.source} onChange={(event) => onChange(updateChartTextContent(config, 'source', event.target.value))} placeholder="Источник: Росстат"/></label>}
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

  const dataColors = table && (isMapChart(config.kind) || isNativeBarKind(config.kind))
  const seriesColorsEnabled = !isMapChart(config.kind) && !config.colorEncoding && plugin.settings.sections.includes('series')

  return <>{category === 'chart' && <>{(dataColors || seriesColorsEnabled) && <details className={`settings-group palette-settings${dataColors ? ' color-encoding-settings' : ''}`} open={isMapChart(config.kind) ? true : undefined}><summary>Цвета</summary><div>
      {dataColors && <ColorEncodingMode table={table} config={config} onChange={onChange}/>}
      {dataColors && config.colorEncoding && <ColorEncodingSettings table={table} config={config} onChange={onChange}/>}
      {dataColors && isMapChart(config.kind) && !config.colorEncoding && <HeatmapSettings config={config} onChange={onChange}/>}
      {seriesColorsEnabled && <>
      {config.kind !== 'waterfall' && config.kind !== 'treemap' && seriesNames.length > 0 && <div className="series-color-list">{seriesNames.map((name, index) => <div className="series-color-row" key={name}><span className="series-color-name">{seriesNames.length === 1 ? 'Цвет ряда' : name}</span><ColorControl title={`Цвет ряда ${name}`} value={config.seriesStyles[name]?.color ?? seriesColors?.[name] ?? getSeriesColor(config, name, index)} swatches={pickerSwatches} onChange={(color) => patch({ ...(seriesNames.length === 1 ? { color } : {}), seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], color } } })}/></div>)}</div>}
      <div className="palette-custom-heading"><strong>Палитра</strong></div><PalettePresets selected={config.paletteName} colors={(palette) => config.paletteName === palette.id ? config.palette ?? palette.colors : palette.colors} onSelect={(palette) => palette.id === 'mono' ? applyMonochrome() : palette.id === 'diverging' ? applyGradient() : applyPalette(palette.id, [...palette.colors])}><button type="button" className={`palette-random${config.paletteName === 'random' ? ' active' : ''}`} title="Новое сочетание при каждом нажатии" onClick={() => applyPalette('random', randomPalette(config.palette?.length || 7))}><Shuffle size={16} aria-hidden="true"/>Случайная палитра</button></PalettePresets>{config.paletteName === 'mono' && <label>Базовый цвет<div className="palette-base-color"><ColorControl value={config.paletteBaseColor ?? '#55515e'} swatches={pickerSwatches} onChange={applyMonochrome}/><span aria-label="Предпросмотр оттенков">{monochromePalette(config.paletteBaseColor ?? '#55515e').map((color, index) => <i style={{ background: color }} key={index}/>)}</span></div></label>}{config.paletteName === 'diverging' && <div className="palette-gradient-editor"><label>Число оттенков<NumberInput min="2" max="24" step="1" value={config.paletteGradientSteps ?? 7} onValueChange={(steps) => applyGradient(undefined, steps)}/></label>
      <div className="palette-gradient-preview" aria-label="Предпросмотр градиента" style={{ background: `linear-gradient(to right, ${(config.paletteGradientColors ?? defaultGradientColors).join(', ')})` }}/>
      <div className="palette-gradient-colors" style={{ gridTemplateColumns: `repeat(${(config.paletteGradientColors ?? defaultGradientColors).length}, minmax(0, 1fr))` }}>
        {(config.paletteGradientColors ?? defaultGradientColors).map((color, index, anchors) => <label key={index}>{index === 0 ? 'Начальный' : index === anchors.length - 1 ? 'Конечный' : 'Средний'} цвет<ColorControl value={color} swatches={pickerSwatches} onChange={(color) => updateGradientColor(index, color)}/></label>)}
      </div>
      <button type="button" className="palette-middle-toggle" onClick={() => {
        const anchors = config.paletteGradientColors ?? defaultGradientColors
        applyGradient(anchors.length === 2 ? [anchors[0], mixColor(anchors[0], anchors[1], .5), anchors[1]] : [anchors[0], anchors[2]])
      }}>{(config.paletteGradientColors ?? defaultGradientColors).length === 2 ? '＋ Добавить средний цвет' : 'Убрать средний цвет'}</button>
    </div>}<div className="palette-custom-editor">
      <div className="palette-custom-heading"><strong>Цвета палитры</strong><button type="button" className="palette-reverse" onClick={reversePalette} disabled={paletteColors.length < 2}><ArrowRightLeft size={14} aria-hidden="true"/>Развернуть цвета</button></div>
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
        <ColorControl compact title={`Цвет палитры ${index + 1}`} value={color} swatches={pickerSwatches} onChange={(nextColor) => { const next = [...colors]; next[index] = nextColor; applyPalette('custom', next) }}/>
        {colors.length > 1 && <button type="button" className="palette-remove" aria-label={`Удалить цвет ${index + 1}`} title={`Удалить цвет ${index + 1}`} onClick={() => applyPalette('custom', colors.filter((_, current) => current !== index))}>×</button>}
      </span>)}{paletteColors.length < 24 && <button type="button" aria-label="Добавить цвет" title="Добавить цвет" onClick={() => applyPalette('custom', [...paletteColors, '#777580'])}>＋</button>}</div>
    </div></>}</div></details>}{barChart && config.kind !== 'waterfall' && config.kind !== 'dual-axis' && <BarLayoutSettings config={config} names={dualBars ? seriesNames.filter((name) => dualAxisSettings(config)[dualAxisSide(config, name, seriesNames)].type === 'bar') : seriesNames} xKind={xKind} onChange={onChange}/>}
{plugin.settings.features.barLayout && config.kind === 'waterfall' && <details className="settings-group bar-settings"><summary>Компоновка столбцов</summary><div><><SettingsCheckbox isSelected={config.waterfallShowTotal ?? true} onChange={(waterfallShowTotal) => patch({ waterfallShowTotal })}>Показывать итоговый столбец</SettingsCheckbox>{(config.waterfallShowTotal ?? true) && <label>Подпись итога<input value={config.waterfallTotalLabel ?? 'Итого'} onChange={(event) => patch({ waterfallTotalLabel: event.target.value })}/></label>}<label>Рост<ColorControl value={config.waterfallIncreaseColor ?? '#36a476'} swatches={pickerSwatches} onChange={(waterfallIncreaseColor) => patch({ waterfallIncreaseColor })}/></label><label>Снижение<ColorControl value={config.waterfallDecreaseColor ?? '#db5a5a'} swatches={pickerSwatches} onChange={(waterfallDecreaseColor) => patch({ waterfallDecreaseColor })}/></label><label>Итог<ColorControl value={config.waterfallTotalColor ?? '#1923e3'} swatches={pickerSwatches} onChange={(waterfallTotalColor) => patch({ waterfallTotalColor })}/></label><label>Соединители<ColorControl value={config.waterfallConnectorColor ?? '#8a8791'} swatches={pickerSwatches} onChange={(waterfallConnectorColor) => patch({ waterfallConnectorColor })}/></label></><label><SettingLabel clip="bar-width" text="Меняет общую ширину столбцов внутри одной категории.">Ширина группы, %</SettingLabel><NumberInput aria-label="Ширина группы, %" min="10" max="100" step="1" value={config.barWidth ?? 68} onValueChange={(barWidth) => patch({ barWidth })}/></label><label>Скругление углов, px<NumberInput min="0" max="80" value={config.barBorderRadius ?? 0} onValueChange={(barBorderRadius) => patch({ barBorderRadius })}/></label><small className="bar-selection-hint">Заливка, рамка и индивидуальная ширина настраиваются после выбора ряда или отдельного столбца на холсте.</small><button type="button" className="reset-element" onClick={() => resetSection('bars')}>Сбросить компоновку</button></div></details>}{plugin.settings.features.areaLayout && <details className="settings-group area-settings"><summary>Заливка области</summary><div><PercentControl label="Непрозрачность заливки, %" min={0} max={100} value={Math.round((config.areaFillOpacity ?? 1) * 1000) / 10} onValueChange={(value) => patch({ areaFillOpacity: value / 100 })}/><label>Пропуски в области<select value={config.missingMode} onChange={(event) => patch({ missingMode: event.target.value as ChartConfig['missingMode'] })}><option value="gap">Оставлять разрывы</option><option value="zero">Заменять нулём</option><option value="connect">Соединять соседние значения</option></select></label><small>Цвет области наследуется от цвета соответствующего ряда.</small></div></details>}</>}{(visibleSections[category] ?? []).filter((section): section is Exclude<Section, 'series' | 'annotations'> => section !== 'series' && section !== 'annotations' && plugin.settings.sections.includes(section)).filter((section) => config.kind !== 'dual-axis' || section !== 'grid' || axisTarget === 'common').map((section) => sections[section])}</>
}
