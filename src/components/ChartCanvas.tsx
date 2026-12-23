import { chartTextPlaceholders } from '../core/textPlaceholders'
import { readAxisScales, type AxisScaleReadout } from '../features/chart-renderer/echarts/axisScaleReadout'
import { CanvasSpacingOverlay } from './CanvasSpacingOverlay'
import { spacingDefaults, type SpacingGeometry, type SpacingKey } from '../features/editor/model/canvasSpacing'
import { canvasObjectFrame } from '../features/editor/model/canvasObjectLayout'
import { CanvasResizeHandles, CanvasResizePlaceholder, type CanvasResizePreview } from './CanvasResizeHandles'
import { canvasAxisCoordinate, canvasLegendTarget, editableCanvasAxisLabels } from '../features/chart-renderer/echarts/canvasTextOverrides'
import { bindCanvasWheel } from './canvasWheel'
import { CanvasTextInspector } from './CanvasTextInspector'
import { canvasTextHasScopes, isCanvasTextSection, swapsCanvasAxes, type CanvasTextTarget } from '../features/editor/model/canvasTextEditing'
import type { Rect } from '../features/chart-layout/geometry'
import { contrastText } from '../core/color'
import { applyCustomHover, nativeHoverStyle, softenedStyle } from '../features/chart-renderer/echarts/chartHover'
import { activeTooltipHtml, updateActiveTooltip } from '../features/chart-renderer/echarts/chartTooltip'
import { sharedHoverAxis, type SharedXHover } from '../features/chart-renderer/echarts/sharedAxisHover'
import { clickSelection, nearestPoint, sourceSeriesName, type PointHit } from '../features/chart-renderer/echarts/chartInteraction'
import '../features/chart-renderer/echarts/chartTooltip.css'
import { resolveDecoration, type DecorationTarget } from './decorationGeometry'
import { appendAnnotationText } from '../features/chart-export/annotationSvg'
import { AnnotationPlacementOverlay } from './AnnotationPlacementOverlay'
import { LineInsetOverlay, LineInsetRangePicker } from './LineInsetOverlay'
import { appendLineInset, createLineInset, insetPlot, lineInsetSource, relativeInsetFrame } from '../features/chart-renderer/echarts/lineInset'
import type { AnnotationPlacement, AnnotationTool } from './AnnotationSettings'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import './ChartCanvas.css'
import '../features/chart-renderer/echarts/chartText.css'
import chartTextCss from '../features/chart-renderer/echarts/chartText.css?inline'
import * as echarts from 'echarts/core'
import {
  AxisPointerComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { LabelLayout, UniversalTransition } from 'echarts/features'
import { loadEchartsForKind } from './echarts/loadEchartsForKind'
import { getChartPlugin, getSeriesColor } from '../core/chartRegistry'
import { sanitizeAnnotationHtml } from '../core/annotationHtml'
import type { ChartAnnotation, ChartConfig, ChartDecoration, ChartElementSelection, ChartKind, ChartSeriesSelection, DataTable } from '../core/types'
import { DecorationAnchorPicker, DecorationTextAnchorPicker, DecorationOverlay } from './DecorationOverlay'
import { AnnotationGuides } from './AnnotationGuides'
import type { AlignmentBox, AlignmentGuide } from './annotationAlignment'
import { AnnotationDisplay, CanvasTextDisplay } from './ChartCanvasDisplays'
import { AnnotationOverlay, type AnnotationSelectionClick } from './AnnotationOverlay'
import { measureTextWidth, wrapChartTitle, wrapMeasuredText } from '../core/textMetrics'
import { decorationGraphics, decorationPreviewPainter, type PlotBounds } from './chartDecorations'
import { usesHorizontalAxes } from '../core/chartKinds'
import type { ChartExportOptions, ExportTextBlock } from '../features/chart-export/chartExport'
import { DEFAULT_COMPOSITION_SPACING } from '../entities/chart/model/defaults'
import { renderScene, resolveNativeScene } from '../features/chart-renderer/echarts/renderScene'
import { invalidateTextLayoutCache, layoutText, plainTextDocument } from '../features/chart-layout/textLayout'
import { legacySelection, type ChartSelection } from '../entities/chart/model/ChartSelection'
import { advanceChartRender, failChartRender, initialChartRenderLifecycle, settleChartRender, type ChartRenderStatus } from './chartRenderLifecycle'
import { collectFontFamilies, normalizeFontFamilies, waitForChartFonts } from '../core/textFonts'
import { CanvasTextOverlay } from './CanvasTextOverlay'
import { samePlotConfig } from '../core/chartPlotConfig'
import { DirectLabelOverlay } from './DirectLabelOverlay'
import { extendGridLabelBaseline } from '../features/chart-renderer/echarts/gridLabelBaseline'
import { clipDateSpline } from '../features/chart-renderer/echarts/clipDateSpline'
import { applyDirectLabelPositions, capturePointLabelPositions, moveDirectLabel, restoreDirectLabelPositions, restorePointLabelPositions, type EditableDirectLabel } from '../features/chart-renderer/echarts/directLabelEditing'
import type { ResolvedScene } from '../entities/chart/model/ChartScene'

echarts.use([
  GridComponent,
  TooltipComponent,
  AxisPointerComponent,
  LegendComponent,
  GraphicComponent,
  MarkLineComponent,
  TitleComponent,
  UniversalTransition,
  LabelLayout,
  SVGRenderer,
])

const isHorizontalBar = swapsCanvasAxes
const chartIsBusy = (instance: echarts.ECharts) => Boolean((instance as unknown as { __flagInMainProcess?: boolean }).__flagInMainProcess)

export const positionYAxisTitleGraphic = <T extends object>(graphic: T, x: number, y: number, native: boolean): T & { left?: unknown; right?: unknown; top?: unknown; x?: number; y?: number } => native
  ? { ...graphic, top: undefined, y }
  : { ...graphic, left: undefined, right: undefined, top: undefined, x, y }

export interface ChartCanvasHandle {
  getPlotBounds?(): PlotBounds | null
  getMarkPositions?(): Map<string, { x: number; y: number }> | undefined
  getSharedXHover?(clientX: number, clientY: number): SharedXHover | undefined
  showSharedXHover?(hover?: SharedXHover): void
  relayPreviewPointer?(point?: { clientX: number; clientY: number }): void
  getSvg(): Promise<SVGSVGElement>
  exportSvg(options?: ChartExportOptions): Promise<void>
  exportPng(options?: ChartExportOptions): Promise<void>
}

export type ChartSettingsSection = 'right-y-axis-title' | 'right-y-axis-labels' | 'title' | 'subtitle' | 'x-axis-title' | 'y-axis-title' | 'x-axis-labels' | 'y-axis-labels' | 'grid' | 'legend' | 'values' | 'note' | 'source' | 'series' | 'element'
export type ChartTransitionMode = 'update' | 'morph' | 'fade' | 'none'
export const chartTransitionMode = (previous: ChartKind | null, next: ChartKind, reducedMotion: boolean): ChartTransitionMode => {
  if (reducedMotion) return 'none'
  if (!previous || previous === next) return 'update'
  const families: ChartKind[][] = [
    ['line', 'spline', 'step-line'],
    ['scatter', 'bubble', 'connected-scatter'],
    ['strip-plot', 'jitter-plot'],
    ['violinplot', 'raincloud'],
  ]
  return families.some((family) => family.includes(previous) && family.includes(next)) ? 'morph' : 'fade'
}

type CustomElementOption = Record<string, unknown> & { children?: CustomElementOption[]; shape?: Record<string, unknown>; style?: Record<string, unknown> }

const animateCustomElement = (element: CustomElementOption | null | undefined) => {
  if (!element) return element
  if (element.shape) element.shape = { transition: 'all', ...element.shape }
  if (element.style) element.style = { transition: 'all', enterFrom: { opacity: 0 }, ...element.style }
  element.children?.forEach(animateCustomElement)
  return element
}

// oxlint-disable-next-line react/only-export-components -- exported for the shared motion regression test
export function enableCustomSeriesTransitions(option: Record<string, unknown>, enabled: boolean) {
  if (!enabled) return
  const series = option.series as Array<{ type?: string; silent?: boolean; animation?: boolean; renderItem?: (...args: unknown[]) => CustomElementOption | null }> | undefined
  series?.forEach((item) => {
    if (item.type !== 'custom' || item.silent || item.animation === false || !item.renderItem) return
    const renderItem = item.renderItem
    item.renderItem = (...args) => animateCustomElement(renderItem(...args)) ?? null
  })
}

// oxlint-disable-next-line react/only-export-components -- exported for the export regression test
export function disableChartAnimations(option: Record<string, unknown>) {
  option.animation = false
  option.animationDuration = 0
  option.animationDurationUpdate = 0
  option.animationDelay = 0
  option.animationDelayUpdate = 0
  const series = option.series as Array<Record<string, unknown>> | undefined
  series?.forEach((item) => {
    item.animation = false
    item.animationDuration = 0
    item.animationDurationUpdate = 0
    item.animationDelay = 0
    item.animationDelayUpdate = 0
    item.progressive = 0
    delete item.universalTransition
  })
}

function flushChart(instance: echarts.ECharts) {
  extendGridLabelBaseline(instance)
  instance.getZr().flush()
}

async function withExportSvg(option: Record<string, unknown>, width: number, height: number, config: ChartConfig, scene: ResolvedScene | null, exportFile: (svg: SVGSVGElement) => Promise<void>) {
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px;visibility:hidden;pointer-events:none`
  document.body.append(host)
  const instance = echarts.init(host, undefined, { renderer: 'svg', width, height })
  try {
    instance.setOption(option, true)
    clipDateSpline(instance, config)
    flushChart(instance)
    if (scene) {
      applyDirectLabelPositions(instance, scene, config)
      instance.getZr().flush()
    }
    const svg = host.querySelector('svg')
    if (!svg) throw new Error('Не удалось подготовить график к экспорту')
    const textStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    textStyle.textContent = chartTextCss
    svg.prepend(textStyle)
    if (config.lineInset) appendLineInset(svg, scene, instance, option, config, contrastText(config.canvasBackground ?? '#ffffff', 4.5))
    await exportFile(svg)
  } finally {
    instance.dispose()
    host.remove()
  }
}

function fadePreviousPlot(container: HTMLElement, bounds: PlotBounds, duration: number) {
  container.querySelectorAll('.chart-transition-snapshot').forEach((snapshot) => snapshot.remove())
  const source = container.querySelector('svg')
  if (!source) return
  const snapshot = source.cloneNode(true) as SVGElement
  const width = Math.max(1, source.clientWidth), height = Math.max(1, source.clientHeight)
  snapshot.classList.add('chart-transition-snapshot')
  snapshot.setAttribute('aria-hidden', 'true')
  snapshot.style.clipPath = `inset(${Math.max(0, bounds.top)}px ${Math.max(0, width - bounds.right)}px ${Math.max(0, height - bounds.bottom)}px ${Math.max(0, bounds.left)}px)`
  snapshot.style.setProperty('--chart-transition-duration', `${duration}ms`)
  container.append(snapshot)
  requestAnimationFrame(() => snapshot.classList.add('is-leaving'))
  window.setTimeout(() => snapshot.remove(), duration + 50)
}
const chartTransitionFamily = (kind: ChartKind) => {
  if (kind === 'line' || kind === 'spline' || kind === 'step-line') return 'line'
  if (kind === 'scatter' || kind === 'bubble' || kind === 'connected-scatter') return 'xy'
  if (kind === 'strip-plot' || kind === 'jitter-plot') return 'distribution-points'
  if (kind === 'violinplot' || kind === 'raincloud') return 'distribution-density'
  return kind
}

const RHYTHM = { edge: DEFAULT_COMPOSITION_SPACING.canvasInsets.top, titleSubtitle: DEFAULT_COMPOSITION_SPACING.titleSubtitle, headerLegend: DEFAULT_COMPOSITION_SPACING.headerLegend, headerPlot: DEFAULT_COMPOSITION_SPACING.headerPlot, legendPlot: DEFAULT_COMPOSITION_SPACING.legendPlot, plotFooter: DEFAULT_COMPOSITION_SPACING.plotFooter, noteSource: DEFAULT_COMPOSITION_SPACING.noteSource } as const
interface Props {
  onAxisScaleReadout?(value?: AxisScaleReadout): void
  spacingFocus?: SpacingKey | null
  table: DataTable
  config: ChartConfig
  onSelect?(selection: ChartElementSelection): void
  onTreemapMove?(source: ChartElementSelection, target: ChartElementSelection, placement: 'before' | 'after'): void
  onSeriesSelect?(selection: ChartSeriesSelection): void
  resizable?: boolean
  onConfigChange?(config: ChartConfig): void
  onSettingsFocus?(section: ChartSettingsSection): void
  onClearSettingsFocus?(): void
  selectedSettingsSection?: ChartSettingsSection | null
  selectedSeriesName?: string | null
  selectedElementKey?: string | null
  selectedElementTarget?: ChartElementSelection['target']
  selectedCategoryLabel?: { axis: 'x' | 'y'; category: string } | null
  onAnnotationSelect?(id: string): void
  onAnnotationChange?(annotation: ChartAnnotation): void
  onAnnotationDuplicate?(annotation: ChartAnnotation): void
  onAnnotationDelete?(id: string): void
  annotationTool?: AnnotationTool | null
  onAnnotationPlace?(value: AnnotationPlacement): void
  onAnnotationCancel?(): void
  insetEditor?: { picking: boolean; selected: boolean; onSelect(): void; onCancel(): void }
  selectedAnnotationId?: string | null
  pickingDecorationText?: boolean
  onDecorationTextPick?(id: string, position: { x: number; y: number }): void
  onDecorationAnchorRequest?(kind: 'text' | 'data', endpoint?: 'start' | 'end'): void
  pickingDecorationPoint?: boolean
  onDecorationPointPick?(key: string): void
  onDecorationPointCancel?(): void
  onDecorationLayout?(decorations: ChartDecoration[]): void
  selectedDecorationId?: string | null
  onDecorationSelect?(id: string): void
  onDecorationChange?(decoration: ChartDecoration): void
  onRichTextChange?(field: 'title' | 'subtitle' | 'note' | 'source', html: string, text: string): void
  onCategoryLabelChange?(axis: 'x' | 'y', category: string, text: string): void
  onTextStyleChange?(field: 'title' | 'subtitle' | 'note' | 'source', style: Partial<ChartConfig['titleText']>): void
  disableViewGestures?: boolean
  embedded?: boolean
  viewZoom?: number
  onDirectLabelPositionsChange?(positions: NonNullable<ChartConfig['directLabelPositions']>): void
  directLabelControlsHost?: HTMLElement | null
}

interface AnnotationRun { text: string; color: string; bold: boolean; italic: boolean; underline?: boolean; backgroundColor?: string; textStrokeColor?: string; textStrokeWidth?: string; fontFamily?: string; fontSize?: number; fontWeight?: number }
interface RichLayout { left: number; top: number; width: number; size: number; baseSize: number }
interface CategoryLabelLayout extends Omit<RichLayout, 'baseSize'> { axis: 'x' | 'y'; category: string; style: ChartConfig['titleText']; rotation: number }
const richTextSize = (html: string | undefined, fallback: number) => Math.max(fallback, ...[...(html ?? '').matchAll(/font-size\s*:\s*([\d.]+)px/gi)].map((match) => Number(match[1]) || fallback))
function annotationRuns(annotation: ChartAnnotation, defaults: Omit<AnnotationRun, 'text'> = { color: '#292929', bold: false, italic: false, underline: false }): AnnotationRun[] {
  if (!annotation.html) return annotation.fragments.map(({ text, color, bold, italic, underline, backgroundColor }) => ({ text, color, bold, italic, underline, backgroundColor }))
  const root = document.createElement('div'); root.innerHTML = sanitizeAnnotationHtml(annotation.html)
  const runs: AnnotationRun[] = []
  const shadowColor = (value: string) => value.match(/#[\da-f]{3,8}|rgba?\([^)]+\)/i)?.[0]
  const walk = (node: Node, state: Omit<(typeof runs)[number], 'text'>) => {
    if (node.nodeType === Node.TEXT_NODE) { if (node.textContent) runs.push({ ...state, text: node.textContent }); return }
    if (!(node instanceof HTMLElement)) return
    if (node.tagName === 'BR') { runs.push({ ...state, text: '\n' }); return }
    const block = ['DIV', 'P'].includes(node.tagName)
    if (block && runs.length && !runs.at(-1)!.text.endsWith('\n')) runs.push({ ...state, text: '\n' })
    const start = runs.length
    const weight = node.style.fontWeight
    const decoration = node.style.textDecorationLine || node.style.textDecoration
    const explicitBold = weight ? Number(weight) >= 600 || weight === 'bold' : undefined
    const explicitItalic = node.style.fontStyle ? node.style.fontStyle === 'italic' : undefined
    const explicitUnderline = decoration ? decoration.includes('underline') : undefined
    const fontWeight = weight ? weight === 'normal' ? 400 : weight === 'bold' ? 700 : Number(weight) || state.fontWeight : ['B', 'STRONG'].includes(node.tagName) ? Math.max(700, state.fontWeight ?? 0) : state.fontWeight
    const next = { ...state, fontWeight, color: node.style.color || state.color, backgroundColor: node.style.backgroundColor ? (node.style.backgroundColor === 'transparent' ? undefined : node.style.backgroundColor) : state.backgroundColor, textStrokeColor: node.style.webkitTextStrokeColor || shadowColor(node.style.textShadow) || state.textStrokeColor, textStrokeWidth: node.style.webkitTextStrokeWidth || (node.style.textShadow ? '2' : state.textStrokeWidth), bold: ['B', 'STRONG'].includes(node.tagName) ? true : explicitBold ?? state.bold, italic: ['I', 'EM'].includes(node.tagName) ? true : explicitItalic ?? state.italic, underline: node.tagName === 'U' ? true : explicitUnderline ?? state.underline, fontFamily: node.style.fontFamily || state.fontFamily, fontSize: Number.parseFloat(node.style.fontSize) || state.fontSize }
    node.childNodes.forEach((child) => walk(child, next))
    if (block && (runs.length === start || !runs.at(-1)!.text.endsWith('\n'))) runs.push({ ...next, text: '\n' })
  }
  root.childNodes.forEach((node) => walk(node, { ...defaults, color: annotation.fragments[0]?.color ?? defaults.color }))
  while (runs.at(-1)?.text === '\n') runs.pop()
  const merged = runs.reduce<AnnotationRun[]>((result, run) => {
    const previous = result.at(-1)
    const sameStyle = previous && previous.color === run.color && previous.bold === run.bold && previous.italic === run.italic && previous.underline === run.underline && previous.backgroundColor === run.backgroundColor && previous.textStrokeColor === run.textStrokeColor && previous.textStrokeWidth === run.textStrokeWidth && previous.fontFamily === run.fontFamily && previous.fontSize === run.fontSize && previous.fontWeight === run.fontWeight
    if (sameStyle) previous.text += run.text
    else result.push({ ...run })
    return result
  }, [])
  return merged.length ? merged : annotation.fragments.map(({ text, color, bold, italic, underline, backgroundColor }) => ({ text, color, bold, italic, underline, backgroundColor }))
}
function richBlockStyle(html: string | undefined, plain: string, style: ChartConfig['titleText'], renderedSize = style.size) {
  if (!html) return null
  const runs = annotationRuns({ id: '', x: 0, y: 0, width: 0, fontFamily: style.fontFamily, fontSize: renderedSize, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: style.align, fragments: [{ id: '', text: plain, color: style.color, bold: style.weight >= 600, italic: style.italic }], html }, { color: style.color, bold: style.weight >= 600, italic: style.italic, underline: false, fontFamily: style.fontFamily, fontSize: renderedSize })
  const richRuns = runs.map(({ textStrokeColor: _strokeColor, textStrokeWidth: _strokeWidth, ...run }) => run)
  const safe = (value: string) => value.replaceAll('{', '\\{').replaceAll('}', '\\}')
  return {
    text: richRuns.map((run, index) => `{fragment${index}|${safe(run.text)}}`).join(''),
    rich: Object.fromEntries(richRuns.map((run, index) => [`fragment${index}`, { fill: run.color, fontFamily: run.fontFamily ?? style.fontFamily, fontSize: run.fontSize ?? renderedSize, fontWeight: run.fontWeight ?? (run.bold ? 700 : 400), fontStyle: run.italic ? 'italic' : 'normal', textDecoration: run.underline ? 'underline' : 'none', backgroundColor: run.backgroundColor, padding: 0, lineHeight: Math.round((run.fontSize ?? renderedSize) * style.lineHeight / 100) }])),
  }
}

function exportRichBlock(html: string, plain: string, style: ChartConfig['titleText'], layout: RichLayout): ExportTextBlock {
  const runs = annotationRuns({ id: '', x: 0, y: 0, width: layout.width, fontFamily: style.fontFamily, fontSize: layout.baseSize, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: style.align, fragments: [{ id: '', text: plain, color: style.color, bold: style.weight >= 600, italic: style.italic }], html }, { color: style.color, bold: style.weight >= 600, italic: style.italic, underline: false, fontFamily: style.fontFamily, fontSize: layout.baseSize })
  return {
    left: layout.left, top: layout.top, width: layout.width, style: { ...style, size: layout.baseSize },
    runs: runs.map((run) => ({ text: run.text, color: run.color, fontFamily: run.fontFamily, fontSize: run.fontSize, fontWeight: run.fontWeight ?? (run.bold ? Math.max(700, style.weight) : style.weight >= 600 ? 400 : style.weight), italic: run.italic, underline: run.underline, backgroundColor: run.backgroundColor })),
  }
}

function cloneChartOption<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneChartOption(item)) as T
  if (value instanceof Date) return new Date(value.getTime()) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneChartOption(item)])) as T
  return value
}
// oxlint-disable-next-line react/only-export-components -- exported for a renderer regression test
// oxlint-disable-next-line react/only-export-components -- exported for selection rendering regression tests
export function applySeriesVisualState(option: Record<string, unknown>, config: ChartConfig, selectedSeriesName?: string | null, selectedElementKey?: string | null, hoveredSeriesName?: string | null, hoveredElementKey?: string | null) {
  if (selectedElementKey?.startsWith('category-label:')) selectedElementKey = null
  type VisualSeries = { preserveLayerOrder?: boolean; sourceSeriesName?: string; hoverScope?: 'series' | 'element'; renderItem?: unknown; labelLayer?: boolean; id?: string; name?: string; segmentOf?: string; segmentKey?: string; customBarOf?: string; interactionLayer?: 'hit'; type?: string; silent?: boolean; z?: number; itemStyle?: Record<string, unknown>; lineStyle?: Record<string, unknown>; areaStyle?: Record<string, unknown>; label?: Record<string, unknown>; endLabel?: Record<string, unknown>; emphasis?: Record<string, unknown>; blur?: Record<string, unknown>; data?: Array<Record<string, unknown> | null> }
  const series = option.series as VisualSeries[] | undefined
  const selectedPoint = selectedElementKey ? series?.flatMap((item) => item.data ?? []).find((point) => point?.elementKey === selectedElementKey) : undefined
  const selectedOwner = typeof selectedPoint?.sourceSeriesName === 'string' ? selectedPoint.sourceSeriesName : selectedElementKey?.startsWith('treemap-group:') ? selectedElementKey.slice('treemap-group:'.length) : selectedElementKey?.split('\u001f')[0]
  const activeSeriesName = selectedElementKey ? selectedOwner ?? selectedSeriesName ?? null : hoveredSeriesName ?? selectedSeriesName ?? null
  const background = config.canvasBackground ?? '#ffffff'
  const seriesOrder = [...new Set(series?.flatMap((item) => {
    const name = item.sourceSeriesName ?? item.segmentOf ?? item.customBarOf ?? item.name
    return name && !name.startsWith('__') ? [name] : []
  }) ?? [])]
  const strengthFor = (owner: string | undefined, key?: unknown) => !activeSeriesName ? 0 : owner !== activeSeriesName ? 1 : selectedElementKey && key !== selectedElementKey ? .45 : 0
  const paint = (style: Record<string, unknown> | undefined, strength: number) => strength ? softenedStyle(style, background, strength) : style
  const paintLabel = (label: Record<string, unknown> | undefined, strength: number): Record<string, unknown> | undefined => {
    if (!label || !strength) return label
    const rich = label.rich as Record<string, Record<string, unknown>> | undefined
    return { ...softenedStyle(label, background, strength), ...(rich ? { rich: Object.fromEntries(Object.entries(rich).map(([key, style]) => [key, softenedStyle(style, background, strength)])) } : {}) }
  }
  series?.forEach((item) => {
    if (item.interactionLayer === 'hit') { item.emphasis = { disabled: true }; return }
    const name = item.sourceSeriesName ?? item.segmentOf ?? item.customBarOf ?? item.name
    if (!name || name.startsWith('__') || item.silent && !item.segmentOf && !item.customBarOf && !item.labelLayer) return
    if (item.emphasis) delete item.emphasis.focus
    delete item.blur
    const color = typeof item.lineStyle?.color === 'string' ? item.lineStyle.color : typeof item.itemStyle?.color === 'string' ? item.itemStyle.color : getSeriesColor(config, name, Math.max(0, seriesOrder.indexOf(name)))
    const strength = strengthFor(name, item.segmentKey)
    const custom = item.type === 'custom'
    const labelStrength = hoveredSeriesName && !selectedElementKey && name !== activeSeriesName ? 1 : 0
    item.label = paintLabel(item.label, labelStrength)
    item.endLabel = paintLabel(item.endLabel, labelStrength)
    if (item.emphasis?.label) item.emphasis.label = paintLabel(item.emphasis.label as Record<string, unknown>, labelStrength)
    if (item.emphasis?.endLabel) item.emphasis.endLabel = paintLabel(item.emphasis.endLabel as Record<string, unknown>, labelStrength)
    // Calendar cells use ECharts' own hover state so crossing days doesn't replace the series.
    const nativeHover = config.kind === 'calendar-heatmap' && !activeSeriesName
    if (custom) {
      if (!nativeHover) applyCustomHover(item, name, activeSeriesName, selectedElementKey ? null : hoveredElementKey ?? null, selectedElementKey ?? null, Boolean(hoveredSeriesName), background)
    } else {
      item.itemStyle = paint(item.itemStyle ?? { color }, strength)
      item.lineStyle = paint(item.lineStyle, strength)
      item.areaStyle = paint(item.areaStyle, strength)
    }
    item.emphasis = { ...item.emphasis, scale: false, disabled: !nativeHover, itemStyle: nativeHoverStyle(item.itemStyle, item.itemStyle?.color ?? color), lineStyle: item.lineStyle, areaStyle: item.areaStyle }
    item.z = Number(item.z ?? 2) + (name === activeSeriesName && !item.preserveLayerOrder ? 1000 : 0) + (item.labelLayer ? 2000 : 0)
    if (custom) return
    item.data?.forEach((point) => {
      if (!point || typeof point !== 'object' || Array.isArray(point)) return
      const owner = typeof point.sourceSeriesName === 'string' ? point.sourceSeriesName : name
      const pointStrength = strengthFor(owner, point.elementKey)
      const pointLabelStrength = hoveredSeriesName && !selectedElementKey && owner !== activeSeriesName ? 1 : 0
      if (point.label) point.label = paintLabel(point.label as Record<string, unknown>, pointLabelStrength)
      const emphasis = point.emphasis as Record<string, unknown> | undefined
      if (emphasis?.label) emphasis.label = paintLabel(emphasis.label as Record<string, unknown>, pointLabelStrength)
      const original = point.itemStyle as Record<string, unknown> | undefined
      // Data paint must override muted series defaults for the selected mark.
      const otherPointInHoveredSeries = item.type === 'scatter' && hoveredElementKey && !selectedElementKey && owner === activeSeriesName && point.elementKey !== hoveredElementKey
      point.itemStyle = paint(original ?? { color }, otherPointInHoveredSeries ? .45 : pointStrength)
      point.emphasis = { ...(point.emphasis as object), itemStyle: nativeHoverStyle(point.itemStyle as Record<string, unknown>, original?.color ?? color) }
    })
  })
  const graphics = option.graphic as Array<{ sourceSeriesName?: string; z?: number; comparisonConnectorSeriesNames?: string[]; children?: Array<{ style?: Record<string, unknown> }> }> | undefined
  graphics?.forEach((graphic) => {
    if (graphic.sourceSeriesName === activeSeriesName) graphic.z = 1000 + Number(graphic.z ?? 0)
    const names = graphic.comparisonConnectorSeriesNames
    if (!names?.length) return
    graphic.children?.forEach((child) => { child.style = paint(child.style, activeSeriesName && !names.includes(activeSeriesName) ? 1 : selectedElementKey ? .45 : 0) })
  })
}
function applyEditorVisualState(option: Record<string, unknown>, config: ChartConfig, selectedSeriesName?: string | null, selectedElementKey?: string | null, hoveredSeriesName?: string | null, selectedSettingsSection?: ChartSettingsSection | null, selectedElementTarget?: ChartElementSelection['target'], hoveredElementKey?: string | null) {
  const selectionStyle = { backgroundColor: 'rgba(0,0,0,0)', borderColor: contrastText(config.canvasBackground ?? '#ffffff', 4.5), borderWidth: 1, borderRadius: 5, padding: [2, 4] }
  const labelSelectionStyle = { ...selectionStyle, padding: 0 }
  applySeriesVisualState(option, config, selectedSeriesName, selectedElementKey, hoveredSeriesName, hoveredElementKey)
  if (option.tooltip) {
    const tooltip = option.tooltip as { show?: boolean }
    const elementSelected = selectedElementKey && !selectedElementKey.startsWith('category-label:') && (!selectedElementTarget || selectedElementTarget === 'element')
    option.tooltip = { ...tooltip, show: elementSelected ? false : tooltip.show ?? true }
  }
  if (selectedSettingsSection === 'values') {
    const series = option.series as Array<{ label?: Record<string, unknown>; data?: Array<Record<string, unknown> | null> }> | undefined
    series?.forEach((item) => {
      if (item.label?.show) item.label = { ...item.label, ...labelSelectionStyle }
      item.data?.forEach((point) => { if (point?.label && (point.label as { show?: boolean }).show) point.label = { ...(point.label as object), ...labelSelectionStyle } })
    })
  }
}

function resetCachedVisualStyles(option: Record<string, unknown>) {
  const reset = (item: Record<string, unknown>, opacity = 1) => {
    if (item.interactionLayer === 'hit') return
    // ECharts merges styles; explicitly clear properties added by selection.
    item.itemStyle = { opacity, shadowBlur: 0, shadowColor: 'transparent', ...(item.itemStyle as object) }
    for (const key of ['label', 'endLabel']) if (item[key]) item[key] = { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0, ...(item[key] as object) }
    for (const point of (item.data ?? item.children ?? []) as unknown[]) if (point && !Array.isArray(point) && typeof point === 'object') reset(point as Record<string, unknown>, (item.itemStyle as { opacity: number }).opacity)
  }
  const series = option.series as Array<Record<string, unknown>> | undefined
  series?.forEach((item) => reset(item))
}

function interactionGraphics(display: unknown[], clean: unknown[], config: ChartConfig, section?: ChartSettingsSection | null) {
  const originals = new Map((clean as CustomElementOption[]).map((item) => [item.id, item]))
  return (display as CustomElementOption[]).filter((item) => !String(item.id).startsWith('decoration-') && !String(item.id).startsWith('annotation-')).map((item) => {
    const base = item.id == null ? undefined : originals.get(item.id)
    const result = { ...item, ...(base ? { style: cloneChartOption(base.style), children: cloneChartOption(base.children), z: base.z } : {}) }
    const fields: Record<string, 'title' | 'subtitle' | 'note' | 'source'> = { 'chart-title-hit': 'title', 'chart-subtitle-hit': 'subtitle', 'chart-note': 'note', 'chart-source': 'source' }
    const field = fields[String(item.id)]
    if (field) {
      result.style = { ...result.style, backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0, opacity: config[`${field}Html`] || section === field ? 0 : 1 }
    }
    if (String(item.id).startsWith('native-selection-hit-')) result.style = { fill: 'rgba(0,0,0,0)' }

    return result
  })
}

export const ChartCanvas = forwardRef<ChartCanvasHandle, Props>(
  ({ onAxisScaleReadout, spacingFocus, resizable = false, pickingDecorationText, onDecorationTextPick, onDecorationAnchorRequest, pickingDecorationPoint, onDecorationPointPick, onDecorationPointCancel, annotationTool, onAnnotationPlace, onAnnotationCancel, insetEditor, table, config: committedConfig, onSelect: onSelectProp, onTreemapMove, onSeriesSelect: onSeriesSelectProp, onConfigChange, onSettingsFocus: onSettingsFocusProp, onClearSettingsFocus: onClearSettingsFocusProp, selectedSettingsSection, selectedSeriesName, selectedElementKey, selectedElementTarget, selectedCategoryLabel: requestedCategoryLabel, onAnnotationSelect: onAnnotationSelectProp, onAnnotationChange, onAnnotationDuplicate, onAnnotationDelete, selectedAnnotationId, selectedDecorationId, onDecorationLayout, onDecorationSelect: onDecorationSelectProp, onDecorationChange: onDecorationChangeProp, onRichTextChange, onCategoryLabelChange, onTextStyleChange, onDirectLabelPositionsChange, directLabelControlsHost, viewZoom = 1, disableViewGestures = false, embedded = false }, ref) => {
    const [annotationPreview, setAnnotationPreview] = useState<ChartAnnotation | null>(null)
    const [decorationPreview, setDecorationPreview] = useState<ChartDecoration | null>(null)
    const [canvasResizePreview, setCanvasResizePreview] = useState<CanvasResizePreview | null>(null)
    const inputConfig = committedConfig
    const [canvasTextTarget, setCanvasTextTarget] = useState<CanvasTextTarget | null>(null)
    const [textScope, setTextScope] = useState<'item' | 'group'>('group')
    const textClick = useRef<{ x: number; y: number; text: string; bounds?: CanvasTextTarget['bounds'] }>({ x: 0, y: 0, text: '' })
    const pendingTextTarget = useRef<Pick<CanvasTextTarget, 'category' | 'legend' | 'guide' | 'tick' | 'graphic'>>({})
    const openCanvasText = useRef<(section: ChartSettingsSection) => void>(() => {})
    const callbacks = { onSelect: onSelectProp, onSeriesSelect: onSeriesSelectProp, onSettingsFocus: onSettingsFocusProp, onClearSettingsFocus: onClearSettingsFocusProp, onAnnotationSelect: onAnnotationSelectProp, onDecorationChange: onDecorationChangeProp, onDecorationSelect: onDecorationSelectProp, onConfigChange }
    const callbackRef = useRef(callbacks)
    callbackRef.current = callbacks
    const { onSelect, onSeriesSelect, onSettingsFocus, onClearSettingsFocus, onAnnotationSelect, onDecorationChange, onDecorationSelect } = useMemo(() => ({
      onSelect: (...args: Parameters<NonNullable<Props['onSelect']>>) => callbackRef.current.onSelect?.(...args),
      onSeriesSelect: (...args: Parameters<NonNullable<Props['onSeriesSelect']>>) => callbackRef.current.onSeriesSelect?.(...args),
      onSettingsFocus: (section: ChartSettingsSection) => { callbackRef.current.onSettingsFocus?.(section); openCanvasText.current(section) },
      onClearSettingsFocus: (...args: Parameters<NonNullable<Props['onClearSettingsFocus']>>) => callbackRef.current.onClearSettingsFocus?.(...args),
      onAnnotationSelect: (...args: Parameters<NonNullable<Props['onAnnotationSelect']>>) => callbackRef.current.onAnnotationSelect?.(...args),
      onDecorationChange: (...args: Parameters<NonNullable<Props['onDecorationChange']>>) => callbackRef.current.onDecorationChange?.(...args),
      onDecorationSelect: (...args: Parameters<NonNullable<Props['onDecorationSelect']>>) => callbackRef.current.onDecorationSelect?.(...args),
    }), [])
    const normalizedConfig = useMemo(() => normalizeFontFamilies({ ...committedConfig, axisTitleMode: 'standard' as const, autoFitCanvas: disableViewGestures ? committedConfig.autoFitCanvas ?? true : true }), [committedConfig, disableViewGestures])
    const config = normalizedConfig
    const canvasUiInk = contrastText(config.canvasBackground ?? '#ffffff', 4.5)
    const container = useRef<HTMLDivElement>(null)
    const viewport = useRef<HTMLDivElement>(null)
    const [canvasScale, setCanvasScale] = useState(1)
    const [gestureZoom, setGestureZoom] = useState(viewZoom)
    const [viewPan, setViewPan] = useState({ x: 0, y: 0 })
    const [renderError, setRenderError] = useState('')
    const [readyKind, setReadyKind] = useState<ChartKind | null>(null)
    const [renderedChartKind, setRenderedChartKind] = useState<ChartKind | null>(null)
    const [renderedPlotKind, setRenderedPlotKind] = useState('')
    const [renderAnimationEnabled, setRenderAnimationEnabled] = useState(false)
    const [renderRetry, setRenderRetry] = useState(0)
    const [renderLifecycle, setRenderLifecycle] = useState(initialChartRenderLifecycle)
    const requestedFontFamilies = useMemo(() => collectFontFamilies(normalizedConfig), [normalizedConfig])
    const fontSignature = `${requestedFontFamilies.join('|')}|${(config.customFonts ?? []).map(({ name, dataUrl, weight, style }) => `${name}:${weight ?? 400}:${style ?? 'normal'}:${dataUrl}`).join('|')}`
    const fontRequest = useRef({ families: requestedFontFamilies, customFonts: config.customFonts })
    fontRequest.current = { families: requestedFontFamilies, customFonts: config.customFonts }
    const [readyFontSignature, setReadyFontSignature] = useState('')
    const [plotBounds, setPlotBounds] = useState<PlotBounds | null>(null)
    const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([])
    const [textAnchorHeights, setTextAnchorHeights] = useState<Record<string, number>>({})
    const [decorationTargets, setDecorationTargets] = useState<DecorationTarget[]>([])
    const [resolvedDecorations, setResolvedDecorations] = useState<ChartDecoration[]>([])
    const previewPaint = useRef<{ annotationId?: string; decorationId?: string; revision: number; paint: ReturnType<typeof decorationPreviewPainter> } | null>(null)
    const decorationTargetsRef = useRef<DecorationTarget[]>([])
    const [richLayouts, setRichLayouts] = useState<Partial<Record<'title' | 'subtitle' | 'note' | 'source', RichLayout>>>({})
    const [categoryLabelLayout, setCategoryLabelLayout] = useState<CategoryLabelLayout | null>(null)
    const chart = useRef<echarts.ECharts | null>(null)
    const gestureZoomRef = useRef(viewZoom)
    const spacePressed = useRef(false)
    const suppressPanClick = useRef(false)
    const panDrag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)
    const viewPanRef = useRef(viewPan)
    viewPanRef.current = viewPan
    const renderRevision = useRef(0)
    const displayOption = useRef<Record<string, unknown> | null>(null)
    const spacingGeometry = useRef<SpacingGeometry | null>(null)
    const exportScene = useRef<ResolvedScene | null>(null)
    const hoverAxisCache = useRef<{ scene: ResolvedScene; instance: echarts.ECharts; axis: ReturnType<typeof sharedHoverAxis> } | null>(null)
    const sharedHoverLine = useRef<HTMLDivElement>(null)
    const sharedHoverPosition = useRef<{ line: HTMLDivElement; x: number; y: number; height: number } | null>(null)
    const [directLabels, setDirectLabels] = useState<EditableDirectLabel[]>([])
    const directLabelsRef = useRef(directLabels)
    directLabelsRef.current = directLabels
    const currentConfig = useRef(config)
    currentConfig.current = config
    const reapplyDirectLabels = useMemo(() => (instance: echarts.ECharts) => {
      if (!exportScene.current || !currentConfig.current.showDirectLabels || instance.isDisposed()) return
      restoreDirectLabelPositions(instance)
      setDirectLabels(applyDirectLabelPositions(instance, exportScene.current, currentConfig.current))
    }, [])
    const exportOption = useRef<Record<string, unknown> | null>(null)
    const renderCache = useRef<{ table: DataTable; config: ChartConfig; instance: echarts.ECharts; fontSignature: string; category: typeof requestedCategoryLabel; baseSeries: unknown; section?: ChartSettingsSection | null; series?: string | null; element?: string | null; target?: ChartElementSelection['target']; hover?: string | null; hoverKey?: string | null } | null>(null)
    const selectionRef = useRef({ selectedElementKey, selectedTreemapSeriesName: '', selectedSettingsSection })
    const renderedKind = useRef<ChartKind | null>(null)
    const nativeTreemapHits = useRef<Array<{ rect: { x: number; y: number; width: number; height: number }; info: { elementKey: string; sourceSeriesName: string; displayCategory: string; displayValue: string; displayLabel?: string; displayColor?: string } }>>([])
    const editableAxisLabels = useRef(new Map<string, { sourceKey: string; displayText: string; editable: boolean }>())
    const clickedSeries = useRef<string | null>(null)
    const pointHits = useRef<PointHit[]>([])
    const [pointIndicator, setPointIndicator] = useState<{ x: number; y: number; radius: number } | null>(null)
    openCanvasText.current = (section) => {
      if (suppressPanClick.current) return
      if (!onConfigChange || !isCanvasTextSection(section)) { setCanvasTextTarget(null); return }
      const pending = pendingTextTarget.current
      pendingTextTarget.current = {}
      let legend = pending.legend
      if (section === 'legend' && !legend) {
        const scene = exportScene.current
        const text = textClick.current.text.replace(/\s+/g, ' ').trim()
        const rect = container.current?.getBoundingClientRect()
        const hit = rect && directLabelsRef.current.find(({ nameBounds: bounds }) => {
          const x = (textClick.current.x - rect.x) * (config.canvasWidth ?? 1000) / rect.width, y = (textClick.current.y - rect.y) * (config.canvasHeight ?? 563) / rect.height
          return x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height
        })
        const sources: Array<{ id: string; name: string }> = !scene ? [] : scene.plot.kind === 'dual-axis' ? scene.plot.layers.flatMap<{ id: string; name: string }>((layer) => layer.plot.series)
          : 'sourceGroups' in scene.plot ? scene.plot.sourceGroups.map(({ sourceSeriesId, sourceName }) => ({ id: sourceSeriesId, name: sourceName }))
          : 'series' in scene.plot ? scene.plot.series : []
        const guide = scene?.guides.filter((guide) => guide.kind === 'categorical-legend' || guide.kind === 'direct-series').find((guide) => guide.visible)
        const item = guide?.items.find((item) => hit && 'seriesId' in item ? hit.id.startsWith(`${config.kind}:${item.seriesId}:`) : item.label.replace(/\s+/g, ' ').trim() === text)
        if (item && guide?.kind === 'direct-series' && 'seriesId' in item) {
          const series = sources.find((series) => series.id === (item.sourceSeriesId ?? item.seriesId))
          if (series) {
            const directSeries = guide.items.flatMap((entry) => {
              const source = sources.find((candidate) => candidate.id === (entry.sourceSeriesId ?? entry.seriesId))
              return entry.visible && source ? [source.name] : []
            })
            legend = { name: series.name, text: item.label, color: item.color, direct: true, directSeries }
          }
        } else if (scene && item && 'target' in item) {
          legend = canvasLegendTarget(scene, item)
        }
      }
      const scene = exportScene.current
      const guide = pending.guide ?? (section === 'legend' && !legend ? scene?.guides.find((guide) => guide.kind === 'color-scale' || guide.kind === 'size-scale')?.kind : undefined)
      let graphic = pending.graphic
      if (!legend && !graphic && !pending.tick && !pending.category && (guide || section === 'y-axis-labels')) {
        const find = (items: Array<{ id?: string; type?: string; style?: { text?: string }; children?: unknown[] }>): void => {
          for (const item of items) {
            if (item.type === 'text' && item.id && item.style?.text?.replace(/\s+/g, ' ').trim() === textClick.current.text.replace(/\s+/g, ' ').trim()) graphic = { id: item.id, text: item.style.text }
            if (item.children) find(item.children as typeof items)
          }
        }
        find((displayOption.current?.graphic ?? []) as Parameters<typeof find>[0])
      }
      const targetGuide = guide === 'size-scale' && graphic && graphic.id !== 'size-scale-title' ? undefined : guide
      if (!textClick.current.bounds) {
        const labels = [...(container.current?.querySelectorAll('svg text') ?? [])].map((label) => ({ label, bounds: label.getBoundingClientRect() })).filter(({ bounds }) => bounds.width && bounds.height)
        const distance = (r: DOMRect) => Math.hypot(Math.max(r.left - textClick.current.x, 0, textClick.current.x - r.right), Math.max(r.top - textClick.current.y, 0, textClick.current.y - r.bottom))
        const closest = labels.sort((a, b) => distance(a.bounds) - distance(b.bounds))[0]
        if (closest && distance(closest.bounds) < 40) { const r = closest.bounds; textClick.current = { ...textClick.current, text: closest.label.textContent ?? '', bounds: { x: r.x, y: r.y, width: r.width, height: r.height } } }
      }
      const target = { section, ...(targetGuide === 'color-scale' || targetGuide === 'size-scale' ? { guide: targetGuide } : {}), x: textClick.current.x, y: textClick.current.y, bounds: textClick.current.bounds, ...pending, legend, graphic }
      setTextScope(canvasTextHasScopes(target) ? 'group' : 'item')
      setCanvasTextTarget(target)
    }
    const textGroupRegions = useCallback((target: CanvasTextTarget): Rect[] => {
      const scene = exportScene.current
      if (!scene) return []
      const { axes, plot, reservations } = scene.geometry
      if (target.section === 'legend') {
        if (target.legend?.direct) return directLabelsRef.current.map((label) => label.nameBounds)
        const rail = reservations[`guide:${target.guide ?? 'legend'}`] ?? (target.guide && scene.geometry.guides[target.guide])
        return rail ? [rail] : []
      }
      if (!target.section.endsWith('-labels')) return []
      const x = target.section === 'x-axis-labels'
      const category = 'categoryAxis' in scene.plot && (scene.plot.categoryAxis.orientation === 'horizontal') === x
      const lane = 'laneAxis' in scene.plot && (scene.plot.laneAxis.orientation === 'horizontal') === x ? axes[scene.plot.laneAxis.id] : undefined
      const rail = target.section === 'right-y-axis-labels' ? axes.rightValue : (x ? axes.x : axes.y) ?? lane ?? (category ? axes.category : axes.row ?? axes.value)
      if (!rail) return []
      return x ? [{ ...rail, x: plot.x, width: plot.width }] : [{ ...rail, y: plot.y, height: plot.height }]
    }, [])
    const closeCanvasText = useMemo(() => () => setCanvasTextTarget(null), [])
    useEffect(() => { if (canvasTextTarget && selectedSettingsSection !== canvasTextTarget.section) setCanvasTextTarget(null) }, [selectedSettingsSection, canvasTextTarget])
    const selectElement = useMemo(() => (element: ChartElementSelection) => {
      if (config.panelReferenceLines?.some((reference) => `reference:${reference.id}` === element.seriesName)) {
        onSeriesSelect?.({ name: element.seriesName, color: element.color ?? getSeriesColor(config, element.seriesName, 0) }); onSettingsFocus?.('series'); return
      }
      if (element.key.startsWith('sankey-') || config.kind === 'waterfall' || config.kind === 'arrow-plot') {
        onSelect?.(element)
        onSettingsFocus?.('element')
        return
      }
      const result = clickSelection(element, clickedSeries.current)
      if (!result) return
      if (result.kind === 'series') {
        clickedSeries.current = result.selection.name
        onSeriesSelect?.(result.selection)
        onSettingsFocus?.('series')
      } else {
        onSelect?.(result.selection)
        onSettingsFocus?.('element')
      }
    }, [onSelect, onSeriesSelect, onSettingsFocus, config])
    const treemapDrag = useRef<{ source: ChartElementSelection; click: ChartElementSelection; start: [number, number]; moved: boolean; target?: ChartElementSelection; placement?: 'before' | 'after'; signature?: string } | null>(null)
    const suppressTreemapClick = useRef(false)
    const treemapDragPreview = useRef<HTMLDivElement | null>(null)
    const treemapDropIndicator = useRef<HTMLDivElement | null>(null)
    const [hoveredSeriesName, setHoveredSeriesName] = useState<string | null>(null)
    const hoveredSeriesRef = useRef<string | null>(null)
    const [hoveredElementKey, setHoveredElementKey] = useState<string | null>(null)
    const hoverNeedsElement = useRef(true)
    const hoverRevision = useRef(0)
    const setMarkHover = useCallback((name: string | null, key: string | null = null) => {
      hoverRevision.current++
      if (hoveredSeriesRef.current !== name) {
        hoveredSeriesRef.current = name
        updateActiveTooltip(name)
        setHoveredSeriesName(name)
      }
      setHoveredElementKey(hoverNeedsElement.current ? key : null)
    }, [])
    const clearMarkHoverAfterMove = useCallback(() => {
      const revision = ++hoverRevision.current
      // A move between marks emits mouseout and mouseover in the same dispatch.
      queueMicrotask(() => {
        if (revision === hoverRevision.current) setMarkHover(null)
      })
    }, [setMarkHover])
    const selectedTreemapSeriesName = selectedSeriesName ?? (selectedElementKey?.startsWith('treemap-group:') ? selectedElementKey.slice('treemap-group:'.length) : selectedElementKey?.split('\u001f')[0])
    selectionRef.current = { selectedElementKey, selectedTreemapSeriesName: selectedTreemapSeriesName ?? '', selectedSettingsSection }
    const activeCategoryLabel = useMemo(() => requestedCategoryLabel ?? (() => {
      const match = selectedElementTarget === 'category-label' && selectedElementKey?.match(/^category-label:([xy]):(.*)$/)
      return match ? { axis: match[1] as 'x' | 'y', category: match[2] } : null
    })(), [requestedCategoryLabel, selectedElementKey, selectedElementTarget])
    const selectedCategoryLabel = activeCategoryLabel
    const chartLayoutReady = renderedChartKind != null
    const beginRenderCycle = (status: ChartRenderStatus) => {
      const revision = ++renderRevision.current
      setRenderLifecycle((current) => ({ ...current, revision, status }))
      return revision
    }

    useEffect(() => { clickedSeries.current = selectedSeriesName ?? null }, [selectedSeriesName])

    useEffect(() => {
      let active = true
      beginRenderCycle('loading-modules')
      setReadyKind(null)
      setRenderError('')
      loadEchartsForKind(config.kind)
        .then(() => { if (active) setReadyKind(config.kind) })
        .catch((cause) => {
          if (!active) return
          setRenderLifecycle((current) => failChartRender(current, renderRevision.current))
          setRenderError(cause instanceof Error ? cause.message : 'Не удалось загрузить модуль графика')
        })
      return () => { active = false }
    }, [config.kind])

    useEffect(() => {
      let active = true
      const revision = beginRenderCycle('loading-fonts')
      setReadyFontSignature('')
      void waitForChartFonts(fontRequest.current.families, fontRequest.current.customFonts).then(() => {
        if (!active) return
        invalidateTextLayoutCache()
        setReadyFontSignature(fontSignature)
      }).catch(() => {
        if (active) setRenderLifecycle((current) => failChartRender(current, revision))
      })
      return () => { active = false }
    }, [fontSignature])

    useEffect(() => {
      if (!container.current || readyKind !== config.kind) return
      // ECharts captures registered layouts when the instance is created.
      // Recreate after loading a new chart kind so its layout is available.
      const instance = echarts.init(container.current, undefined, { renderer: 'svg' })
      chart.current = instance
      const reclipSpline = () => { if (!instance.isDisposed()) clipDateSpline(instance, currentConfig.current) }
      instance.on('rendered', reclipSpline)
      let resizeFrame = 0
      const resize = () => {
        cancelAnimationFrame(resizeFrame)
        resizeFrame = requestAnimationFrame(() => { if (!instance.isDisposed()) { if (chartIsBusy(instance)) resize(); else if (instance.getWidth() !== container.current?.clientWidth || instance.getHeight() !== container.current?.clientHeight) { instance.resize({ animation: { duration: 0 } }); clipDateSpline(instance, currentConfig.current); extendGridLabelBaseline(instance); reapplyDirectLabels(instance) } } })
      }
      const observer = new ResizeObserver(resize)
      observer.observe(container.current)
      window.addEventListener('resize', resize)
      return () => { observer.disconnect(); window.removeEventListener('resize', resize); cancelAnimationFrame(resizeFrame); if (!instance.isDisposed()) { instance.off('rendered', reclipSpline); instance.dispose() }; if (chart.current === instance) chart.current = null }
    }, [readyKind, config.kind, reapplyDirectLabels])

    useEffect(() => {
      const target = viewport.current
      if (!target) return
      let resizeFrame = 0
      const updateScale = () => {
        const width = Math.max(1, config.canvasWidth ?? 1000)
        const height = Math.max(1, config.canvasHeight ?? 563)
        setCanvasScale(config.autoFitCanvas === false ? 1 : Math.min(1, Math.max(1, target.clientWidth - (resizable ? 64 : 0)) / width, Math.max(1, target.clientHeight - (resizable ? 64 : 0)) / height))
        cancelAnimationFrame(resizeFrame)
        resizeFrame = requestAnimationFrame(() => { const instance = chart.current; if (instance && !instance.isDisposed()) { if (chartIsBusy(instance)) updateScale(); else if (instance.getWidth() !== width || instance.getHeight() !== height) { instance.resize({ width, height, animation: { duration: 0 } }); clipDateSpline(instance, currentConfig.current); extendGridLabelBaseline(instance); reapplyDirectLabels(instance) } } })
      }
      const observer = new ResizeObserver(updateScale)
      observer.observe(target)
      updateScale()
      return () => { observer.disconnect(); cancelAnimationFrame(resizeFrame) }
    }, [config.autoFitCanvas, config.canvasHeight, config.canvasWidth, reapplyDirectLabels, resizable])

    useEffect(() => { gestureZoomRef.current = viewZoom; setGestureZoom(viewZoom) }, [viewZoom])

    useEffect(() => {
      const target = viewport.current
      if (!target) return
      if (disableViewGestures) return
      const typing = (value: EventTarget | null) => value instanceof HTMLElement && (value.matches('input, textarea, select') || value.isContentEditable)
      const publishZoom = (zoom: number) => window.dispatchEvent(new CustomEvent('canvas-view-zoom', { detail: zoom }))
      const unbindWheel = bindCanvasWheel(target, () => ({ zoom: gestureZoomRef.current, ...viewPanRef.current }), ({ zoom, x, y }) => {
        gestureZoomRef.current = zoom; setGestureZoom(zoom)
        viewPanRef.current = { x, y }; setViewPan({ x, y })
      })
      const keyDown = (event: KeyboardEvent) => { if (event.code === 'Space' && !typing(event.target) && !(event.target instanceof Element && event.target.closest('button,a,summary,[role=button],[role=tab]'))) { spacePressed.current = true; target.classList.add('space-pan'); event.preventDefault() } }
      const keyUp = (event: KeyboardEvent) => { if (event.code === 'Space') { spacePressed.current = false; target.classList.remove('space-pan') } }
      const pointerDown = (event: PointerEvent) => { suppressPanClick.current = event.button === 1 || event.button === 0 && spacePressed.current; if (!suppressPanClick.current) return; const pan = viewPanRef.current; panDrag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }; target.classList.add('panning'); target.setPointerCapture(event.pointerId); event.preventDefault() }
      const pointerMove = (event: PointerEvent) => { const drag = panDrag.current; if (drag) setViewPan({ x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y }) }
      const pointerUp = (event: PointerEvent) => { if (!panDrag.current) return; panDrag.current = null; target.classList.remove('panning'); if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId) }
      const auxiliary = (event: MouseEvent) => { if (event.button === 1) event.preventDefault() }
      const reset = (event: MouseEvent) => { if (!(event.target as Element).closest('.category-label-editor, .chart-rich-editor')) { gestureZoomRef.current = 1; setGestureZoom(1); setViewPan({ x: 0, y: 0 }); publishZoom(1) } }
      target.addEventListener('pointerdown', pointerDown); target.addEventListener('pointermove', pointerMove); target.addEventListener('pointerup', pointerUp); target.addEventListener('pointercancel', pointerUp); target.addEventListener('auxclick', auxiliary); target.addEventListener('dblclick', reset); window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp)
      return () => { unbindWheel(); target.removeEventListener('pointerdown', pointerDown); target.removeEventListener('pointermove', pointerMove); target.removeEventListener('pointerup', pointerUp); target.removeEventListener('pointercancel', pointerUp); target.removeEventListener('auxclick', auxiliary); target.removeEventListener('dblclick', reset); window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp) }
    }, [disableViewGestures])

    useEffect(() => {
      const instance = chart.current
      if (!instance || instance.isDisposed() || readyKind !== config.kind || readyFontSignature !== fontSignature) return
      if (chartIsBusy(instance)) { const retry = window.setTimeout(() => setRenderRetry((value) => value + 1), 0); return () => window.clearTimeout(retry) }
      const cached = renderCache.current
      try {
        if (cached && cached.instance === instance && cached.table === table && cached.fontSignature === fontSignature && samePlotConfig(cached.config, inputConfig) && cached.category?.axis === activeCategoryLabel?.axis && cached.category?.category === activeCategoryLabel?.category && displayOption.current && exportOption.current) {
          const visualChanged = cached.section !== selectedSettingsSection || cached.series !== selectedSeriesName || cached.element !== selectedElementKey || cached.target !== selectedElementTarget || cached.hover !== hoveredSeriesName || cached.hoverKey !== hoveredElementKey
          const annotationsChanged = cached.config.annotations !== inputConfig.annotations || cached.config.decorations !== inputConfig.decorations
          if (!visualChanged && !annotationsChanged) return
          const option = displayOption.current, clean = exportOption.current
          const scene = exportScene.current
          const redrawDirectLabels = scene?.guides.some((guide) => guide.kind === 'direct-series' && guide.visible)
          const hoverOnly = cached.section === selectedSettingsSection && cached.series === selectedSeriesName && cached.element === selectedElementKey && cached.target === selectedElementTarget && (cached.hover !== hoveredSeriesName || cached.hoverKey !== hoveredElementKey)
          const preserveLabels = hoverOnly && scene && ['line', 'smoothing', 'interval'].includes(scene.plot.kind)
          const pointPositions = preserveLabels ? capturePointLabelPositions(instance) : undefined
          const directPositions = preserveLabels ? new Map(directLabelsRef.current.map((label) => [label.id, { x: label.nameBounds.x + label.nameBounds.width / 2, y: label.nameBounds.y + label.nameBounds.height / 2 }])) : undefined
          let graphics = visualChanged ? interactionGraphics(option.graphic as unknown[], clean.graphic as unknown[], config, selectedSettingsSection) : (option.graphic as CustomElementOption[]).filter((item) => !String(item.id).startsWith('decoration-') && !String(item.id).startsWith('annotation-'))
          if (annotationsChanged) {
            const heights: Record<string, number> = {}
            container.current?.parentElement?.querySelectorAll<HTMLElement>('[data-annotation-id]').forEach((element) => { heights[element.dataset.annotationId!] = element.offsetHeight })
            setTextAnchorHeights((current) => JSON.stringify(current) === JSON.stringify(heights) ? current : heights)
            const decorations = (config.decorations ?? []).map((decoration) => resolveDecoration(decoration, config.annotations, decorationTargetsRef.current, heights))
            if (!visualChanged && JSON.stringify(decorations) === JSON.stringify(resolvedDecorations)) {
              renderCache.current = { ...cached, config: inputConfig }
              return
            }
            setResolvedDecorations(decorations)
            const select = (id: string) => { if (callbackRef.current.onDecorationSelect) onDecorationSelect(id); else { const decoration = config.decorations?.find((item) => item.id === id); if (decoration) onDecorationChange(decoration) } }
            graphics = [...graphics, ...decorationGraphics(decorations, plotBounds ?? undefined, select)] as CustomElementOption[]
            clean.graphic = [...(clean.graphic as CustomElementOption[]).filter((item) => !String(item.id).startsWith('decoration-')), ...decorationGraphics(decorations, plotBounds ?? undefined)]
          } else graphics = [...graphics, ...(option.graphic as CustomElementOption[]).filter((item) => String(item.id).startsWith('decoration-'))]
          const revision = beginRenderCycle('post-processing')
          const patch: Record<string, unknown> = { graphic: graphics }
          if (visualChanged) {
            patch.series = cloneChartOption(cached.baseSeries)
            for (const key of ['xAxis', 'yAxis', 'legend', 'tooltip'] as const) patch[key] = cloneChartOption(clean[key])
            for (const key of ['xAxis', 'yAxis'] as const) {
              const axes = (Array.isArray(patch[key]) ? patch[key] : [patch[key]]) as Array<{ nameTextStyle?: Record<string, unknown> } | undefined>
              for (const axis of axes) if (axis) axis.nameTextStyle = { ...axis.nameTextStyle, backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0 }
            }
            const legends = (Array.isArray(patch.legend) ? patch.legend : [patch.legend]) as Array<{ textStyle?: Record<string, unknown> } | undefined>
            for (const legend of legends) if (legend) legend.textStyle = { backgroundColor: 'transparent', borderWidth: 0, padding: 0, ...legend.textStyle }
            resetCachedVisualStyles(patch)
            applyEditorVisualState(patch, config, selectedSeriesName, selectedElementKey, hoveredSeriesName, selectedSettingsSection, selectedElementTarget, hoveredElementKey)
            const rangedSpline = Boolean((config.xAxisMin || config.xAxisMax) && (patch.series as Array<{ smooth?: unknown }>).some((series) => series.smooth))
            if (redrawDirectLabels || rangedSpline || preserveLabels) disableChartAnimations(patch)
            Object.assign(option, patch)
          }
          option.graphic = graphics
          if (redrawDirectLabels || preserveLabels) restoreDirectLabelPositions(instance)
          instance.setOption(patch, { replaceMerge: visualChanged ? ['series', 'graphic'] : ['graphic'] })
          clipDateSpline(instance, config)
          if (visualChanged) instance.dispatchAction({ type: 'downplay' })
          if (selectedElementKey || !(container.current?.parentElement?.matches(':hover') || container.current?.closest('.multiples-cell')?.matches(':hover'))) {
            instance.dispatchAction({ type: 'hideTip' })
            instance.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' })
          }
          renderCache.current = { ...cached, config: inputConfig, section: selectedSettingsSection, series: selectedSeriesName, element: selectedElementKey, target: selectedElementTarget, hover: hoveredSeriesName, hoverKey: hoveredElementKey }
          // The hover repaint recreates labels. Restore their positions before the SVG can paint.
          flushChart(instance)
          const direct = redrawDirectLabels && scene ? applyDirectLabelPositions(instance, scene, config) : []
          if (directPositions) for (const label of direct) {
            const previous = directPositions.get(label.id)
            if (previous) moveDirectLabel(label, label.bounds.x + label.bounds.width / 2 + previous.x - label.nameBounds.x - label.nameBounds.width / 2, label.bounds.y + label.bounds.height / 2 + previous.y - label.nameBounds.y - label.nameBounds.height / 2)
          }
          if (pointPositions) restorePointLabelPositions(instance, pointPositions)
          if (redrawDirectLabels) setDirectLabels(direct)
          flushChart(instance)
          setRenderLifecycle((current) => settleChartRender(current, revision))
          return
        }
      } catch {
        // Retry through the full render path, which reports validation/render errors.
        renderCache.current = null
      }
      const revision = beginRenderCycle('compiling')
      try {
      const selectDecoration = callbackRef.current.onDecorationSelect ? onDecorationSelect : ((id: string) => { const decoration = config.decorations?.find((item) => item.id === id); if (decoration) onDecorationChange?.(decoration) })
      const visibleTitle = config.showTitle === false ? '' : config.title
      const visibleSubtitle = config.showSubtitle === false ? '' : config.subtitle
      const visibleNote = config.showNote === false ? '' : config.note
      const visibleSource = config.showSource === false ? '' : config.source
      const marginTop = config.canvasMarginTop ?? RHYTHM.edge, marginRight = config.canvasMarginRight ?? RHYTHM.edge, marginBottom = config.canvasMarginBottom ?? RHYTHM.edge, marginLeft = config.canvasMarginLeft ?? 32
      const renderConfig = {
        ...config,
        title: visibleTitle,
        subtitle: visibleSubtitle,
        note: visibleNote,
        source: visibleSource,
      }
      const plugin = getChartPlugin(config.kind)
      const validation = plugin.validate(table, renderConfig)
      if (!validation.ok) throw new Error(validation.errors.map((error) => error.message).join(' '))
      const compiledScene = plugin.compile(table, renderConfig)
      const resolvedScene = resolveNativeScene(compiledScene)
      exportScene.current = resolvedScene
      const plotKind = resolvedScene.plot.kind
      const editable = editableCanvasAxisLabels(resolvedScene)
      editableAxisLabels.current = editable
      type NativeSelectionHit = { points?: Array<[number, number]>; rect: { x: number; y: number; width: number; height: number }; info: { elementKey: string; sourceSeriesName: string; displayCategory: string; displayValue: string; displayLabel?: string; displayColor?: string; selectionTarget?: ChartElementSelection['target']; axis?: 'x' | 'y'; selectionMode?: 'series-first' | 'axis-label' } }
      type NativeCategoryLayout = CategoryLabelLayout
      const option = renderScene(resolvedScene) as Record<string, unknown> & { graphic?: unknown[]; nativeSelectionHits?: NativeSelectionHit[]; nativeCategoryLayouts?: NativeCategoryLayout[]; nativeTreemapHits?: typeof nativeTreemapHits.current; nativePlotBounds?: PlotBounds }
      option.axisPointer = { ...(option.axisPointer as object), lineStyle: { color: canvasUiInk, opacity: .5, width: 1, type: 'dashed' } }
      const tooltip = option.tooltip as { hideDelay?: number; formatter?: (...args: unknown[]) => unknown } | undefined
      if (tooltip && embedded) tooltip.hideDelay = 0
      const tooltipFormatter = tooltip?.formatter
      if (tooltip && tooltipFormatter) tooltip.formatter = (...args) => {
        const content = tooltipFormatter(...args)
        return typeof content === 'string' ? activeTooltipHtml(content, hoveredSeriesRef.current) : content
      }
      const nativeSelectionHits = option.nativeSelectionHits ?? []
      const nativeCategoryLayouts = option.nativeCategoryLayouts ?? []
      nativeTreemapHits.current = option.nativeTreemapHits ?? []
      const nativePlotBounds = option.nativePlotBounds ?? { left: resolvedScene.geometry.plot.x, right: resolvedScene.geometry.plot.x + resolvedScene.geometry.plot.width, top: resolvedScene.geometry.plot.y, bottom: resolvedScene.geometry.plot.y + resolvedScene.geometry.plot.height }
      delete option.nativeSelectionHits
      delete option.nativeCategoryLayouts
      delete option.nativeTreemapHits
      delete option.nativePlotBounds
      // The inset and the main plot must reach the new divider position in the same frame.
      const previousInset = cached?.config.lineInset
      const resizingRightInset = previousInset?.placement === 'right' && config.lineInset?.placement === 'right'
        && previousInset.rightWidthPercent !== config.lineInset.rightWidthPercent
      const reducedMotion = resizingRightInset || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const transitionMode = chartTransitionMode(renderedKind.current, config.kind, reducedMotion)
      const stableDirectLabels = (!renderedKind.current || renderedKind.current === config.kind) && resolvedScene.guides.some((guide) => guide.kind === 'direct-series' && guide.visible)
      setRenderAnimationEnabled(!reducedMotion && !stableDirectLabels)
      option.animation = !reducedMotion
      option.animationDuration = reducedMotion ? 0 : 240
      option.animationDurationUpdate = reducedMotion ? 0 : 240
      option.animationEasing ??= 'quarticOut'
      option.animationEasingUpdate ??= 'quarticOut'
      const availableWidth = Math.max(120, (config.canvasWidth ?? container.current?.clientWidth ?? 1000) - marginLeft - marginRight)
      let headerScale = 1, wrappedTitle = { text: '', lines: 0 }, wrappedSubtitle = { text: '', lines: 0 }, titleHeight = 0, subtitleHeight = 0
      const canvasHeight = config.canvasHeight ?? container.current?.clientHeight ?? 563
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const titleSize = Math.max(12, Math.round(richTextSize(config.titleHtml, config.titleText.size) * headerScale))
        const subtitleSize = Math.max(10, Math.round(richTextSize(config.subtitleHtml, config.subtitleText.size) * headerScale))
        wrappedTitle = (config.titleHtml ? wrapMeasuredText : wrapChartTitle)(visibleTitle, titleSize, availableWidth, config.titleText.fontFamily, config.titleText.weight)
        wrappedSubtitle = wrapMeasuredText(visibleSubtitle, subtitleSize, availableWidth, config.subtitleText.fontFamily, config.subtitleText.weight)
        titleHeight = wrappedTitle.lines * Math.round(titleSize * config.titleText.lineHeight / 100)
        subtitleHeight = wrappedSubtitle.lines * Math.round(subtitleSize * config.subtitleText.lineHeight / 100)
        if (titleHeight + subtitleHeight + (visibleTitle && visibleSubtitle ? config.titleSubtitleGap ?? RHYTHM.titleSubtitle : 0) <= canvasHeight * .38 || headerScale <= .62) break
        headerScale -= .06
      }
      const renderedTitleSize = Math.max(12, Math.round(richTextSize(config.titleHtml, config.titleText.size) * headerScale))
      const renderedSubtitleSize = Math.max(10, Math.round(richTextSize(config.subtitleHtml, config.subtitleText.size) * headerScale))
      const renderedTitleBaseSize = Math.max(12, Math.round(config.titleText.size * headerScale))
      const renderedSubtitleBaseSize = Math.max(10, Math.round(config.subtitleText.size * headerScale))
      const titleOption = option.title as { text?: string; subtext?: string; textStyle?: Record<string, unknown>; subtextStyle?: Record<string, unknown> } | undefined
      if (titleOption) {
        titleOption.text = ''
        titleOption.subtext = ''
      }
      const titleBottom = visibleTitle ? marginTop + titleHeight : marginTop
      const subtitleTop = visibleSubtitle ? titleBottom + (visibleTitle ? config.titleSubtitleGap ?? RHYTHM.titleSubtitle : 0) : titleBottom
      const standardLegend = config.showLegend && !config.showDirectLabels
      const legendPosition = config.legendPosition ?? 'top'
      const legendRail = resolvedScene.geometry.reservations['guide:legend']
      const sideLegendWidth = legendRail?.width ?? 0
      let grid = option.grid as { top?: number; bottom?: number; left?: number; right?: number; containLabel?: boolean } | undefined
      const noteRenderSize = richTextSize(config.noteHtml, renderConfig.noteText.size)
      const sourceRenderSize = richTextSize(config.sourceHtml, renderConfig.sourceText.size)
      const wrappedNote = wrapMeasuredText(visibleNote, noteRenderSize, availableWidth, renderConfig.noteText.fontFamily, renderConfig.noteText.weight)
      const wrappedSource = wrapMeasuredText(visibleSource, sourceRenderSize, availableWidth, renderConfig.sourceText.fontFamily, renderConfig.sourceText.weight)
      const noteHeight = visibleNote ? wrappedNote.lines * Math.round(noteRenderSize * renderConfig.noteText.lineHeight / 100) : 0
      const sourceHeight = visibleSource ? wrappedSource.lines * Math.round(sourceRenderSize * renderConfig.sourceText.lineHeight / 100) : 0
      const nextRichLayouts = {
        title: { left: marginLeft, top: marginTop, width: availableWidth, size: renderedTitleSize, baseSize: renderedTitleBaseSize },
        subtitle: { left: marginLeft, top: subtitleTop, width: availableWidth, size: renderedSubtitleSize, baseSize: renderedSubtitleBaseSize },
        note: { left: marginLeft, top: canvasHeight - marginBottom - sourceHeight - (visibleSource ? config.noteSourceGap ?? RHYTHM.noteSource : 0) - noteHeight, width: availableWidth, size: noteRenderSize, baseSize: renderConfig.noteText.size },
        source: { left: marginLeft, top: canvasHeight - marginBottom - sourceHeight, width: availableWidth, size: sourceRenderSize, baseSize: renderConfig.sourceText.size },
      }
      setRichLayouts((current) => Object.keys(nextRichLayouts).every((key) => { const field = key as keyof typeof nextRichLayouts; return current[field] && Object.entries(nextRichLayouts[field]).every(([name, value]) => current[field]?.[name as keyof RichLayout] === value) }) ? current : nextRichLayouts)
      const xAxisTitleStyle = isHorizontalBar(config) ? config.yAxisTitleText ?? config.axisTitleText : config.xAxisTitleText ?? config.axisTitleText
      const physicalXAxisTitle = resolvedScene.plot.kind === 'xy'
        ? resolvedScene.plot.xAxis.title?.text ?? config.xAxisTitle
        : isHorizontalBar(config) ? resolvedScene.compatibilityConfig.yAxisTitle : resolvedScene.compatibilityConfig.xAxisTitle
      const showPhysicalXAxisTitle = isHorizontalBar(config) ? config.showYAxisTitle : config.showXAxisTitle
      const physicalXAxisTitleGap = isHorizontalBar(config) ? config.yAxisTitleGap : config.xAxisTitleGap
      const physicalXAxisOption = (Array.isArray(option.xAxis) ? option.xAxis[0] : option.xAxis) as { name?: string; nameGap?: number; axisLabel?: { margin?: number } } | undefined
      const physicalXAxisLabelOffset = Math.max(0, Number(physicalXAxisOption?.nameGap ?? physicalXAxisTitleGap) - physicalXAxisTitleGap)
      const physicalXAxisOuterReserve = (Array.isArray(option.grid) ? option.grid[0]?.containLabel : grid?.containLabel) === false ? physicalXAxisLabelOffset : 0
      const xAxisTitleReserve = showPhysicalXAxisTitle && physicalXAxisTitle ? Math.round(xAxisTitleStyle.size * xAxisTitleStyle.lineHeight / 100) * Math.max(1, physicalXAxisTitle.split('\n').length) + physicalXAxisTitleGap : 0
      // With `containLabel`, ECharts reserves the label rail inside the grid.
      // Swapped horizontal axes opt out, so their rail belongs in the outer reserve.
      const cleanOption = cloneChartOption(option)
      disableChartAnimations(cleanOption)
      if (resizingRightInset || stableDirectLabels) disableChartAnimations(option)
      enableCustomSeriesTransitions(option, !reducedMotion && !stableDirectLabels)
      const baseSeries = cloneChartOption(option.series)
      const visualSeries = baseSeries as Array<{ type?: string; name?: string; sourceSeriesName?: string; segmentOf?: string; customBarOf?: string; silent?: boolean; labelLayer?: boolean; interactionLayer?: string; hoverScope?: string }> | undefined
      hoverNeedsElement.current = config.kind === 'sankey' || Boolean(visualSeries?.some((series) => {
        const name = series.sourceSeriesName ?? series.segmentOf ?? series.customBarOf ?? series.name
        return name && !name.startsWith('__') && series.interactionLayer !== 'hit' &&
          (!series.silent || series.segmentOf || series.customBarOf || series.labelLayer) &&
          (series.type === 'scatter' || series.type === 'custom' && series.hoverScope !== 'series')
      }))
      applyEditorVisualState(option, config, selectedSeriesName, selectedElementKey, hoveredSeriesName, selectedSettingsSection, selectedElementTarget, hoveredElementKey)
      const standardXAxisTitle = showPhysicalXAxisTitle && Boolean(physicalXAxisTitle)
      if (standardXAxisTitle) {
        for (const axes of [option.xAxis, cleanOption.xAxis]) {
          for (const axis of (Array.isArray(axes) ? axes : axes ? [axes] : []) as Array<{ name?: string }>) axis.name = ''
        }
      }
      const xAxisTitleHeight = xAxisTitleReserve ? xAxisTitleReserve - physicalXAxisTitleGap : 0
      const canvasWidth = config.canvasWidth ?? container.current?.clientWidth ?? 1000
      const xAxisTitleX = (nativePlotBounds.left + nativePlotBounds.right) / 2
      const xAxisTitleY = config.xAxisPosition === 'top'
        ? nativePlotBounds.top - physicalXAxisOuterReserve - physicalXAxisTitleGap - xAxisTitleHeight / 2
        : nativePlotBounds.bottom + physicalXAxisOuterReserve + physicalXAxisTitleGap + xAxisTitleHeight / 2
      const xAxisTitleSection = isHorizontalBar(config) ? 'y-axis-title' : 'x-axis-title'
      const makeXAxisTitle = (clean = false) => standardXAxisTitle && { id: 'chart-x-axis-title', type: 'text', x: xAxisTitleX, y: xAxisTitleY, z: 20, silent: clean, cursor: clean ? undefined : 'pointer', style: { text: physicalXAxisTitle, fill: xAxisTitleStyle.color, fontFamily: xAxisTitleStyle.fontFamily, fontSize: xAxisTitleStyle.size, fontWeight: xAxisTitleStyle.weight, fontStyle: xAxisTitleStyle.italic ? 'italic' : 'normal', lineHeight: Math.round(xAxisTitleStyle.size * xAxisTitleStyle.lineHeight / 100), align: 'center', textAlign: 'center', verticalAlign: 'middle' }, onclick: clean ? undefined : () => onSettingsFocus?.(xAxisTitleSection) }
      const existing = [...(Array.isArray(option.graphic) ? option.graphic : []), makeXAxisTitle()].filter(Boolean)
      const plotMiddleY = grid ? (Number(grid.top ?? 0) + canvasHeight - Number(grid.bottom ?? 0)) / 2 : canvasHeight / 2
      const yTitlePosition = config.yAxisPosition
      const yTitleSideOffset = standardLegend && legendPosition === yTitlePosition ? sideLegendWidth + (yTitlePosition === 'left' ? marginLeft : marginRight) + 8 : yTitlePosition === 'left' ? marginLeft : marginRight
      const yTitleLabelStyle = isHorizontalBar(config) ? config.xAxisTitleText ?? config.axisTitleText : config.yAxisTitleText ?? config.axisTitleText
      const yTitleEdgeThickness = Math.round(yTitleLabelStyle.size * yTitleLabelStyle.lineHeight / 100)
      const yTitleX = yTitlePosition === 'left' ? yTitleSideOffset + yTitleEdgeThickness / 2 : (config.canvasWidth ?? 1000) - yTitleSideOffset - yTitleEdgeThickness / 2
      const verticalAxisOption = (Array.isArray(option.yAxis) ? option.yAxis[0] : option.yAxis) as { axisLabel?: { margin?: number; align?: string } } | undefined
      const horizontalLabelKey = usesHorizontalAxes(config) ? 'yAxisLabelGap' : 'xAxisLabelGap'
      const verticalLabelKey = horizontalLabelKey === 'xAxisLabelGap' ? 'yAxisLabelGap' : 'xAxisLabelGap'
      const horizontalLabelGap = config[horizontalLabelKey] ?? spacingDefaults[horizontalLabelKey]
      const verticalLabelGap = config[verticalLabelKey] ?? spacingDefaults[verticalLabelKey]
      // With outer alignment the label margin also includes the width of the text.
      const verticalLabelsGrowTowardPlot = verticalAxisOption?.axisLabel?.align === yTitlePosition
      const abovePlot = config.xAxisPosition === 'top'
      spacingGeometry.current = {
        plot: { x: nativePlotBounds.left, y: nativePlotBounds.top, width: nativePlotBounds.right - nativePlotBounds.left, height: nativePlotBounds.bottom - nativePlotBounds.top },
        titleBottom,
        headerBottom: visibleSubtitle ? subtitleTop + subtitleHeight : titleBottom,
        footerTop: visibleNote ? nextRichLayouts.note.top : nextRichLayouts.source.top,
        sourceTop: nextRichLayouts.source.top,
        horizontalTitleInnerEdge: abovePlot ? nativePlotBounds.top - physicalXAxisLabelOffset - physicalXAxisTitleGap : nativePlotBounds.bottom + physicalXAxisLabelOffset + physicalXAxisTitleGap,
        verticalTitleInnerEdge: yTitleX + (yTitlePosition === 'left' ? 1 : -1) * yTitleEdgeThickness / 2,
        horizontalLabelOffset: Math.max(0, Number(physicalXAxisOption?.axisLabel?.margin ?? horizontalLabelGap) - horizontalLabelGap),
        verticalLabelOffset: verticalLabelsGrowTowardPlot ? 0 : Math.max(0, Number(verticalAxisOption?.axisLabel?.margin ?? verticalLabelGap) - verticalLabelGap),
      }
      const titleRich = richBlockStyle(config.titleHtml, visibleTitle, config.titleText, renderedTitleBaseSize)
      const subtitleRich = richBlockStyle(config.subtitleHtml, visibleSubtitle, config.subtitleText, renderedSubtitleBaseSize)
      const noteRich = richBlockStyle(config.noteHtml, visibleNote, config.noteText)
      const sourceRich = richBlockStyle(config.sourceHtml, visibleSource, config.sourceText)
      // Plain text alignment is relative to its anchor, even with a wrapping width.
      const textAnchor = (align: 'left' | 'center' | 'right') => marginLeft + (align === 'center' ? availableWidth / 2 : align === 'right' ? availableWidth : 0)
      const titleHits = [
        visibleTitle && { id: 'chart-title-hit', type: 'text', x: textAnchor(config.titleText.align), top: marginTop, z: 20, cursor: 'pointer', style: { text: titleRich?.text ?? wrappedTitle.text, width: availableWidth, fontFamily: config.titleText.fontFamily, fontSize: renderedTitleSize, fontWeight: config.titleText.weight, fontStyle: config.titleText.italic ? 'italic' : 'normal', lineHeight: Math.round(renderedTitleSize * config.titleText.lineHeight / 100), fill: config.titleText.color, align: config.titleText.align, textAlign: config.titleText.align, rich: titleRich?.rich, opacity: config.titleHtml || selectedSettingsSection === 'title' ? 0 : 1 }, onclick: () => onSettingsFocus?.('title') },
        visibleSubtitle && { id: 'chart-subtitle-hit', type: 'text', x: textAnchor(config.subtitleText.align), top: subtitleTop, z: 20, cursor: 'pointer', style: { text: subtitleRich?.text ?? wrappedSubtitle.text, width: availableWidth, fontFamily: config.subtitleText.fontFamily, fontSize: renderedSubtitleSize, fontWeight: config.subtitleText.weight, fontStyle: config.subtitleText.italic ? 'italic' : 'normal', lineHeight: Math.round(renderedSubtitleSize * config.subtitleText.lineHeight / 100), fill: config.subtitleText.color, align: config.subtitleText.align, textAlign: config.subtitleText.align, rich: subtitleRich?.rich, opacity: config.subtitleHtml || selectedSettingsSection === 'subtitle' ? 0 : 1 }, onclick: () => onSettingsFocus?.('subtitle') },
      ].filter(Boolean)
      const annotations = config.annotations.filter((annotation) => !annotation.hidden).map((annotation) => {
        const runs = annotationRuns(annotation)
        return {
        id: `annotation-${annotation.id}`,
        type: 'text',
        x: annotation.x,
        y: annotation.y,
        z: 100,
        draggable: false,
        cursor: 'pointer',
        style: {
          text: runs.map((fragment, index) => `{fragment${index}|${fragment.text.replaceAll('{', '\\{').replaceAll('}', '\\}')}}`).join(''),
          width: Math.max(1, annotation.width - 6),
          overflow: 'break',
          backgroundColor: annotation.backgroundColor || 'transparent',
          borderWidth: 0,
          padding: [2, 2],
          opacity: 0,
          fontFamily: annotation.fontFamily,
          fontSize: annotation.fontSize,
          lineHeight: Math.round(annotation.fontSize * 1.35),
          align: annotation.textAlign ?? 'left',
          rich: Object.fromEntries(runs.map((fragment, index) => {
            const strokeColor = fragment.textStrokeColor ?? annotation.textStrokeColor
            return [`fragment${index}`, { fontFamily: fragment.fontFamily || annotation.fontFamily, fontSize: fragment.fontSize || annotation.fontSize, fill: fragment.color, fontWeight: fragment.bold ? 700 : 400, fontStyle: fragment.italic ? 'italic' : 'normal', textDecoration: fragment.underline ? 'underline' : 'none', backgroundColor: fragment.backgroundColor, textBorderColor: strokeColor, textBorderWidth: strokeColor ? annotation.textStrokeWidth ?? (Number.parseFloat(fragment.textStrokeWidth ?? '6') || 6) : 0, padding: 0, lineHeight: Math.round((fragment.fontSize || annotation.fontSize) * 1.35) }]
          })),
        },
        silent: annotation.locked, onclick: () => { if (!annotation.locked) onAnnotationSelect?.(annotation.id) },
        }
      })
      const openCategoryLabel = (axis: 'x' | 'y', categoryKey: string, text: string) => {
        const category = editableAxisLabels.current.get(`${axis}:${categoryKey}`)
          ?? [...editableAxisLabels.current.values()].find((item) => item.sourceKey === categoryKey)
        pendingTextTarget.current = { category: { axis, key: category?.sourceKey ?? categoryKey, text, editable: category?.editable ?? false } }
        onSettingsFocus(`${axis}-axis-labels`)
      }
      const chartLabels = existing.map((graphic) => {
        if (!graphic || typeof graphic !== 'object') return graphic
        const item = graphic as { id?: string; type?: string; style?: { text?: string }; info?: NativeSelectionHit['info'] }
        const info = item.info
        if (item.type === 'text' && info?.selectionTarget === 'category-label' && info.axis) {
          return { ...item, silent: false, cursor: 'pointer', onclick: () => {
            if (callbackRef.current.onConfigChange) openCategoryLabel(info.axis!, info.displayCategory, info.displayValue)
          } }
        }
        const calendar = item.id?.match(/^calendar-category:(.+):label$/)
        if (calendar && 'categoryAxis' in resolvedScene.plot) {
          const axis = resolvedScene.plot.categoryAxis.orientation === 'vertical' ? 'y' : 'x'
          return { ...item, silent: false, cursor: 'pointer', onclick: () => {
            const key = calendar[1]
            const text = item.style?.text ?? textClick.current.text
            const category = editableAxisLabels.current.get(`${axis}:${key}`)
            if (category) return openCategoryLabel(axis, key, text)
            pendingTextTarget.current = { tick: { key, text } }
            onSettingsFocus(`${axis}-axis-labels`)
          } }
        }
        if (item.id === 'chart-value-axis-title' || item.id === 'chart-lane-axis-title' || item.id === 'chart-frequency-axis-title') return { ...item, silent: false, cursor: 'pointer', onclick: () => onSettingsFocus?.('y-axis-title') }
        if (item.id === 'guide:size-scale') return { ...item, silent: false, cursor: 'pointer', onclick: () => { pendingTextTarget.current = { guide: 'size-scale' }; onSettingsFocus?.('legend') } }
        if (item.id?.startsWith('heatmap-scale-label-') || item.id === 'heatmap-scale-missing-label') return { ...item, silent: false, cursor: 'pointer', onclick: () => { pendingTextTarget.current = { guide: 'color-scale', graphic: { id: item.id!, text: item.style?.text ?? textClick.current.text } }; onSettingsFocus?.('legend') } }
        if (item.id?.startsWith('slope-scale:')) return { ...item, silent: false, cursor: 'pointer', onclick: () => { pendingTextTarget.current = { graphic: { id: item.id!, text: item.style?.text ?? textClick.current.text } }; onSettingsFocus?.('y-axis-labels') } }
        if (item.id?.startsWith('direct-guide-text:')) return { ...item, cursor: 'pointer', onclick: () => onSettingsFocus?.('legend') }
        if (item.id?.startsWith('dual-axis-legend-heading:')) return { ...item, cursor: 'pointer', onclick: () => onSettingsFocus?.('legend') }
        if (item.id?.startsWith('chart-y-axis-title:')) { const section = item.id.endsWith(':1') ? 'right-y-axis-title' : 'y-axis-title'; return { ...item, silent: false, cursor: 'pointer', style: { ...item.style, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', padding: 0 }, onclick: () => onSettingsFocus?.(section) } }
        if (item.id === 'chart-y-axis-title') { const section = isHorizontalBar(config) ? 'x-axis-title' : 'y-axis-title'; return { ...positionYAxisTitleGraphic(item, yTitleX, plotMiddleY, true), cursor: 'pointer', silent: false, style: { ...(item as { style?: object }).style, borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', padding: 0 }, onclick: () => onSettingsFocus?.(section) } }
        if (item.id === 'chart-note') return { ...item, left: undefined, right: undefined, x: textAnchor(config.noteText.align), bottom: visibleSource ? marginBottom + sourceHeight + (config.noteSourceGap ?? RHYTHM.noteSource) : marginBottom, cursor: 'pointer', style: { ...(item as { style?: object }).style, text: noteRich?.text ?? wrappedNote.text, width: availableWidth, align: config.noteText.align, textAlign: config.noteText.align, overflow: undefined, ...(noteRich ?? {}), opacity: config.noteHtml || selectedSettingsSection === 'note' ? 0 : 1 }, onclick: () => onSettingsFocus?.('note') }
        if (item.id === 'chart-source') return { ...item, left: undefined, right: undefined, x: textAnchor(config.sourceText.align), bottom: marginBottom, cursor: 'pointer', style: { ...(item as { style?: object }).style, text: sourceRich?.text ?? wrappedSource.text, width: availableWidth, align: config.sourceText.align, textAlign: config.sourceText.align, overflow: undefined, ...(sourceRich ?? {}), opacity: config.sourceHtml || selectedSettingsSection === 'source' ? 0 : 1 }, onclick: () => onSettingsFocus?.('source') }
        return graphic
      })
      const annotationHeights: Record<string, number> = {}
      container.current?.parentElement?.querySelectorAll<HTMLElement>('[data-annotation-id]').forEach((element) => { annotationHeights[element.dataset.annotationId!] = element.offsetHeight })
      setTextAnchorHeights((current) => JSON.stringify(current) === JSON.stringify(annotationHeights) ? current : annotationHeights)
      const resolveDecorations = (targets: DecorationTarget[]) => (config.decorations ?? []).map((decoration) => resolveDecoration(decoration, config.annotations, targets, annotationHeights))
      const displayDecorations = decorationGraphics(resolveDecorations(decorationTargetsRef.current), undefined, selectDecoration)
      option.graphic = [...chartLabels, ...displayDecorations, ...titleHits, ...annotations]
      const cleanTitleHits = titleHits.map((graphic) => {
        if (!graphic || typeof graphic !== 'object') return graphic
        const item = graphic as { id?: string; style?: Record<string, unknown> }
        const style: Record<string, unknown> = { ...item.style, opacity: item.id === 'chart-title-hit' && config.titleHtml || item.id === 'chart-subtitle-hit' && config.subtitleHtml ? 0 : 1 }
        return { ...item, style }
      })
      const cleanLabels = [...(Array.isArray(cleanOption.graphic) ? cleanOption.graphic : []), makeXAxisTitle(true)].filter(Boolean).map((graphic) => {
        if (!graphic || typeof graphic !== 'object') return graphic
        const item = graphic as { id?: string; style?: object }
        if (item.id === 'chart-y-axis-title') return positionYAxisTitleGraphic(item, yTitleX, plotMiddleY, true)
        if (item.id === 'chart-note') return { ...item, left: undefined, right: undefined, x: textAnchor(config.noteText.align), bottom: visibleSource ? marginBottom + sourceHeight + (config.noteSourceGap ?? RHYTHM.noteSource) : marginBottom, style: { ...item.style, text: noteRich?.text ?? wrappedNote.text, width: availableWidth, align: config.noteText.align, textAlign: config.noteText.align, overflow: undefined, ...(noteRich ?? {}), opacity: config.noteHtml ? 0 : 1 } }
        if (item.id === 'chart-source') return { ...item, left: undefined, right: undefined, x: textAnchor(config.sourceText.align), bottom: marginBottom, style: { ...item.style, text: sourceRich?.text ?? wrappedSource.text, width: availableWidth, align: config.sourceText.align, textAlign: config.sourceText.align, overflow: undefined, ...(sourceRich ?? {}), opacity: config.sourceHtml ? 0 : 1 } }
        return item
      })
      cleanOption.graphic = [...cleanLabels, ...decorationGraphics(resolveDecorations(decorationTargetsRef.current)), ...cleanTitleHits]
      setRenderLifecycle((current) => advanceChartRender(current, revision, 'rendering'))
      {
        const series = option.series as Array<Record<string, unknown>> | undefined
        series?.forEach((item, index) => {
          const identity = item.id ?? item.name ?? item.type ?? 'series'
          // ECharts keeps the old component index when stable ids are supplied in
          // a different array order. Include the render position so reordering a
          // series also updates grouped-bar placement and stacking order.
          item.id = `${chartTransitionFamily(config.kind)}:${index}:${String(identity)}`
          const base = (baseSeries as Array<Record<string, unknown>> | undefined)?.[index]
          if (base) base.id = item.id
          if (transitionMode === 'morph' && item.silent !== true) item.universalTransition = { enabled: true, divideShape: 'clone' }
        })
      }
      if (transitionMode === 'fade' && plotBounds && container.current) fadePreviousPlot(container.current, plotBounds, 200)
      restoreDirectLabelPositions(instance)
      // The resize observer runs later. Measure anchors against the same grid the new marks use.
      if (instance.getWidth() !== canvasWidth || instance.getHeight() !== canvasHeight) instance.resize({ width: canvasWidth, height: canvasHeight, animation: { duration: 0 } })
      instance.setOption(option, { notMerge: false, replaceMerge: ['series', 'legend', 'xAxis', 'yAxis', 'graphic'] })
      clipDateSpline(instance, config)
      if (selectedElementKey) instance.dispatchAction({ type: 'hideTip' })
      renderedKind.current = config.kind
      setRenderedChartKind(config.kind)
      setRenderedPlotKind(plotKind)
      if (activeCategoryLabel && plotKind !== 'treemap') {
        const nativeCategoryLayout = nativeCategoryLayouts.find((item) => item.axis === activeCategoryLabel.axis && item.category === activeCategoryLabel.category)
        if (nativeCategoryLayout) setCategoryLabelLayout(nativeCategoryLayout)
        else {
        const axisKey = activeCategoryLabel.axis === 'x' ? 'xAxis' : 'yAxis'
        const axisOption = option[axisKey] as { data?: unknown[]; position?: 'top' | 'bottom' | 'left' | 'right'; axisLabel?: { rotate?: number; show?: boolean } } | Array<{ data?: unknown[]; position?: 'top' | 'bottom' | 'left' | 'right'; axisLabel?: { rotate?: number; show?: boolean } }> | undefined
        const axis = Array.isArray(axisOption) ? axisOption[0] : axisOption
        const index = axis?.data?.findIndex((value) => String(value) === activeCategoryLabel.category) ?? -1
        const pixel = Number(instance.convertToPixel(activeCategoryLabel.axis === 'x' ? { xAxisIndex: 0 } : { yAxisIndex: 0 }, index >= 0 ? index : activeCategoryLabel.category))
        const categoryOnYAxis = activeCategoryLabel.axis === 'y' && isHorizontalBar(config)
        const baseStyle = categoryOnYAxis || activeCategoryLabel.axis === 'x' ? config.xAxisLabelText ?? config.axisLabelText : config.yAxisLabelText ?? config.axisLabelText
        const bounds = nativePlotBounds
        const text = (config.categoryLabelOverrides?.[activeCategoryLabel.axis]?.[activeCategoryLabel.category] ?? activeCategoryLabel.category).replace(/^\d+:/, '')
        const rotation = Number(axis?.axisLabel?.rotate ?? 0)
        const neighbourPixels = axis?.data?.flatMap((_value, current) => {
          if (current === index) return []
          const candidate = Number(instance.convertToPixel(activeCategoryLabel.axis === 'x' ? { xAxisIndex: 0 } : { yAxisIndex: 0 }, current))
          return Number.isFinite(candidate) ? [Math.abs(candidate - pixel)] : []
        }) ?? []
        const categoryWidth = Math.max(24, (neighbourPixels.length ? Math.min(...neighbourPixels) : 120) - 6)
        const naturalWidth = Math.max(20, measureTextWidth(text, baseStyle.size, baseStyle.fontFamily, baseStyle.weight))
        const sideWidth = bounds ? axis?.position === 'right' ? Math.max(20, canvasWidth - bounds.right - (config.xAxisLabelGap ?? 8)) : Math.max(20, bounds.left - (config.xAxisLabelGap ?? 8)) : naturalWidth
        const width = config.xAxisLabelOverflow === 'wrap' ? activeCategoryLabel.axis === 'x' ? categoryWidth : sideWidth : naturalWidth
        const textLayout = layoutText({ document: plainTextDocument(text, baseStyle), maxWidth: width, wrap: config.xAxisLabelOverflow === 'wrap', rotation })
        const align = activeCategoryLabel.axis === 'x' ? 'center' : axis?.position === 'right' ? 'left' : 'right'
        if (axis?.axisLabel?.show === false) setCategoryLabelLayout(null)
        else if (Number.isFinite(pixel) && bounds) setCategoryLabelLayout(activeCategoryLabel.axis === 'x'
          ? { axis: 'x', category: activeCategoryLabel.category, style: { ...baseStyle, align }, rotation, size: baseStyle.size, width, left: pixel - width / 2, top: axis?.position === 'top' ? bounds.top - (config.showXTicks ? config.tickLength : 0) - (config.xAxisLabelGap ?? 8) - textLayout.rotatedSize.height : bounds.bottom + (config.showXTicks ? config.tickLength : 0) + (config.xAxisLabelGap ?? 8) }
          : { axis: 'y', category: activeCategoryLabel.category, style: { ...baseStyle, align }, rotation: 0, size: baseStyle.size, width: axis?.position === 'right' ? Math.max(20, canvasWidth - bounds.right - (config.xAxisLabelGap ?? 8)) : Math.max(20, bounds.left - (config.xAxisLabelGap ?? 8)), left: axis?.position === 'right' ? bounds.right + (config.xAxisLabelGap ?? 8) : 0, top: pixel - textLayout.size.height / 2 })
        else setCategoryLabelLayout(null)
        }
      } else setCategoryLabelLayout(null)
      const exactBounds = nativePlotBounds
      if (exactBounds) setPlotBounds((current) => current && Math.abs(current.top - exactBounds.top) < .5 && Math.abs(current.bottom - exactBounds.bottom) < .5 && Math.abs(current.left - exactBounds.left) < .5 && Math.abs(current.right - exactBounds.right) < .5 ? current : exactBounds)
      const withoutGeneratedGraphics = (graphics: unknown[]) => graphics.filter((graphic) => {
        if (!graphic || typeof graphic !== 'object') return true
        const id = String((graphic as { id?: string }).id ?? '')
        return !id.startsWith('decoration-') && !id.startsWith('bar-vertical-grid-') && !id.startsWith('value-label-hit-') && !id.startsWith('waterfall-hit-') && !id.startsWith('selection-')
      })
      const points = new Map<string, DecorationTarget>()
      nativeSelectionHits.filter((hit) => !hit.info.selectionTarget || hit.info.selectionTarget === 'element').forEach(({ rect, info }) => {
        const horizontal = usesHorizontalAxes(config)
        const negative = /^[-−]/.test(info.displayValue)
        points.set(info.elementKey, { key: info.elementKey, label: `${info.sourceSeriesName} · ${info.displayCategory}`, x: horizontal && plotKind !== 'distribution' ? rect.x + (negative ? 0 : rect.width) : rect.x + rect.width / 2, y: horizontal || plotKind === 'distribution' ? rect.y + rect.height / 2 : rect.y + (negative ? rect.height : 0) })
      })
      pointHits.current = []
      const series = (option.series ?? []) as Array<{ id?: string; type?: string; segmentOf?: string; data?: Array<{ elementKey?: string; value?: number | number[] | null; symbolSize?: number | number[]; sourceSeriesName?: string; displayCategory?: string; displayValue?: string; displayLabel?: string; displayColor?: string; selectionTarget?: string }>; interactionLayer?: string }>
      const models = new Map((instance as unknown as { getModel(): { getSeries(): Array<{ id: string; getData(): { getLayout(key: string): ArrayLike<number> | undefined; getItemLayout(index: number): number[] | { x: number; y: number; width: number; height: number } | undefined } }> } }).getModel().getSeries().map((model) => [model.id, model]))
      series.forEach((item) => {
        if (item.type !== 'line' && item.type !== 'scatter' && item.type !== 'bar') return
        const data = item.id ? models.get(item.id)?.getData() : undefined
        if (!data) return
        item.data?.forEach((datum, index) => {
          if (!datum?.elementKey || datum.value == null || item.interactionLayer === 'hit' || item.segmentOf || datum.selectionTarget === 'guide') return
          const value = Array.isArray(datum.value) ? datum.value : [index, datum.value]
          const linePoints = item.type === 'line' ? data.getLayout('points') : undefined
          const layout = linePoints ? [linePoints[index * 2], linePoints[index * 2 + 1]] : data.getItemLayout(index)
          const pixel = item.type === 'scatter' ? instance.convertToPixel({ seriesId: item.id }, value) : Array.isArray(layout) ? layout : layout ? usesHorizontalAxes(config) ? [layout.x + layout.width, layout.y + layout.height / 2] : [layout.x + layout.width / 2, layout.y + layout.height] : instance.convertToPixel({ seriesId: item.id }, value)
          if (Array.isArray(pixel) && pixel.length === 2 && pixel.every(Number.isFinite)) {
            if (item.type === 'scatter' && (pixel[0] < exactBounds.left - .5 || pixel[0] > exactBounds.right + .5 || pixel[1] < exactBounds.top - .5 || pixel[1] > exactBounds.bottom + .5)) return
            if (!points.has(datum.elementKey)) points.set(datum.elementKey, { key: datum.elementKey, x: pixel[0], y: pixel[1], label: `${datum.sourceSeriesName ?? ''} · ${datum.displayCategory ?? index}` })
            if (item.type === 'line' || item.type === 'scatter') pointHits.current.push({ x: pixel[0], y: pixel[1], markerSize: Array.isArray(datum.symbolSize) ? Math.max(...datum.symbolSize) : datum.symbolSize, selection: { key: datum.elementKey, seriesName: datum.sourceSeriesName ?? '', category: datum.displayCategory ?? String(index), value: datum.displayValue ?? '', label: datum.displayLabel, color: datum.displayColor } })
          }
        })
      })
      const targets = [...points.values()]
      decorationTargetsRef.current = targets
      setDecorationTargets((current) => JSON.stringify(current) === JSON.stringify(targets) ? current : targets)
      const decorations = resolveDecorations(targets)
      setResolvedDecorations((current) => JSON.stringify(current) === JSON.stringify(decorations) ? current : decorations)
      const exactDisplayDecorations = decorationGraphics(decorations, exactBounds ?? undefined, selectDecoration)
      const exactCleanDecorations = decorationGraphics(decorations, exactBounds ?? undefined)
      const barGrid: unknown[] = []
      if (exactBounds) {
        const exactMiddleY = (exactBounds.top + exactBounds.bottom) / 2
        const positionPlotGraphics = (graphics: unknown[]) => graphics.map((graphic) => {
          if (!graphic || typeof graphic !== 'object') return graphic
          const item = graphic as { id?: string; style?: Record<string, unknown>; children?: Array<{ type?: string; shape?: { width?: number; height?: number } }> }
          if (item.id === 'chart-x-axis-title') return { ...item, x: (exactBounds.left + exactBounds.right) / 2, y: config.xAxisPosition === 'bottom' ? exactBounds.bottom + physicalXAxisLabelOffset + physicalXAxisTitleGap + xAxisTitleHeight / 2 : exactBounds.top - physicalXAxisLabelOffset - physicalXAxisTitleGap - xAxisTitleHeight / 2 }
          if (item.id === 'chart-y-axis-title') return positionYAxisTitleGraphic(item, yTitleX, exactMiddleY, true)
          if (item.id === 'bubble-size-legend') {
            const mask = item.children?.find((child) => child.type === 'rect')?.shape
            const width = Number(mask?.width ?? 160), height = Number(mask?.height ?? 90), pad = 12
            const position = config.scatterSizeLegendPosition ?? 'top-left'
            const left = position.endsWith('right') ? exactBounds.right - width - pad : exactBounds.left + pad
            const top = position.startsWith('bottom') ? exactBounds.bottom - height - pad : exactBounds.top + pad
            return {
              ...item,
              x: Math.max(exactBounds.left + pad, Math.min(exactBounds.right - width - pad, left)),
              y: Math.max(exactBounds.top + pad, Math.min(exactBounds.bottom - height - pad, top)),
            }
          }
          return graphic
        })
        option.graphic = positionPlotGraphics(Array.isArray(option.graphic) ? option.graphic : [])
        cleanOption.graphic = positionPlotGraphics(Array.isArray(cleanOption.graphic) ? cleanOption.graphic : [])
      }
      option.graphic = [...withoutGeneratedGraphics(Array.isArray(option.graphic) ? option.graphic : []), ...barGrid, ...exactDisplayDecorations]
      cleanOption.graphic = [...withoutGeneratedGraphics(Array.isArray(cleanOption.graphic) ? cleanOption.graphic : []), ...barGrid, ...exactCleanDecorations]

      let refreshGraphics = Boolean(exactBounds || barGrid.length || exactDisplayDecorations.length)
      if (nativeSelectionHits.length) {
        const hitData = new Map<string, { seriesIndex: number; dataIndex: number; seriesName?: string; data: Record<string, unknown> }>()
        const hoverSeries = option.series as Array<{ name?: string; interactionLayer?: string; tooltip?: { show?: boolean }; data?: Array<Record<string, unknown> | null> }> | undefined
        hoverSeries?.forEach((series, seriesIndex) => {
          if (series.interactionLayer === 'hit' || series.tooltip?.show === false) return
          series.data?.forEach((data, dataIndex) => {
            if (typeof data?.elementKey === 'string' && !hitData.has(data.elementKey)) hitData.set(data.elementKey, { seriesIndex, dataIndex, seriesName: series.name, data })
          })
        })
        const itemTooltip = (option.tooltip as { trigger?: string; formatter?: (input: unknown) => unknown } | undefined)?.trigger === 'item' ? tooltipFormatter : undefined
        // Hit targets stay above focused marks so hover cannot change the target mid-click.
        const hits = nativeSelectionHits.map((hit, index) => {
          const datum = hitData.get(hit.info.elementKey)
          const tooltip = itemTooltip && datum && hit.info.selectionTarget !== 'guide' && hit.info.selectionTarget !== 'category-label' ? { formatter: () => {
            const html = itemTooltip({ ...datum, value: datum.data.value })
            return typeof html === 'string' ? activeTooltipHtml(html, hit.info.sourceSeriesName) : html
          } } : undefined
          return { id: `native-selection-hit-${index}`, tooltip, selectionKey: hit.info.elementKey, selectionTarget: hit.info.selectionTarget, type: hit.points ? 'polygon' : 'rect', z: hit.info.selectionTarget === 'value-label' ? 3201 : 3200, cursor: 'pointer', shape: hit.points ? { points: hit.points } : hit.rect, onmouseover: () => {
          if (treemapDrag.current?.moved) return
          if (!hit.info.sourceSeriesName || hit.info.selectionTarget === 'category-label' || hit.info.selectionTarget === 'guide') return
          setMarkHover(hit.info.sourceSeriesName, hit.info.elementKey)
          if (datum && !tooltip) instance.dispatchAction({ type: 'showTip', seriesIndex: datum.seriesIndex, dataIndex: datum.dataIndex })
        }, onmouseout: () => {
          if (treemapDrag.current?.moved) return
          if (hoverNeedsElement.current) setMarkHover(null)
          else clearMarkHoverAfterMove()
        }, style: { fill: 'rgba(0,0,0,0)' }, onmousedown: (event: { offsetX?: number; offsetY?: number }) => {
          const point = hit.info, seriesName = point.sourceSeriesName
          if (plotKind !== 'treemap') return
          const group = { key: `treemap-group:${seriesName}`, seriesName, category: seriesName, value: '', label: seriesName, target: 'value-label' } satisfies ChartElementSelection
          const leaf = { key: point.elementKey, seriesName, category: point.displayCategory, value: point.displayValue, label: point.displayLabel } satisfies ChartElementSelection
          const source = !config.treemapSubcategoryField || selectionRef.current.selectedElementKey === point.elementKey ? leaf : group
          suppressTreemapClick.current = false
          treemapDrag.current = { source, click: !config.treemapSubcategoryField || selectionRef.current.selectedTreemapSeriesName === seriesName ? leaf : group, start: [Number(event.offsetX ?? 0), Number(event.offsetY ?? 0)], moved: false }
        }, onclick: () => {
          const point = hit.info, seriesName = point.sourceSeriesName
          if (plotKind === 'treemap') return
          if (point.selectionTarget === 'category-label') {
            const section = `${point.axis ?? 'y'}-axis-labels` as ChartSettingsSection
            if (callbackRef.current.onConfigChange) { openCategoryLabel(point.axis ?? 'y', point.displayCategory, point.displayValue); return }
            if (point.selectionMode === 'axis-label' && selectionRef.current.selectedSettingsSection !== section) { onSettingsFocus?.(section); return }
            onClearSettingsFocus?.()
            onSelect?.({ key: point.elementKey, seriesName: '', category: point.displayCategory, value: point.displayValue, target: 'category-label', axis: point.axis })
            if (point.selectionMode !== 'axis-label') onSettingsFocus?.(section)
            return
          }
          if (point.selectionTarget === 'guide') { onSettingsFocus?.('legend'); return }
          selectElement({ key: point.elementKey, seriesName, category: point.displayCategory, value: point.displayValue, label: point.displayLabel, color: point.displayColor, target: point.selectionTarget })
        } }
        })
        option.graphic = [...(Array.isArray(option.graphic) ? option.graphic : []), ...hits]
        refreshGraphics = true
      }
      if (refreshGraphics) {
        const refresh = () => {
          if (revision !== renderRevision.current || instance.isDisposed()) return
          if (chartIsBusy(instance)) { window.setTimeout(refresh, 0); return }
          const hasDirectLabels = resolvedScene.guides.some((guide) => guide.kind === 'direct-series' && guide.visible)
          if (hasDirectLabels) restoreDirectLabelPositions(instance)
          instance.setOption({ graphic: option.graphic }, { replaceMerge: ['graphic'] })
          clipDateSpline(instance, config)
          if (hasDirectLabels) setDirectLabels(applyDirectLabelPositions(instance, resolvedScene, config))
          extendGridLabelBaseline(instance)
        }
        refresh()
      }
      displayOption.current = option
      exportOption.current = cleanOption
      renderCache.current = { table, config: inputConfig, instance, fontSignature, category: activeCategoryLabel, baseSeries, section: selectedSettingsSection, series: selectedSeriesName, element: selectedElementKey, target: selectedElementTarget, hover: hoveredSeriesName, hoverKey: hoveredElementKey }
      setRenderLifecycle((current) => advanceChartRender(current, revision, 'post-processing'))
      instance.dispatchAction({ type: 'downplay' })
      flushChart(instance)
      if (stableDirectLabels) { setDirectLabels(applyDirectLabelPositions(instance, resolvedScene, config)); flushChart(instance) }
      setRenderError('')
      const needsFontResize = document.fonts.status !== 'loaded' || cached?.instance !== instance ||
        cached.fontSignature !== fontSignature || cached.config.kind !== config.kind ||
        cached.config.canvasWidth !== inputConfig.canvasWidth || cached.config.canvasHeight !== inputConfig.canvasHeight
      void (async () => {
        await document.fonts.ready
        if (revision !== renderRevision.current || instance.isDisposed() || chart.current !== instance) return
        const resizeAfterFonts = needsFontResize && !chartIsBusy(instance) && (instance.getWidth() !== canvasWidth || instance.getHeight() !== canvasHeight)
        if (resizeAfterFonts) instance.resize({ width: config.canvasWidth ?? 1000, height: config.canvasHeight ?? 563, animation: { duration: 0 } })
        flushChart(instance)
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        if (revision !== renderRevision.current || instance.isDisposed() || chart.current !== instance) return
        if (!instance.getZr().animation.isFinished()) await new Promise<void>((resolve) => {
          const waitForAnimation = () => {
            if (revision !== renderRevision.current || instance.isDisposed() || instance.getZr().animation.isFinished()) resolve()
            else requestAnimationFrame(waitForAnimation)
          }
          requestAnimationFrame(waitForAnimation)
        })
        if (revision !== renderRevision.current || instance.isDisposed()) return
        clipDateSpline(instance, config)
        flushChart(instance)
        if (!stableDirectLabels || resizeAfterFonts) setDirectLabels(applyDirectLabelPositions(instance, resolvedScene, config))
        setRenderLifecycle((current) => settleChartRender(current, revision))
      })()
      } catch (cause) {
        renderCache.current = null
        displayOption.current = null
        exportOption.current = null
        renderedKind.current = null
        setRenderedChartKind(null)
        setRenderedPlotKind('')
        setRenderLifecycle((current) => failChartRender(current, revision))
        setRenderError(cause instanceof Error ? cause.message : 'Не удалось отрисовать график')
      }
    }, [onConfigChange, activeCategoryLabel, table, config, inputConfig, fontSignature, hoveredSeriesName, hoveredElementKey, onAnnotationSelect, onDecorationChange, onDecorationSelect, onSelect, onSeriesSelect, onSettingsFocus, onClearSettingsFocus, plotBounds, readyFontSignature, readyKind, renderRetry, resolvedDecorations, selectedAnnotationId, selectedElementKey, selectedElementTarget, selectedSeriesName, selectedSettingsSection, selectElement, canvasUiInk, setMarkHover, clearMarkHoverAfterMove])

    useEffect(() => {
      const instance = chart.current
      if (!instance || instance.isDisposed() || readyKind !== config.kind) return
      const resetHover = () => { setMarkHover(null); instance.dispatchAction({ type: 'downplay' }) }
      const markOut = () => {
        if (hoverNeedsElement.current) resetHover()
        else clearMarkHoverAfterMove()
      }
      const hideTooltip = () => { instance.dispatchAction({ type: 'hideTip' }); instance.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' }) }
      const leaveChart = () => { resetHover(); hideTooltip() }
      type NativeRendererElement = { type?: string; info?: { elementId?: string; datumId?: string; seriesId?: string; elementKey?: string; sourceSeriesName?: string; displayCategory?: string; displayValue?: string; displayLabel?: string; displayColor?: string; selectionTarget?: ChartElementSelection['target'] }; parent?: NativeRendererElement; __hostTarget?: NativeRendererElement }
      const nativeRendererInfo = (target?: NativeRendererElement) => {
        let element = target
        for (let depth = 0; element && depth < 8; depth += 1, element = element.parent ?? element.__hostTarget) {
          if (element.info?.elementKey) return element.info
        }
        return undefined
      }
      const handler = (params: unknown) => {
        if (suppressTreemapClick.current) { suppressTreemapClick.current = false; return }
        type RendererPoint = { elementId?: string; datumId?: string; seriesId?: string; elementKey?: string; sourceSeriesName?: string; displayValue?: string; displayCategory?: string; displayLabel?: string; displayColor?: string; directLegendLabel?: boolean; selectionTarget?: ChartElementSelection['target']; itemStyle?: { color?: unknown } }
        const event = params as { componentType?: string; targetType?: string; componentIndex?: number; seriesIndex?: number; seriesName?: string; name?: string; value?: unknown; color?: unknown; data?: RendererPoint; info?: RendererPoint; event?: { offsetX?: number; offsetY?: number; target?: NativeRendererElement; topTarget?: NativeRendererElement } }
        if (event.componentType === 'title') { onSettingsFocus?.(event.targetType === 'subtitle' || event.targetType === 'subtext' ? 'subtitle' : 'title'); return }
        if (event.componentType === 'xAxis' || event.componentType === 'yAxis') {
          if (config.kind === 'dual-axis' && event.componentType === 'yAxis' && event.componentIndex === 1) { pendingTextTarget.current = event.targetType === 'axisName' ? {} : { tick: { key: String(event.value ?? event.name ?? ''), text: textClick.current.text } }; onSettingsFocus?.(event.targetType === 'axisName' ? 'right-y-axis-title' : 'right-y-axis-labels'); return }
          const axis = event.componentType === 'xAxis' ? 'x' : 'y'
          const section = `${axis}-axis-labels` as ChartSettingsSection
          if (event.targetType === 'axisName') { onSettingsFocus?.(`${axis}-axis-title`); return }
          const axes = displayOption.current?.[`${axis}Axis`] as { type?: string } | Array<{ type?: string }> | undefined
          const axisOption = Array.isArray(axes) ? axes[event.componentIndex ?? 0] : axes
          const coordinate = canvasAxisCoordinate(String(event.value ?? event.name ?? ''), axisOption?.type === 'time')
          const editable = editableAxisLabels.current.get(`${axis}:${coordinate}`)
          if (onConfigChange) {
            pendingTextTarget.current = editable ? { category: { axis, key: editable.sourceKey, text: editable.displayText, editable: editable.editable } } : { tick: { key: coordinate, text: textClick.current.text || coordinate } }
            onSettingsFocus?.(section)
            return
          }
          if (selectedSettingsSection !== section || !editable) { onSettingsFocus?.(section); return }
          const category = editable.sourceKey
          onClearSettingsFocus?.()
          onSelect?.({ key: `category-label:${axis}:${category}`, seriesName: '', category, value: editable.displayText, target: 'category-label', axis })
          return
        }
        if (event.componentType === 'legend') { onSettingsFocus?.('legend'); return }
        if (event.targetType === 'endLabel') { onSettingsFocus?.('legend'); return }
        if (event.seriesName === '__x-axis-edge-affixes' || event.seriesName === '__y-axis-edge-affixes') {
          const series = (displayOption.current?.series as Array<{ yAxisIndex?: number }> | undefined)?.[event.seriesIndex ?? -1]
          const values = Array.isArray(event.value) ? event.value : []
          pendingTextTarget.current = { tick: { key: String(values[event.seriesName === '__x-axis-edge-affixes' ? 0 : 1] ?? textClick.current.text), text: textClick.current.text } }
          onSettingsFocus?.(event.seriesName === '__x-axis-edge-affixes' ? 'x-axis-labels' : config.kind === 'dual-axis' && series?.yAxisIndex === 1 ? 'right-y-axis-labels' : 'y-axis-labels')
          return
        }
        if (!event.seriesName) return
        const rendererPoint = nativeRendererInfo(event.event?.target) ?? nativeRendererInfo(event.event?.topTarget)
        const pointData = event.info?.elementKey ? event.info : rendererPoint?.elementKey ? rendererPoint : event.data
        const seriesName = sourceSeriesName(event.seriesName, pointData?.sourceSeriesName)
        if (!seriesName) return
        const pointColor = pointData?.displayColor ?? (typeof event.data?.itemStyle?.color === 'string' ? event.data.itemStyle.color : undefined) ?? (!event.seriesName.startsWith('__hit__:') && typeof event.color === 'string' ? event.color : undefined)
        if (config.panelReferenceLines?.some((reference) => `reference:${reference.id}` === seriesName)) {
          onSeriesSelect?.({ name: seriesName, color: pointColor ?? getSeriesColor(config, seriesName, 0) }); onSettingsFocus?.('series'); return
        }
        const renderTarget = event.event?.target ?? event.event?.topTarget
        const clickedValueLabel = event.targetType === 'label' || renderTarget?.type === 'text' || renderTarget?.type === 'tspan' || renderTarget?.parent?.type === 'text'
        if (pointData?.selectionTarget === 'guide' && pointData.elementKey) {
          onSettingsFocus?.('legend')
          return
        }
        const nativeSelection = (target?: 'value-label') => {
          if (!pointData?.elementId) return undefined
          const selection: ChartSelection = { kind: 'element', id: pointData.elementId, role: target ?? 'mark', seriesId: pointData.seriesId, datumId: pointData.datumId, legacyKey: pointData.elementKey, series: seriesName, category: pointData.displayCategory ?? event.name ?? '', value: pointData.displayValue ?? String(event.value ?? ''), label: pointData.displayLabel, color: pointColor }
          return legacySelection(selection) as ChartElementSelection
        }
        if (clickedValueLabel && event.data?.directLegendLabel) { onSettingsFocus?.('legend'); return }
        const nearby = !clickedValueLabel && event.event ? nearestPoint(pointHits.current, Number(event.event.offsetX), Number(event.event.offsetY), event.seriesName.startsWith('__hit__:') ? null : seriesName, pointData?.elementKey ? 18 : Infinity) : undefined
        if (nearby) { selectElement(nearby); return }
        if (clickedValueLabel && pointData?.elementKey) {
          selectElement(nativeSelection('value-label') ?? { key: pointData.elementKey, seriesName, category: pointData.displayCategory ?? event.name ?? '', value: pointData.displayValue ?? String(event.value ?? ''), label: pointData.displayLabel, color: pointColor, target: 'value-label' })
          return
        }
        if (pointData?.elementKey) {
          selectElement(nativeSelection() ?? { key: pointData.elementKey, seriesName, category: pointData.displayCategory ?? event.name ?? '', value: pointData.displayValue ?? String(event.value ?? ''), label: pointData.displayLabel, color: pointColor })
          return
        }
        if (clickedSeries.current !== seriesName) {
          onSeriesSelect?.({ name: seriesName, color: pointColor ?? getSeriesColor(config, seriesName, 0) })
          clickedSeries.current = seriesName
          onSettingsFocus?.('series')
          return
        }
      }
      const hoverHandler = (params: unknown) => {
        if (treemapDrag.current?.moved) return
        const event = params as { componentType?: string; targetType?: string; componentIndex?: number; seriesName?: string; event?: { offsetX?: number; offsetY?: number }; data?: { elementKey?: string; sourceSeriesName?: string; directLegendLabel?: boolean; selectionTarget?: ChartElementSelection['target'] } }
        if (event.componentType === 'legend' || event.targetType === 'endLabel' || event.data?.directLegendLabel || event.data?.selectionTarget === 'guide') { leaveChart(); return }
        const nearby = event.seriesName?.startsWith('__hit__:') && event.event ? nearestPoint(pointHits.current, Number(event.event.offsetX), Number(event.event.offsetY)) : undefined
        const name = nearby?.seriesName ?? sourceSeriesName(event.seriesName, event.data?.sourceSeriesName)
        if (name) setMarkHover(name, nearby?.key ?? event.data?.elementKey)
      }
      const legendHandler = () => onSettingsFocus?.('legend')
      const backgroundHandler = (event: { target?: unknown; offsetX?: number; offsetY?: number }) => {
        if (event.target || suppressPanClick.current) return
        const nearby = nearestPoint(pointHits.current, Number(event.offsetX), Number(event.offsetY))
        if (nearby) { selectElement(nearby); return }
        onClearSettingsFocus?.(); onAnnotationSelect?.('')
      }
      const nativeGuideHandler = (event: { target?: NativeRendererElement }) => {
        const point = nativeRendererInfo(event.target)
        if (point?.selectionTarget === 'guide') onSettingsFocus?.('legend')
      }
      // Keep the renderer that was alive when the handlers were registered.
      // During StrictMode teardown the chart-init effect may dispose ECharts
      // before this effect gets a chance to remove its listeners, at which
      // point instance.getZr() returns null.
      const renderer = instance.getZr()
      const tooltipMove = (event: { offsetX?: number; offsetY?: number; target?: NativeRendererElement }) => {
        const x = Number(event.offsetX), y = Number(event.offsetY)
        const directLabel = directLabelsRef.current.some(({ nameBounds: bounds }) => x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height)
        const guide = nativeRendererInfo(event.target)?.selectionTarget === 'guide'
        const axisTooltip = (displayOption.current?.tooltip as { trigger?: string } | undefined)?.trigger === 'axis'
        if (directLabel || guide || axisTooltip && !instance.containPixel({ gridIndex: 0 }, [x, y])) {
          if (hoveredSeriesRef.current !== null) resetHover()
          hideTooltip()
        }
      }
      const sendTreemapMove = (source: ChartElementSelection, target: ChartElementSelection, placement: 'before' | 'after') => onTreemapMove?.(source, target, placement)
      const dragLayer = () => container.current?.parentElement
      const showTreemapPreview = (x: number, y: number, label: string) => {
        const layer = dragLayer()
        if (!layer) return
        const preview = treemapDragPreview.current ?? Object.assign(document.createElement('div'), { className: 'treemap-drag-preview' })
        if (!preview.parentElement) layer.append(preview)
        if (preview.textContent !== label) preview.textContent = label
        preview.style.transform = `translate(${x + 12}px, ${y + 12}px)`
        treemapDragPreview.current = preview
      }
      const showTreemapIndicator = (rect: { left: number; top: number; width: number; height: number }) => {
        const layer = dragLayer()
        if (!layer) return
        const indicator = treemapDropIndicator.current ?? Object.assign(document.createElement('div'), { className: 'treemap-drop-indicator' })
        if (!indicator.parentElement) layer.append(indicator)
        Object.assign(indicator.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
        treemapDropIndicator.current = indicator
      }
      const clearTreemapDragVisuals = () => {
        treemapDragPreview.current?.remove()
        treemapDropIndicator.current?.remove()
        treemapDragPreview.current = null
        treemapDropIndicator.current = null
      }
      const updateTreemapDropTarget = (x: number, y: number) => {
        const drag = treemapDrag.current
        if (!drag?.moved) return
        const sourceIsGroup = drag.source.key.startsWith('treemap-group:')
        const targetHit = nativeTreemapHits.current.find(({ rect, info }) =>
          info.elementKey.startsWith('treemap-group:') === sourceIsGroup &&
          x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height)
        if (!targetHit || targetHit.info.elementKey === drag.source.key || config.treemapSubcategoryField && !sourceIsGroup && targetHit.info.sourceSeriesName !== drag.source.seriesName) {
          drag.target = undefined; drag.placement = undefined; drag.signature = undefined
          treemapDropIndicator.current?.remove(); treemapDropIndicator.current = null
          return
        }
        const rect = { left: targetHit.rect.x, top: targetHit.rect.y, width: targetHit.rect.width, height: targetHit.rect.height }
        const horizontalSplit = rect.width >= rect.height
        const placement: 'before' | 'after' = horizontalSplit ? x < rect.left + rect.width / 2 ? 'before' : 'after' : y < rect.top + rect.height / 2 ? 'before' : 'after'
        const target: ChartElementSelection = { key: targetHit.info.elementKey, seriesName: targetHit.info.sourceSeriesName, category: targetHit.info.displayCategory, value: targetHit.info.displayValue, label: targetHit.info.displayLabel }
        const signature = `${target.key}:${placement}`
        if (drag.signature === signature) return
        showTreemapIndicator(horizontalSplit ? { left: placement === 'before' ? rect.left : rect.left + rect.width, top: rect.top, width: 3, height: rect.height } : { left: rect.left, top: placement === 'before' ? rect.top : rect.top + rect.height, width: rect.width, height: 3 })
        treemapDropIndicator.current!.dataset.target = target.key
        treemapDropIndicator.current!.dataset.placement = placement
        drag.target = target; drag.placement = placement; drag.signature = signature
      }
      const treemapMove = (x: number, y: number) => {
        const drag = treemapDrag.current
        if (!drag) return
        if (!drag.moved) {
          if (Math.hypot(x - drag.start[0], y - drag.start[1]) <= 6) return
          drag.moved = true
          leaveChart()
          renderer.setCursorStyle('grabbing')
        }
        showTreemapPreview(x, y, drag.source.label ?? drag.source.seriesName)
        updateTreemapDropTarget(x, y)
      }
      let dragFrame: number | undefined
      let pendingPoint: [number, number] | undefined
      const pointerPosition = (event: PointerEvent): [number, number] | undefined => {
        const element = container.current, rect = element?.getBoundingClientRect()
        if (!rect?.width || !rect.height) return undefined
        return [(event.clientX - rect.left) * instance.getWidth() / rect.width, (event.clientY - rect.top) * instance.getHeight() / rect.height]
      }
      const pointerMove = (event: PointerEvent) => {
        if (!treemapDrag.current) return
        pendingPoint = pointerPosition(event)
        if (dragFrame == null) dragFrame = requestAnimationFrame(() => {
          dragFrame = undefined
          if (pendingPoint) treemapMove(...pendingPoint)
          pendingPoint = undefined
        })
      }
      const finishTreemapDrag = (event: PointerEvent) => {
        if (!treemapDrag.current) return
        if (dragFrame != null) cancelAnimationFrame(dragFrame)
        dragFrame = undefined; pendingPoint = undefined
        const position = pointerPosition(event)
        if (position) treemapMove(...position)
        const drag = treemapDrag.current!
        treemapDrag.current = null
        renderer.setCursorStyle('default')
        clearTreemapDragVisuals()
        suppressTreemapClick.current = true
        if (!drag.moved) { onSelect?.(drag.click); onSettingsFocus?.('element'); return }
        // Commit once on release so the indicator's target cannot move underneath it.
        if (drag.target && drag.placement) sendTreemapMove(drag.source, drag.target, drag.placement)
      }
      const cancelTreemapDrag = () => {
        if (!treemapDrag.current) return
        suppressTreemapClick.current = true
        treemapDrag.current = null
        if (dragFrame != null) cancelAnimationFrame(dragFrame)
        dragFrame = undefined; pendingPoint = undefined
        renderer.setCursorStyle('default')
        clearTreemapDragVisuals()
      }
      const cancelOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') cancelTreemapDrag() }
      instance.on('click', handler)
      if (config.kind !== 'calendar-heatmap') {
        instance.on('mouseover', hoverHandler)
        instance.on('mouseout', markOut)
      }
      const hoverSurface = container.current?.parentElement
      hoverSurface?.addEventListener('pointerleave', leaveChart)
      hoverSurface?.addEventListener('pointercancel', leaveChart)
      window.addEventListener('blur', leaveChart)
      instance.on('globalout', leaveChart)
      instance.on('legendselectchanged', legendHandler)
      renderer.on('click', nativeGuideHandler)
      renderer.on('click', backgroundHandler)
      window.addEventListener('pointermove', pointerMove, { passive: true })
      window.addEventListener('pointerup', finishTreemapDrag)
      window.addEventListener('pointercancel', cancelTreemapDrag)
      window.addEventListener('blur', cancelTreemapDrag)
      window.addEventListener('keydown', cancelOnEscape)
      renderer.on('mousemove', tooltipMove)
      if (hoverSurface?.closest('[inert]')) leaveChart()
      return () => {
        if (!instance.isDisposed()) {
          instance.off('click', handler)
          instance.off('mouseover', hoverHandler)
          instance.off('globalout', leaveChart)
          instance.off('mouseout', markOut)
          instance.off('legendselectchanged', legendHandler)
        }
        hoverSurface?.removeEventListener('pointerleave', leaveChart)
        hoverSurface?.removeEventListener('pointercancel', leaveChart)
        window.removeEventListener('blur', leaveChart)
        renderer.off('click', nativeGuideHandler)
        renderer.off('click', backgroundHandler)
        window.removeEventListener('pointermove', pointerMove)
        window.removeEventListener('pointerup', finishTreemapDrag)
        window.removeEventListener('pointercancel', cancelTreemapDrag)
        window.removeEventListener('blur', cancelTreemapDrag)
        window.removeEventListener('keydown', cancelOnEscape)
        if (dragFrame != null) cancelAnimationFrame(dragFrame)
        renderer.off('mousemove', tooltipMove)
        if (!treemapDrag.current) clearTreemapDragVisuals()
      }
    }, [onConfigChange, activeCategoryLabel?.axis, activeCategoryLabel?.category, config, onAnnotationSelect, onClearSettingsFocus, onSelect, onSeriesSelect, onSettingsFocus, onTreemapMove, readyKind, renderedPlotKind, selectedElementKey, selectedSeriesName, selectedSettingsSection, selectedTreemapSeriesName, table, selectElement, setMarkHover, clearMarkHoverAfterMove])

    useEffect(() => {
      const point = selectedElementTarget && selectedElementTarget !== 'element' ? undefined : pointHits.current.find((point) => point.selection.key === selectedElementKey)
      setPointIndicator(point ? { x: point.x, y: point.y, radius: Math.max(10, (point.markerSize ?? 0) / 2 + 5) } : null)
    }, [selectedElementKey, selectedElementTarget, renderLifecycle.settledRevision])

    useEffect(() => {
      if (!onAxisScaleReadout) return
      if (renderLifecycle.status === 'error') { onAxisScaleReadout(); return }
      const scene = exportScene.current, instance = chart.current
      if (renderLifecycle.status === 'settled' && scene && instance && !instance.isDisposed()) {
        onAxisScaleReadout(readAxisScales(instance, scene))
      }
    }, [onAxisScaleReadout, renderLifecycle.status, renderLifecycle.settledRevision])

    const canvasWidth = config.canvasWidth ?? 1000, canvasHeight = config.canvasHeight ?? 563

    const hoverAxis = () => {
      const scene = exportScene.current, instance = chart.current
      if (!scene || !instance || instance.isDisposed()) return
      const cached = hoverAxisCache.current
      if (cached?.scene === scene && cached.instance === instance) return cached.axis
      const axes = displayOption.current?.xAxis as { type?: string } | Array<{ type?: string }> | undefined
      const axis = sharedHoverAxis(scene, instance, (Array.isArray(axes) ? axes[0] : axes)?.type)
      hoverAxisCache.current = { scene, instance, axis }
      return axis
    }
    const localPointer = (clientX: number, clientY: number) => {
      const rect = container.current?.getBoundingClientRect()
      return rect?.width && rect.height ? { x: (clientX - rect.left) * canvasWidth / rect.width, y: (clientY - rect.top) * canvasHeight / rect.height } : undefined
    }
    useImperativeHandle(ref, () => ({
      getSharedXHover(clientX, clientY) {
        const pointer = localPointer(clientX, clientY), plot = exportScene.current?.geometry.plot
        if (pointer && plot && pointer.x >= plot.x && pointer.x <= plot.x + plot.width && pointer.y >= plot.y && pointer.y <= plot.y + plot.height) return hoverAxis()?.at(pointer.x)
      },
      showSharedXHover(hover) {
        const line = sharedHoverLine.current, plot = exportScene.current?.geometry.plot
        if (!line) return
        const x = hover ? hoverAxis()?.pixel(hover) : undefined
        if (x == null || !Number.isFinite(x) || !plot || x < plot.x - 1 || x > plot.x + plot.width + 1) {
          if (!line.hidden) line.hidden = true
          return
        }
        if (line.hidden) line.hidden = false
        const previous = sharedHoverPosition.current
        if (previous?.line === line && previous.x === x && previous.y === plot.y && previous.height === plot.height) return
        sharedHoverPosition.current = { line, x, y: plot.y, height: plot.height }
        Object.assign(line.style, { left: `${x}px`, top: `${plot.y}px`, height: `${plot.height}px` })
      },
      relayPreviewPointer(point) {
        const instance = chart.current
        if (!instance || instance.isDisposed()) return
        const local = point && localPointer(point.clientX, point.clientY)
        const handler = instance.getZr().handler
        handler.dispatch('mousemove', { zrX: local?.x ?? -1, zrY: local?.y ?? -1 })
        if (!local) handler.dispatch('mouseout', { zrX: -1, zrY: -1 })
      },
      getPlotBounds: () => plotBounds,
      getMarkPositions() {
        if (!container.current || renderLifecycle.status !== 'settled') return
        const bounds = container.current.getBoundingClientRect()
        return new Map(decorationTargetsRef.current.map(({ key, x, y }) => [key, {
          x: bounds.left + x * bounds.width / canvasWidth,
          y: bounds.top + y * bounds.height / canvasHeight,
        }]))
      },
      async getSvg() {
        if (!exportOption.current || renderLifecycle.status !== 'settled') throw new Error('График ещё не готов к экспорту. Дождитесь завершения отрисовки.')
        const option = exportOption.current, scene = exportScene.current
        await waitForChartFonts(requestedFontFamilies, config.customFonts)
        let result: SVGSVGElement | undefined
        await withExportSvg(option, canvasWidth, canvasHeight, config, scene, async (svg) => {
          result = svg.cloneNode(true) as SVGSVGElement
          appendAnnotationText(result, config.annotations)
          const { appendStyledText } = await import('../features/chart-export/chartExport')
          appendStyledText(result, (['title', 'subtitle', 'note', 'source'] as const).flatMap((field) => {
            const html = config[`${field}Html`], layout = richLayouts[field], style = config[`${field}Text`]
            const visible = field === 'title' ? config.showTitle !== false : field === 'subtitle' ? config.showSubtitle !== false : field === 'note' ? config.showNote !== false : config.showSource !== false
            return html && layout && visible ? [exportRichBlock(html, config[field], style, layout)] : []
          }))
        })
        return result!
      },
      async exportSvg(options) {
        if (!exportOption.current || renderLifecycle.status !== 'settled') throw new Error('График ещё не готов к экспорту. Дождитесь завершения отрисовки.')
        const option = exportOption.current, scene = exportScene.current
        await waitForChartFonts(requestedFontFamilies, config.customFonts)
        const textBlocks = (['title', 'subtitle', 'note', 'source'] as const).flatMap((field) => {
          const html = config[`${field}Html` as const], layout = richLayouts[field], style = config[`${field}Text` as const]
          const visible = field === 'title' ? config.showTitle !== false : field === 'subtitle' ? config.showSubtitle !== false : field === 'note' ? config.showNote !== false : config.showSource !== false
          return html && layout && visible ? [exportRichBlock(html, config[field], style, layout)] : []
        })
        await withExportSvg(option, canvasWidth, canvasHeight, config, scene, async (svg) => {
          appendAnnotationText(svg, config.annotations)
          const { exportChartAsSvg } = await import('../features/chart-export/chartExport')
          await exportChartAsSvg(svg, { canvasWidth: config.canvasWidth, canvasHeight: config.canvasHeight, customFonts: config.customFonts }, options, textBlocks)
        })
      },
      async exportPng(options) {
        if (!exportOption.current || renderLifecycle.status !== 'settled') throw new Error('График ещё не готов к экспорту. Дождитесь завершения отрисовки.')
        const option = exportOption.current, scene = exportScene.current
        await waitForChartFonts(requestedFontFamilies, config.customFonts)
        const textBlocks = (['title', 'subtitle', 'note', 'source'] as const).flatMap((field) => {
          const html = config[`${field}Html` as const], layout = richLayouts[field], style = config[`${field}Text` as const]
          const visible = field === 'title' ? config.showTitle !== false : field === 'subtitle' ? config.showSubtitle !== false : field === 'note' ? config.showNote !== false : config.showSource !== false
          return html && layout && visible ? [exportRichBlock(html, config[field], style, layout)] : []
        })
        await withExportSvg(option, canvasWidth, canvasHeight, config, scene, async (svg) => {
          appendAnnotationText(svg, config.annotations)
          const { exportChartAsPng } = await import('../features/chart-export/chartExport')
          await exportChartAsPng(svg, { canvasWidth: config.canvasWidth, canvasHeight: config.canvasHeight, customFonts: config.customFonts }, options, textBlocks)
        })
      },
    }), [config, requestedFontFamilies, richLayouts, canvasWidth, canvasHeight, renderLifecycle.status])

    // React commits the text box first. Paint its connectors before the browser displays that frame.
    useLayoutEffect(() => {
      const previous = previewPaint.current
      const instance = chart.current
      if (!instance || instance.isDisposed() || (!annotationPreview && !decorationPreview && !previous)) return
      const annotationId = annotationPreview?.id ?? previous?.annotationId
      const decorationId = decorationPreview?.id ?? previous?.decorationId
      const affected = (config.decorations ?? []).filter((item) => item.id === decorationId || annotationId && (item.startAnchor?.annotationId === annotationId || item.endAnchor?.annotationId === annotationId))
      if (!affected.length) { previewPaint.current = null; return }
      const revision = renderRevision.current
      const paint = previous?.annotationId === annotationId && previous?.decorationId === decorationId && previous?.revision === revision
        ? previous.paint : decorationPreviewPainter(instance, new Set(affected.map((item) => `decoration-${item.id}`)))
      const annotations = annotationPreview ? config.annotations.map((item) => item.id === annotationId ? annotationPreview : item) : config.annotations
      const committed = config.annotations.find((item) => item.id === annotationId)
      // Moving text leaves its height intact; width changes need the current wrapped height.
      const measured = annotationId && (!annotationPreview || annotationPreview.width !== committed?.width || textAnchorHeights[annotationId] == null)
        ? container.current?.parentElement?.querySelector<HTMLElement>(`[data-annotation-id="${CSS.escape(annotationId)}"]`)?.offsetHeight : undefined
      const heights = annotationId && measured != null ? { ...textAnchorHeights, [annotationId]: measured } : textAnchorHeights
      paint(affected.map((item) => resolveDecoration(item.id === decorationPreview?.id ? decorationPreview : item, annotations, decorationTargetsRef.current, heights)), plotBounds ?? undefined)
      previewPaint.current = annotationPreview || decorationPreview ? { annotationId, decorationId, revision, paint } : null
    }, [annotationPreview, decorationPreview, config, plotBounds, textAnchorHeights])

    const selected = config.annotations.find((annotation) => annotation.id === selectedAnnotationId && !annotation.hidden && !annotation.locked)
    useEffect(() => { if (!annotationPreview && !decorationPreview) onDecorationLayout?.(resolvedDecorations) }, [resolvedDecorations, onDecorationLayout, annotationPreview, decorationPreview])
    const decorationToEdit = decorationPreview ?? config.decorations?.find((item) => item.id === selectedDecorationId && !item.hidden && !item.locked)
    const selectedDecoration = decorationToEdit && resolveDecoration(decorationToEdit, config.annotations, decorationTargets, textAnchorHeights)
    const richCandidate = selectedSettingsSection === 'title' || selectedSettingsSection === 'subtitle' || selectedSettingsSection === 'note' || selectedSettingsSection === 'source' ? selectedSettingsSection : null
    const richField = richCandidate && (richCandidate === 'title' ? config.showTitle !== false : richCandidate === 'subtitle' ? config.showSubtitle !== false : richCandidate === 'note' ? config.showNote !== false : config.showSource !== false) ? richCandidate : null
    const richLayout = richField ? richLayouts[richField] : undefined
    const richText = richField ? config[richField] : ''
    const richHtml = richField ? config[`${richField}Html` as const] : undefined
    const richStyle = richField ? config[`${richField}Text` as const] : undefined
    const richDisplays = useMemo(() => (['title', 'subtitle', 'note', 'source'] as const).flatMap((field) => {
      const html = config[`${field}Html` as const], layout = richLayouts[field], style = config[`${field}Text` as const]
      const visible = field === 'title' ? config.showTitle !== false : field === 'subtitle' ? config.showSubtitle !== false : field === 'note' ? config.showNote !== false : config.showSource !== false
      return html && layout && visible && field !== richField ? [{ field, block: exportRichBlock(html, config[field], style, layout) }] : []
    }), [config, richLayouts, richField])
    const selectedAnnotationKey = selected?.id
    const annotationSelectionClick = useRef<(AnnotationSelectionClick & { id: string }) | null>(null)
    const annotationDisplays = useMemo(() => config.annotations.filter((annotation) => !annotation.hidden && annotation.id !== selectedAnnotationKey).map((annotation) => <AnnotationDisplay key={annotation.id} annotation={annotation} customFonts={config.customFonts} canvasBackground={config.canvasBackground} onSelect={(event) => {
      if (annotation.locked) return
      const { timeStamp, clientX, clientY } = event
      annotationSelectionClick.current = { id: annotation.id, timeStamp, clientX, clientY }
      onAnnotationSelect(annotation.id)
    }}/>), [config.annotations, config.customFonts, config.canvasBackground, onAnnotationSelect, selectedAnnotationKey])
    const safeZoom = Math.min(5, Math.max(.1, gestureZoom))
    const previewZoom = config.autoFitCanvas === false ? safeZoom : safeZoom * .9
    const canvasTransform = embedded ? undefined : config.autoFitCanvas === false ? `translate(${viewPan.x}px, ${viewPan.y}px) scale(${previewZoom})` : `translate(calc(-50% + ${viewPan.x}px), calc(-50% + ${viewPan.y}px)) scale(${canvasScale * previewZoom})`
    const alignmentBoxes = useMemo<AlignmentBox[]>(() => [
      { id: 'canvas', x: 0, y: 0, width: canvasWidth, height: canvasHeight, reference: true },
      ...(plotBounds ? [{ id: 'plot', x: plotBounds.left, y: plotBounds.top, width: plotBounds.right - plotBounds.left, height: plotBounds.bottom - plotBounds.top, reference: true }] : []),
      ...resolvedDecorations.filter((item) => !item.hidden && (!selectedAnnotationKey || item.startAnchor?.annotationId !== selectedAnnotationKey && item.endAnchor?.annotationId !== selectedAnnotationKey)).map((item) => {
        const x = item.type === 'area' && item.fitToPlotWidth && plotBounds ? plotBounds.left : item.x
        const y = item.type === 'area' && item.fitToPlot && plotBounds ? plotBounds.top : item.y
        const width = item.type === 'area' && item.fitToPlotWidth && plotBounds ? plotBounds.right - plotBounds.left : item.width
        const height = item.type === 'area' && item.fitToPlot && plotBounds ? plotBounds.bottom - plotBounds.top : item.height
        return { id: `decoration:${item.id}`, x: x + Math.min(0, width), y: y + Math.min(0, height), width: Math.abs(width), height: Math.abs(height) }
      }),
    ], [canvasWidth, canvasHeight, plotBounds, resolvedDecorations, selectedAnnotationKey])
    const insetScene = !renderError && readyKind === config.kind ? exportScene.current : null
    const insetInstance = chart.current
    const insetSource = useMemo(() => normalizedConfig.lineInset ? lineInsetSource(insetScene, insetInstance, normalizedConfig) : undefined, [insetScene, insetInstance, normalizedConfig])
    const insetOption = exportOption.current
    const insetPickerPlot = insetEditor?.picking && renderLifecycle.status === 'settled' && insetPlot(insetScene, config) ? insetScene?.geometry.plot : undefined
    const pointFrame = pointIndicator ? (() => {
      const { x, y, radius: r } = pointIndicator
      const corner = 5
      return `M${x-r} ${y-r+corner}v-${corner}h${corner}M${x+r-corner} ${y-r}h${corner}v${corner}M${x+r} ${y+r-corner}v${corner}h-${corner}M${x-r+corner} ${y+r}h-${corner}v-${corner}`
    })() : null
    return (
      <div className={`chart-canvas-viewport ${embedded ? 'embedded' : config.autoFitCanvas === false ? 'native-size' : ''}`} ref={viewport} onClickCapture={(event) => {
        const zoomRange = insetSource?.rect
        if (zoomRange && insetEditor && !insetEditor.picking && !insetEditor.selected && !suppressPanClick.current
          && event.target instanceof Element && event.target.closest('.chart-canvas')) {
          const pointer = localPointer(event.clientX, event.clientY)
          if (pointer && pointer.x >= zoomRange.x && pointer.x <= zoomRange.x + zoomRange.width && pointer.y >= zoomRange.y && pointer.y <= zoomRange.y + zoomRange.height) {
            event.stopPropagation()
            insetEditor.onSelect()
            return
          }
        }
        const target = event.target instanceof Element ? event.target.closest('text') : null
        const bounds = target?.getBoundingClientRect()
        textClick.current = { x: event.clientX, y: event.clientY, text: target?.textContent ?? '', bounds: bounds ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : undefined }
        if (target && onConfigChange && !suppressPanClick.current) {
          const scene = exportScene.current, rect = container.current?.getBoundingClientRect()
          if (scene && rect) {
            const x = (event.clientX - rect.x) * (config.canvasWidth ?? 1000) / rect.width, y = (event.clientY - rect.y) * (config.canvasHeight ?? 563) / rect.height
            const rail = scene.geometry.reservations['guide:legend']
            const inLegend = rail && x >= rail.x && x <= rail.x + rail.width && y >= rail.y && y <= rail.y + rail.height
            const direct = directLabelsRef.current.some(({ nameBounds: bounds }) => x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height)
            if (inLegend || direct) { event.stopPropagation(); onSettingsFocus('legend') }
          }
        }
      }} onClick={(event) => {
        const target = event.target
        if (suppressPanClick.current || event.defaultPrevented || !(target instanceof Element)) return
        if (target.matches('.chart-canvas-viewport,.chart-canvas-shell,.chart-canvas')) { onClearSettingsFocus?.(); onAnnotationSelect?.('') }
      }}>
        <div
          className={`chart-canvas-shell logical-canvas ${canvasResizePreview ? 'canvas-is-resizing' : ''} ${!chartLayoutReady && !renderError ? 'layout-pending' : ''}`}
          data-layout-ready={chartLayoutReady ? 'true' : 'false'}
          data-render-settled={renderLifecycle.status === 'settled' ? 'true' : 'false'}
          data-render-status={renderLifecycle.status}
          data-render-revision={renderLifecycle.settledRevision}
          data-render-pending-revision={renderLifecycle.revision}
          data-render-signature={`${renderedChartKind ?? 'none'}:${renderedPlotKind || 'none'}:${renderLifecycle.settledRevision}:${canvasWidth}x${canvasHeight}`}
          data-render-animation={renderAnimationEnabled ? 'on' : 'off'}
          data-chart-kind={renderedChartKind ?? ''}
          data-plot-kind={renderedPlotKind}
          aria-busy={renderLifecycle.status !== 'settled'}
          style={{ width: canvasResizePreview?.width ?? canvasWidth, height: canvasResizePreview?.height ?? canvasHeight, transform: canvasResizePreview ? `scale(${canvasResizePreview.scale})` : canvasTransform, ...(canvasResizePreview ? { position: 'fixed', left: canvasResizePreview.left, top: canvasResizePreview.top, transformOrigin: 'top left' } : {}), '--canvas-ui-ink': canvasUiInk, '--canvas-ui-paper': config.canvasBackground ?? '#ffffff' } as React.CSSProperties}
        >
          <div className="chart-canvas" data-editable-labels={onConfigChange ? 'true' : undefined} ref={container} style={{ width: canvasWidth, height: canvasHeight }}/>
          {insetSource && insetScene && insetInstance && insetOption && <LineInsetOverlay width={canvasWidth} height={canvasHeight} scene={insetScene} instance={insetInstance}
            option={insetOption} config={normalizedConfig} source={insetSource} ink={canvasUiInk} selected={insetEditor?.selected && !insetEditor.picking}
            onSelect={insetEditor && !insetEditor.picking ? insetEditor.onSelect : undefined}
            onRangeChange={insetEditor && onConfigChange ? (lineInset) => onConfigChange({ ...committedConfig, lineInset }) : undefined}
            onRightWidthChange={insetEditor && !insetEditor.picking && onConfigChange ? (rightWidthPercent) => onConfigChange({ ...committedConfig, lineInset: { ...committedConfig.lineInset!, rightWidthPercent } }) : undefined}
            onChange={insetEditor && onConfigChange ? (frame) => onConfigChange({ ...committedConfig, lineInset: { ...config.lineInset!, frame: relativeInsetFrame(frame, canvasWidth, canvasHeight) } }) : undefined}/>}
          {insetPickerPlot && insetScene && insetInstance && insetEditor && onConfigChange && <LineInsetRangePicker plot={insetPickerPlot} onCancel={insetEditor.onCancel}
            onCommit={(start, end) => {
              const lineInset = createLineInset(insetScene, insetInstance, config, start, end)
              if (!lineInset) return false
              onConfigChange({ ...committedConfig, lineInset })
              insetEditor.onSelect()
              return true
            }}/>}
          {spacingFocus && !renderError && exportScene.current && spacingGeometry.current && <CanvasSpacingOverlay field={spacingFocus} config={config} geometry={exportScene.current.geometry} frame={spacingGeometry.current} resolvedReservations={exportScene.current.resolvedReservations}/>}
          {resizable && !embedded && onConfigChange && plotBounds && <CanvasResizeHandles size={{ width: canvasWidth, height: canvasHeight }} plot={{ width: plotBounds.right - plotBounds.left, height: plotBounds.bottom - plotBounds.top }} scale={canvasResizePreview?.scale ?? (config.autoFitCanvas === false ? previewZoom : canvasScale * previewZoom)} onPreview={setCanvasResizePreview} measurePlot={({ width, height }) => canvasObjectFrame(table, { ...committedConfig, canvasWidth: width, canvasHeight: height }).plot} onChange={({ width, height }) => onConfigChange({ ...committedConfig, canvasPreset: 'custom', canvasWidth: width, canvasHeight: height })}/>}
          {canvasResizePreview && <CanvasResizePlaceholder size={canvasResizePreview} scale={canvasResizePreview.scale}/>}
          {embedded && <div className="chart-shared-hover" ref={sharedHoverLine} hidden aria-hidden="true"/>}
          {canvasTextTarget && onConfigChange && <CanvasTextInspector scope={textScope} onScopeChange={setTextScope} target={canvasTextTarget} canvas={container.current?.parentElement} ink={canvasUiInk} groupRegions={textGroupRegions} config={inputConfig} onChange={onConfigChange} onClose={closeCanvasText}/>}
          {pointFrame && <svg className="chart-point-selection" viewBox={`0 0 ${canvasWidth} ${canvasHeight}`} aria-hidden="true">
            <path d={pointFrame} fill="none" stroke={config.canvasBackground ?? '#ffffff'} strokeWidth="4" />
            <path d={pointFrame} fill="none" stroke={canvasUiInk} strokeWidth="1.5" />
          </svg>}
          {onDirectLabelPositionsChange && <DirectLabelOverlay labels={directLabels} config={config} width={canvasWidth} height={canvasHeight} onChange={onDirectLabelPositionsChange} toolbarHost={directLabelControlsHost} onRefresh={() => { chart.current?.getZr().flush(); setDirectLabels((labels) => [...labels]) }}/>}
          <AnnotationGuides guides={alignmentGuides} width={canvasWidth} height={canvasHeight} scale={embedded ? 1 : config.autoFitCanvas === false ? previewZoom : canvasScale * previewZoom}/>
          {annotationTool && onAnnotationPlace && <AnnotationPlacementOverlay key={annotationTool} tool={annotationTool} width={canvasWidth} height={canvasHeight} onPlace={onAnnotationPlace} onCancel={() => onAnnotationCancel?.()}/>}
          {pickingDecorationText && onDecorationTextPick && <DecorationTextAnchorPicker annotations={config.annotations} heights={textAnchorHeights} width={canvasWidth} height={canvasHeight} onSelect={onDecorationTextPick} onCancel={() => onDecorationPointCancel?.()}/>}
          {pickingDecorationPoint && onDecorationPointPick && <DecorationAnchorPicker points={decorationTargets} width={canvasWidth} height={canvasHeight} onSelect={onDecorationPointPick} onCancel={() => onDecorationPointCancel?.()}/>}
          {renderError && <div className="chart-render-error" role="alert"><strong>Не удалось отрисовать график</strong><span>{renderError}</span></div>}
          {richDisplays.map(({ field, block }) => <CanvasTextDisplay key={field} block={block} onSelect={() => { onAnnotationSelect?.(''); onSettingsFocus?.(field) }}/>)}
          {selectedDecoration && onDecorationChangeProp && <DecorationOverlay onPreview={setDecorationPreview} alignmentBoxes={alignmentBoxes} onGuidesChange={setAlignmentGuides} annotations={config.annotations} targets={decorationTargets} annotationHeights={textAnchorHeights} onPickAnchor={onDecorationAnchorRequest} decoration={selectedDecoration} canvasWidth={canvasWidth} canvasHeight={canvasHeight} plotTop={plotBounds?.top} plotBottom={plotBounds?.bottom} plotLeft={plotBounds?.left} plotRight={plotBounds?.right} onChange={onDecorationChange}/>}
          {annotationDisplays}
          {categoryLabelLayout && selectedCategoryLabel && <CanvasTextOverlay id={`category-${categoryLabelLayout.axis}-${categoryLabelLayout.category}`} text={config.categoryLabelOverrides?.[categoryLabelLayout.axis]?.[categoryLabelLayout.category] ?? categoryLabelLayout.category} style={categoryLabelLayout.style} left={categoryLabelLayout.left} top={categoryLabelLayout.top} width={categoryLabelLayout.width} rotation={categoryLabelLayout.rotation} policy={{ richText: false, multiline: true, explicitNewlines: true, styleToolbar: false }} customFonts={config.customFonts} canvasBackground={config.canvasBackground} onChange={(_html, text) => onCategoryLabelChange?.(categoryLabelLayout.axis, categoryLabelLayout.category, text)}/>}
          {richField && richLayout && richStyle && <CanvasTextOverlay key={richField} id={richField} text={richText} starterText={chartTextPlaceholders[richField]} html={richHtml} style={{ ...richStyle, size: richLayout.baseSize }} left={richLayout.left} top={richLayout.top} width={richLayout.width} customFonts={config.customFonts} canvasBackground={config.canvasBackground} onChange={(html, text) => onRichTextChange?.(richField, html, text)} onStyleChange={(style) => onTextStyleChange?.(richField, style)}/>}
          {selected && <AnnotationOverlay key={selected.id} selectionClick={annotationSelectionClick.current?.id === selected.id ? annotationSelectionClick.current : undefined} preview={annotationPreview} onPreview={setAnnotationPreview} alignmentBoxes={alignmentBoxes} onGuidesChange={setAlignmentGuides} annotation={selected} customFonts={config.customFonts} canvasBackground={config.canvasBackground} onChange={(annotation) => onAnnotationChange?.(annotation)} onDuplicate={() => onAnnotationDuplicate?.(selected)} onDelete={() => onAnnotationDelete?.(selected.id)} onClose={() => onAnnotationSelect?.('')}/>}
        </div>
      </div>
    )
  },
)
