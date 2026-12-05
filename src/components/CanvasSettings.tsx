import { useEffect } from 'react'
import { Moon, Sun } from 'lucide-react'
import { gapDefaults, spacingDefaults, type SpacingKey } from '../features/editor/model/canvasSpacing'
import { SettingHelp, SettingLabel } from './SettingHelp'
import type { ChartConfig, ChartTextStyle } from '../core/types'
import { applyCanvasTheme, canvasThemeColors } from '../core/chartTextStyle'
import { contrastText } from '../core/color'
import { usesHorizontalAxes } from '../core/chartKinds'
import { isMapChart } from '../features/chart-types/map/catalog'
import { NumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'
import './CanvasSettings.css'
import { DEFAULT_COMPOSITION_SPACING } from '../entities/chart/model/defaults'

interface Props { config: ChartConfig; onChange(config: ChartConfig): void; sizeLocked?: boolean; hideMargins?: boolean; hideLocalLegend?: boolean; onSpacingFocus?(key: SpacingKey | null): void }
const formats = [
  { id: 'presentation-standard', ratio: '4:3', width: 1000, height: 750 },
  { id: 'presentation-wide', ratio: '16:9', width: 1000, height: 563 },
  { id: 'square', ratio: '1:1', width: 1000, height: 1000 },
  { id: 'portrait', ratio: '4:5', width: 800, height: 1000 },
] as const
const themes = [
  { value: 'light', label: 'Светлая тема холста', icon: Sun },
  { value: 'dark', label: 'Тёмная тема холста', icon: Moon },
] as const
const typeScales = {
  compact: { label: 'Компактная', sizes: [32, 19, 15, 14, 14, 13, 13, 11] },
  social: { label: 'Для постов', sizes: [48, 28, 20, 18, 19, 17, 17, 15] },
  presentation: { label: 'Для слайдов', sizes: [42, 25, 20, 18, 19, 17, 17, 15] },
} as const
const textKeys = ['titleText', 'subtitleText', 'axisTitleText', 'axisLabelText', 'legendText', 'valueText', 'noteText', 'sourceText'] as const
type FlowItem = { type: 'block'; id: string; label: string; tone?: 'plot' | 'axis' | 'meta' } | { type: 'gap'; key: SpacingKey; label: string }

function SpacingControl({ label, value, shortLabel, compact = false, edge, min = 0, max = 200, onChange, onFocus, onBlur }: { label: string; value: number; shortLabel?: string; compact?: boolean; edge?: 'top' | 'right' | 'bottom' | 'left'; min?: number; max?: number; onChange(value: number): void; onFocus?(): void; onBlur?(): void }) {
  return <label className={`spacing-control ${compact ? 'compact' : 'gap'}`} data-edge={edge} title={label}>
    {shortLabel && <span>{shortLabel}</span>}
    <NumberInput aria-label={label} min={min} max={max} value={value} onValueChange={onChange} onFocus={onFocus} onBlur={onBlur}/>
    {!compact && <small>px</small>}
  </label>
}

export function CanvasSettings({ config, onChange, sizeLocked = false, hideMargins = false, hideLocalLegend = false, onSpacingFocus }: Props) {
  useEffect(() => () => onSpacingFocus?.(null), [onSpacingFocus])
  const composition = Boolean(config.multiples)
  const theme = config.canvasTheme ?? (contrastText(config.canvasBackground ?? '#ffffff') === '#ffffff' ? 'dark' : 'light')
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const typographyPatch = (preset: keyof typeof typeScales, factor = 1) => {
    const values = typeScales[preset].sizes
    const size = (value: number) => Math.max(8, Math.round(value * factor))
    const styles = Object.fromEntries(textKeys.map((key, index) => [key, { ...config[key], size: size(values[index]), lineHeight: index < 2 ? 115 : 125 } satisfies ChartTextStyle]))
    const footerStyle = { ...config.noteText, size: 18, color: canvasThemeColors[theme].muted, lineHeight: 125 }
    return { ...styles, xAxisTitleText: { ...(config.xAxisTitleText ?? config.axisTitleText), size: size(values[2]), lineHeight: 125 }, yAxisTitleText: { ...(config.yAxisTitleText ?? config.axisTitleText), size: size(values[2]), lineHeight: 125 }, xAxisLabelText: { ...(config.xAxisLabelText ?? config.axisLabelText), size: size(values[3]), lineHeight: 125 }, yAxisLabelText: { ...(config.yAxisLabelText ?? config.axisLabelText), size: size(values[3]), lineHeight: 125 }, noteText: footerStyle, sourceText: footerStyle, directLabelText: { ...(config.directLabelText ?? config.legendText), size: size(values[4]), lineHeight: 125 } } as Partial<ChartConfig>
  }
  const applyFormat = (format: typeof formats[number]) => {
    const typography = format.id === 'presentation-wide' || format.id === 'presentation-standard' ? 'presentation' : 'social'
    const fontFactor = format.id === 'portrait' ? .9 : format.id === 'presentation-wide' ? .9 : 1
    patch({ canvasPreset: format.id, canvasWidth: format.width, canvasHeight: format.height, xAxisTitleGap: DEFAULT_COMPOSITION_SPACING.xAxisLabelTitle, yAxisTitleGap: DEFAULT_COMPOSITION_SPACING.yAxisLabelTitle, tickLength: DEFAULT_COMPOSITION_SPACING.tickLength, directLabelGap: DEFAULT_COMPOSITION_SPACING.directLabelPlot, ...typographyPatch(typography, fontFactor) })
  }
  const applyCustomSize = (width: number, height: number) => {
    const portrait = height > width * 1.15
    const preset = portrait ? 'social' : 'presentation'
    const factor = Math.max(.65, Math.min(1, Math.min(width / 800, height / 560)))
    patch({ canvasPreset: 'custom', canvasWidth: width, canvasHeight: height, xAxisTitleGap: Math.max(8, Math.round(DEFAULT_COMPOSITION_SPACING.xAxisLabelTitle * factor)), yAxisTitleGap: Math.max(8, Math.round(DEFAULT_COMPOSITION_SPACING.yAxisLabelTitle * factor)), tickLength: Math.max(3, Math.round(DEFAULT_COMPOSITION_SPACING.tickLength * factor)), directLabelGap: Math.max(8, Math.round(DEFAULT_COMPOSITION_SPACING.directLabelPlot * factor)), ...typographyPatch(preset, factor) })
  }
  const showTitle = (config.showTitle ?? true) && Boolean(config.title)
  const showSubtitle = (config.showSubtitle ?? true) && Boolean(config.subtitle)
  const showNote = (config.showNote ?? true) && Boolean(config.note)
  const showSource = (config.showSource ?? true) && Boolean(config.source)
  const continuousScale = !composition && (config.kind === 'heatmap' || config.kind === 'calendar-heatmap' || isMapChart(config.kind) && !config.colorEncoding)
  const colorScale = continuousScale || !composition && config.colorEncoding?.mode === 'bins'
  const legendName = colorScale ? 'Цветовая шкала' : 'Легенда'
  const standardLegend = composition ? Boolean(config.multiples?.sharedLegend) : !hideLocalLegend && (continuousScale ? config.heatmapShowScale ?? true : config.kind === 'waffle' ? config.showValues && config.waffleLabelPosition === 'legend' : config.showLegend && (colorScale || !config.showDirectLabels))
  const legendPosition = composition ? config.multiples?.sharedLegendPosition ?? 'top' : continuousScale ? config.heatmapScalePosition ?? 'right' : config.kind === 'waffle' ? 'top' : config.legendPosition ?? 'top'
  const horizontal = usesHorizontalAxes(config)
  const physicalXAxis = horizontal ? 'Y' : 'X'
  const physicalYAxis = horizontal ? 'X' : 'Y'
  const physicalXAxisLabelGap: SpacingKey = horizontal ? 'yAxisLabelGap' : 'xAxisLabelGap'
  const physicalXAxisTitleGap: SpacingKey = horizontal ? 'yAxisTitleGap' : 'xAxisTitleGap'
  const physicalYAxisLabelGap: SpacingKey = horizontal ? 'xAxisLabelGap' : 'yAxisLabelGap'
  const physicalYAxisTitleGap: SpacingKey = horizontal ? 'xAxisTitleGap' : 'yAxisTitleGap'
  const showPhysicalXAxisTitle = horizontal ? config.showYAxisTitle && Boolean(config.yAxisTitle) : config.showXAxisTitle && Boolean(config.xAxisTitle)
  const showPhysicalYAxisTitle = horizontal ? config.showXAxisTitle && Boolean(config.xAxisTitle) : config.showYAxisTitle && Boolean(config.yAxisTitle)
  const showPhysicalXAxisLabels = horizontal ? (config.showYAxisLabels ?? true) : (config.showXAxisLabels ?? true)
  const showPhysicalYAxisLabels = horizontal ? (config.showXAxisLabels ?? true) : (config.showYAxisLabels ?? true)
  const showPhysicalXAxis = !composition && (showPhysicalXAxisTitle || showPhysicalXAxisLabels)
  const showPhysicalYAxis = !composition && (showPhysicalYAxisTitle || showPhysicalYAxisLabels)
  const flow: FlowItem[] = []
  const addBlock = (id: string, label: string, tone?: Extract<FlowItem, { type: 'block' }>['tone'], gapKey?: SpacingKey) => {
    const previous = [...flow].reverse().find((item): item is Extract<FlowItem, { type: 'block' }> => item.type === 'block')
    if (previous && gapKey) flow.push({ type: 'gap', key: gapKey, label: `${previous.label} → ${label}` })
    flow.push({ type: 'block', id, label, tone })
  }
  if (showTitle) addBlock('title', 'Заголовок')
  if (showSubtitle) addBlock('subtitle', 'Подзаголовок', undefined, showTitle ? 'titleSubtitleGap' : undefined)
  if (standardLegend && legendPosition === 'top') addBlock('legend-top', legendName, 'meta', showTitle || showSubtitle ? 'headerLegendGap' : undefined)
  const hasTopContent = flow.length > 0
  if (config.xAxisPosition === 'top') {
    if (showPhysicalXAxis) {
      addBlock('x-axis', `Ось ${physicalXAxis}`, 'axis', hasTopContent ? standardLegend && legendPosition === 'top' ? 'legendPlotGap' : 'headerPlotGap' : undefined)
      addBlock('plot', composition ? 'Сетка графиков' : 'График', 'plot')
    } else addBlock('plot', composition ? 'Сетка графиков' : 'График', 'plot', hasTopContent ? standardLegend && legendPosition === 'top' ? 'legendPlotGap' : 'headerPlotGap' : undefined)
  } else {
    addBlock('plot', composition ? 'Сетка графиков' : 'График', 'plot', hasTopContent ? standardLegend && legendPosition === 'top' ? 'legendPlotGap' : 'headerPlotGap' : undefined)
    if (showPhysicalXAxis) addBlock('x-axis', `Ось ${physicalXAxis}`, 'axis')
  }
  if (standardLegend && legendPosition === 'bottom') addBlock('legend-bottom', legendName, 'meta', 'legendPlotGap')
  const firstFooterGap = standardLegend && legendPosition === 'bottom' ? 'headerLegendGap' : 'plotFooterGap'
  if (showNote) addBlock('note', 'Комментарий', 'meta', firstFooterGap)
  if (showSource) addBlock('source', 'Источник', 'meta', showNote ? 'noteSourceGap' : firstFooterGap)
  const spacingField = (key: SpacingKey) => ({
    value: config[key] ?? spacingDefaults[key],
    onChange: (value: number) => patch({ [key]: value }),
    onFocus: () => onSpacingFocus?.(key),
    onBlur: () => onSpacingFocus?.(null),
  })
  const sideAxis = (side: 'left' | 'right') => <div className={`spacing-axis-rail ${side}`}>
    <strong>Ось {physicalYAxis}</strong>
    {showPhysicalYAxisTitle && <SpacingControl compact shortLabel="Заголовок" label={side === 'left' ? `Заголовок оси ${physicalYAxis} → подписи` : `Подписи оси ${physicalYAxis} → заголовок`} max={120} {...spacingField(physicalYAxisTitleGap)}/>}
    {showPhysicalYAxisLabels && <SpacingControl compact shortLabel="Подписи" label={side === 'left' ? `Подписи оси ${physicalYAxis} → график` : `График → подписи оси ${physicalYAxis}`} max={80} {...spacingField(physicalYAxisLabelGap)}/>}
  </div>
  const horizontalAxis = <div className={`spacing-axis-rail horizontal ${Number(showPhysicalXAxisTitle) + Number(showPhysicalXAxisLabels) === 1 ? 'single' : ''}`}>
    <strong>Ось {physicalXAxis}</strong>
    {showPhysicalXAxisLabels && <SpacingControl compact shortLabel="Подписи" label={config.xAxisPosition === 'bottom' ? `График → Подписи оси ${physicalXAxis}` : `Подписи оси ${physicalXAxis} → график`} max={80} {...spacingField(physicalXAxisLabelGap)}/>}
    {showPhysicalXAxisTitle && <SpacingControl compact shortLabel="Заголовок" label={config.xAxisPosition === 'bottom' ? `Подписи оси ${physicalXAxis} → заголовок` : `Заголовок оси ${physicalXAxis} → подписи`} max={120} {...spacingField(physicalXAxisTitleGap)}/>}
  </div>
  return <><details className="settings-group canvas-settings"><summary>{sizeLocked ? 'Фон графика' : 'Размер и фон'}</summary><div>
    {sizeLocked ? <small>Размер ячейки определяется сеткой. Размер всей композиции задаётся в разделе «Вся композиция».</small> : <>
      <div className="canvas-format">
        <strong>Формат холста</strong>
        <div className="canvas-presets" role="group" aria-label="Формат холста">{formats.map((format) => <button type="button" aria-pressed={config.canvasPreset === format.id} key={format.id} onClick={() => applyFormat(format)}>
          <span className="canvas-preset-shape" aria-hidden="true" style={{ aspectRatio: format.width / format.height }}/>
          <strong>{format.ratio}</strong>
          <small>{format.width} × {format.height}</small>
        </button>)}</div>
      </div>
      <div className="canvas-size-grid">
        <label>Ширина, px<NumberInput min="320" max={Math.max(1000, config.canvasWidth ?? 1000)} step="10" value={config.canvasWidth ?? 1000} onValueChange={(canvasWidth) => applyCustomSize(canvasWidth, config.canvasHeight ?? 563)}/></label>
        <span aria-hidden="true">×</span>
        <label>Высота, px<NumberInput min="320" max={Math.max(1000, config.canvasHeight ?? 563)} step="10" value={config.canvasHeight ?? 563} onValueChange={(canvasHeight) => applyCustomSize(config.canvasWidth ?? 1000, canvasHeight)}/></label>
        <span><SettingHelp text="Масштаб предпросмотра подстраивается под рабочую область. Экспортный размер не меняется."/></span>
      </div>
    </>}
    <section className="canvas-appearance">
      <h4>Оформление холста</h4>
      <div className="canvas-theme-row">
        <SettingLabel clip="canvas-theme" text="Меняет фон холста, цвет текста, осей и сетки. Оформление панелей редактора сохраняется.">Тема</SettingLabel>
        <div className="canvas-theme-controls" role="group" aria-label="Тема холста">{themes.map(({ value, label, icon: Icon }) => <button type="button" key={value} aria-label={label} title={label} aria-pressed={theme === value} onClick={() => { if (theme !== value) onChange(applyCanvasTheme(config, value)) }}>
          <Icon size={17} aria-hidden="true"/>
        </button>)}</div>
      </div>
      <div className="canvas-background-row">
        <span>{sizeLocked ? 'Фон графика' : 'Цвет фона'}</span>
        <div className="canvas-background-control"><ColorControl title="Выбрать цвет фона" value={config.canvasBackground ?? '#ffffff'} onChange={(canvasBackground) => patch({ canvasBackground })}/><button type="button" className="canvas-background-reset" onClick={() => patch({ canvasBackground: canvasThemeColors[theme].background })}>Сбросить</button></div>
      </div>
    </section>
  </div></details><details className="settings-group spacing-settings" onToggle={(event) => { if (!event.currentTarget.open) onSpacingFocus?.(null) }}><summary>{sizeLocked ? 'Внутренние отступы' : 'Отступы и расстояния'}</summary><div>
    <div className="spacing-map" aria-label="Схема расстояний на холсте">
      {!hideMargins && <div className="spacing-margin-panel"><strong>Поля холста</strong><div>
        <SpacingControl compact edge="top" shortLabel="Сверху" label="Поле холста сверху" max={160} {...spacingField('canvasMarginTop')}/>
        <SpacingControl compact edge="right" shortLabel="Справа" label="Поле холста справа" max={160} {...spacingField('canvasMarginRight')}/>
        <SpacingControl compact edge="bottom" shortLabel="Снизу" label="Поле холста снизу" max={160} {...spacingField('canvasMarginBottom')}/>
        <SpacingControl compact edge="left" shortLabel="Слева" label="Поле холста слева" max={160} {...spacingField('canvasMarginLeft')}/>
      </div></div>}
      <div className="spacing-flow">{flow.map((item, index) => item.type === 'block'
        ? item.tone === 'plot' ? <div className="spacing-plot-row" key={item.id}>
            {standardLegend && legendPosition === 'left' && <><div className="spacing-block side-legend">{legendName}</div><SpacingControl compact label={`${legendName} → график`} {...spacingField('legendPlotGap')}/></>}
            {showPhysicalYAxis && config.yAxisPosition === 'left' && sideAxis('left')}
            <div className="spacing-block plot"><span>{composition ? 'Сетка графиков' : 'График'}</span></div>
            {showPhysicalYAxis && config.yAxisPosition === 'right' && sideAxis('right')}
            {standardLegend && legendPosition === 'right' && <><SpacingControl compact label={`График → ${legendName.toLowerCase()}`} {...spacingField('legendPlotGap')}/><div className="spacing-block side-legend">{legendName}</div></>}
          </div>
        : item.id === 'x-axis' ? <div key={item.id}>{horizontalAxis}</div> : <div className={`spacing-block ${item.tone ?? ''}`} key={item.id}><span>{item.label}</span></div>
        : <SpacingControl key={`${item.key}-${index}`} label={item.label} max={item.key.endsWith('LabelGap') ? 80 : item.key.endsWith('TitleGap') ? 120 : 200} {...spacingField(item.key)}/>)}</div>
    </div>
    <small className="spacing-map-hint">Все значения меняются прямо на схеме.</small>
    <button type="button" className="reset-element" onClick={() => patch(hideMargins ? gapDefaults : spacingDefaults)}>Сбросить расстояния</button>
  </div></details></>
}
