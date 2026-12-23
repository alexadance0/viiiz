import { wrapChartTitle } from '../../../core/textMetrics'
import { chartTextPlaceholders } from '../../../core/textPlaceholders'
import { CanvasResizeHandles, CanvasResizePlaceholder, type CanvasResizePreview } from '../../../components/CanvasResizeHandles'
import { CanvasSpacingOverlay } from '../../../components/CanvasSpacingOverlay'
import type { SpacingKey } from '../model/canvasSpacing'
import { canvasObjectFrame, type ObjectLayoutFrame } from '../model/canvasObjectLayout'
import { updateChartTextStyle, updateChartTextContent } from '../../../core/chartTextStyle'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefCallback } from 'react'
import { CanvasTextOverlay, CanvasTextDisplay } from '../../../components/CanvasTextOverlay'
import { CanvasTextInspector } from '../../../components/CanvasTextInspector'
import { canvasTextStyle, type CanvasTextTarget } from '../model/canvasTextEditing'
import { annotationTextHtml, sanitizeAnnotationHtml } from '../../../core/annotationHtml'
import { appendAnnotationText } from '../../chart-export/annotationSvg'
import { Plus } from 'lucide-react'
import type { ChartConfig, DataTable } from '../../../core/types'
import { usesHorizontalAxes } from '../../../core/chartKinds'
import { contrastText } from '../../../core/color'
import type { ChartCanvasHandle } from '../../../components/ChartCanvas'
import { invalidateTextLayoutCache, layoutText, measureFontHeight, plainTextDocument } from '../../chart-layout/textLayout'
import { collectFontFamilies, waitForChartFonts } from '../../../core/textFonts'
import { exportChartAsPng, exportChartAsSvg } from '../../chart-export/chartExport'
import { compatibleTrackHeadings, createMultiplesPlotMeasurer, resolveMultiplesColumnWidths, resizeMultiplesTracks, resolveMultiplesPanels, resolveMultiplesRowHeights, sharedCategoryRows, sharedHeatmapScale, sharedLegendItems, type Multiples } from '../model/multiples'
import { getChartPlugin } from '../../../core/chartRegistry'
import { resolveNativeScene } from '../../chart-renderer/echarts/renderScene'
import { colorScaleReservation, layoutColorScale } from '../../chart-layout/guides/colorScale'
import { measureTextWidth } from '../../../core/textMetrics'
import { frameTask } from '../../../components/frameTask'
import { bindCanvasWheel, type CanvasView } from '../../../components/canvasWheel'
import './Multiples.css'

// Match the standard chart legend's icon-to-text and item spacing.
const legendMarkerGap = 5
const legendItemGap = 18
const legendLineThickness = 2

interface Props {
  table: DataTable
  config: ChartConfig
  selected: number | null
  spacingFocus?: SpacingKey | null
  selectedText?: 'title' | 'subtitle' | 'note' | 'source' | null
  onTextSelect?(field: 'title' | 'subtitle' | 'note' | 'source'): void
  onTextChange?(config: Partial<ChartConfig>): void
  sharedLegendSelected?: boolean
  onSharedLegendSelect?(selected: boolean): void
  zoom: number
  disableViewGestures?: boolean
  onSelect(index: number | null): void
  onAdd(index: number): void
  onCanvasResize?(size: { width: number; height: number }): void
  onResize?(values: Partial<Multiples>): void
  onObjectLayoutsReady?(frames: Record<string, ObjectLayoutFrame>): void
  onPanelSizeChange?(width: number, height: number, frame?: ObjectLayoutFrame): void
  renderPanel(config: ChartConfig, ref: RefCallback<ChartCanvasHandle>, active: boolean): ReactNode
}

function headingLines(label: string, width: number, style: ChartConfig['titleText']) {
  if (!label.trim() || width < style.size * 2) return []
  const lines = layoutText({ document: plainTextDocument(label.trim(), style), maxWidth: width }).lines
  if (lines.length <= 2) return lines
  let last = lines[1].trimEnd()
  while (last && measureTextWidth(`${last}…`, style.size, style.fontFamily, style.weight) > width) last = last.slice(0, -1)
  return [lines[0], `${last.trimEnd()}…`]
}

export const MultiplesCanvas = forwardRef<ChartCanvasHandle, Props>(function MultiplesCanvas({ table, config: committedConfig, onCanvasResize, selected, spacingFocus, selectedText, onTextSelect, onTextChange, sharedLegendSelected, onSharedLegendSelect, zoom, disableViewGestures = false, onSelect, onAdd, onPanelSizeChange, onObjectLayoutsReady, onResize, renderPanel }, ref) {
  const [canvasResizePreview, setCanvasResizePreview] = useState<CanvasResizePreview | null>(null)
  const [legendTarget, setLegendTarget] = useState<CanvasTextTarget | null>(null)
  const [legendScope, setLegendScope] = useState<'item' | 'group'>('group')
  const selectedLegendId = legendTarget?.legend?.itemId
  const config = committedConfig
  const viewport = useRef<HTMLDivElement>(null)
  const textSvg = useRef<SVGSVGElement>(null)
  const handles = useRef(new Map<string, ChartCanvasHandle>())
  const hoverPanel = useRef<string | null>(null)
  const hoverFrame = useRef<number | null>(null)
  const pendingHover = useRef<{ clientX: number; clientY: number; relay: boolean; shared: boolean } | null>(null)
  const clearPanelHover = useCallback(() => {
    if (hoverFrame.current != null) cancelAnimationFrame(hoverFrame.current)
    hoverFrame.current = null
    pendingHover.current = null
    if (!hoverPanel.current) return
    handles.current.get(hoverPanel.current)?.relayPreviewPointer?.()
    hoverPanel.current = null
    handles.current.forEach((handle) => handle.showSharedXHover?.())
  }, [])
  useEffect(() => {
    window.addEventListener('blur', clearPanelHover)
    return () => {
      window.removeEventListener('blur', clearPanelHover)
      clearPanelHover()
    }
  }, [clearPanelHover])
  const [scale, setScale] = useState(1)
  const [view, setView] = useState<CanvasView>({ zoom, x: 0, y: 0 })
  const viewRef = useRef(view)
  viewRef.current = view
  useEffect(() => { setView((current) => ({ ...current, zoom })) }, [zoom])
  useEffect(() => {
    const target = viewport.current
    if (!target || disableViewGestures) return
    const unbindWheel = bindCanvasWheel(target, () => viewRef.current, (next) => { viewRef.current = next; setView(next) })
    const reset = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('button,input,textarea,select,[contenteditable=true],[data-shared-legend-label],.chart-rich-editor,.category-label-editor,.canvas-annotation,.decoration-overlay,.multiples-divider')) return
      const next = { zoom: 1, x: 0, y: 0 }
      viewRef.current = next; setView(next)
      window.dispatchEvent(new CustomEvent('canvas-view-zoom', { detail: 1 }))
    }
    target.addEventListener('dblclick', reset)
    return () => { unbindWheel(); target.removeEventListener('dblclick', reset) }
  }, [disableViewGestures])
  const [fontRevision, setFontsReady] = useState(0)
  const [resizePreview, setResizePreview] = useState<Partial<Multiples> | null>(null)
  const drag = useRef<{ pointerId: number; axis: 'columns' | 'rows'; index: number; start: number; scale: number; sizes: number[]; next: number[]; rowHeights: number[]; panelConfigs: Array<ChartConfig | null> } | null>(null)
  const grid = useMemo(() => resizePreview ? { ...config.multiples!, ...resizePreview } : config.multiples!, [config.multiples, resizePreview])
  const width = config.canvasWidth ?? 1000, height = config.canvasHeight ?? 750
  const left = config.canvasMarginLeft ?? 40, right = config.canvasMarginRight ?? 40
  const top = config.canvasMarginTop ?? 40, bottom = config.canvasMarginBottom ?? 40
  const contentWidth = Math.max(1, width - left - right)
  const legendItems = useMemo(() => sharedLegendItems(table, config.multiples!), [table, config.multiples])
  const heatmapScale = useMemo(() => sharedHeatmapScale(table, grid), [table, grid])
  const gradientId = useId()
  const legendStyle = config.legendText
  const legendEditable = Boolean(onSharedLegendSelect && onTextChange)
  const legendPosition = grid.sharedLegendPosition ?? 'top'
  const sideLegend = legendPosition === 'left' || legendPosition === 'right'
  const legend = useMemo(() => {
    const markerSize = Math.min(12, legendStyle.size)
    const items = legendItems.flatMap((item) => {
      const override = grid.sharedLegendItemOverrides?.[item.id]
      if (override?.visible === false) return []
      const target: CanvasTextTarget = { section: 'legend', x: 0, y: 0, legend: { shared: true, name: item.label, itemId: item.id, text: item.label, color: item.color } }
      const marker = !grid.sharedLegendMarker || grid.sharedLegendMarker === 'auto' ? item.marker : grid.sharedLegendMarker
      const markerWidth = marker === 'line' ? markerSize * 1.6 : markerSize
      return [{ ...item, target, label: override?.label?.trim() || item.label, style: canvasTextStyle(config, target).style,
        marker, markerWidth, textOffset: markerWidth + legendMarkerGap }]
    })
    const categoricalWidth = sideLegend ? Math.ceil(Math.max(0, ...items.map(({ label, style, textOffset }) =>
      layoutText({ document: plainTextDocument(label, style), maxWidth: contentWidth, wrap: false }).size.width + textOffset))) : 0
    const guide = heatmapScale && { ...heatmapScale.guide, style: legendStyle }
    const reservation = guide && colorScaleReservation(guide, { ...config, ...heatmapScale?.appearance }, contentWidth)
    const railWidth = sideLegend ? Math.min(contentWidth, Math.max(Math.min(contentWidth * .35, categoricalWidth), reservation?.size ?? 0)) : contentWidth
    let x = 0, y = 0, rowHeight = 0
    const rowCenters = new Map<number, number>()
    const entries = items.map((item) => {
      const layout = layoutText({ document: plainTextDocument(item.label, item.style), maxWidth: Math.max(1, railWidth - item.textOffset) })
      const width = item.textOffset + layout.size.width
      if (x && (sideLegend || x + width > railWidth)) { x = 0; y += rowHeight + legendItemGap; rowHeight = 0 }
      const entry = { ...item, x, y, layout }
      x += width + legendItemGap
      const textHeight = measureFontHeight(item.label, item.style) + (layout.lines.length - 1) * layout.lineHeight
      rowHeight = Math.max(rowHeight, textHeight, item.marker === 'line' ? legendLineThickness : markerSize)
      rowCenters.set(y, rowHeight / 2)
      return entry
    })
    const entriesHeight = y + rowHeight
    // A side scale gets its drawing height from the grid. Reserve room for its labels when fitting the legend.
    const scaleHeight = guide ? sideLegend ? legendStyle.size * 4 : reservation?.size ?? 0 : 0
    const scaleY = entriesHeight && scaleHeight ? entriesHeight + 12 : entriesHeight
    return { entries: entries.map((entry) => ({ ...entry, centerY: rowCenters.get(entry.y)! })), markerSize, width: railWidth, height: scaleY + scaleHeight, guide, scaleY, scaleHeight }
  }, [legendItems, legendStyle, contentWidth, sideLegend, grid.sharedLegendMarker, grid.sharedLegendItemOverrides, fontRevision, heatmapScale, config])
  const selectLegendLabel = (target: CanvasTextTarget, element: SVGTextElement) => {
    if (!legendEditable) return
    const { x, y, width, height } = element.getBoundingClientRect()
    clearPanelHover()
    setLegendTarget({ ...target, x, y, bounds: { x, y, width, height } })
    setLegendScope('group')
    onSharedLegendSelect?.(true)
  }
  const textLayouts = useMemo(() => Object.fromEntries((['title', 'subtitle', 'note', 'source'] as const).map((field) => {
    const style = config[`${field}Text`]
    const text = field === 'title' && !config.titleHtml
      ? wrapChartTitle(config.title, style.size, contentWidth, style.fontFamily, style.weight).text : config[field]
    const layout = layoutText({ document: plainTextDocument(text, style), maxWidth: contentWidth })
    // Measure rich HTML with the same browser layout used by the existing canvas
    // editor, including larger fragments and changes within a word.
    if (config[`${field}Html`] && config[field]) {
      const element = document.createElement('div')
      Object.assign(element.style, { position: 'fixed', left: '-20000px', visibility: 'hidden', width: `${contentWidth}px`, fontFamily: style.fontFamily, fontSize: `${style.size}px`, fontWeight: String(style.weight), fontStyle: style.italic ? 'italic' : 'normal', lineHeight: `${Math.round(style.size * style.lineHeight / 100)}px`, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' })
      element.innerHTML = sanitizeAnnotationHtml(config[`${field}Html`]!)
      document.body.append(element)
      const height = element.getBoundingClientRect().height
      element.remove()
      return [field, { ...layout, size: { ...layout.size, height } }]
    }
    return [field, layout]
  })) as Record<'title' | 'subtitle' | 'note' | 'source', ReturnType<typeof layoutText>>, [config, contentWidth, fontRevision])
  const textBlocks: Array<{ field: 'title' | 'subtitle' | 'note' | 'source'; y: number; layout: ReturnType<typeof layoutText> }> = []
  let headerEnd = top
  for (const field of ['title', 'subtitle'] as const) {
    if (!config[field] || (field === 'title' ? config.showTitle : config.showSubtitle) === false) continue
    const layout = textLayouts[field]
    if (textBlocks.length) headerEnd += config.titleSubtitleGap ?? 8
    textBlocks.push({ field, y: headerEnd, layout }); headerEnd += layout.size.height
  }
  const hasHeader = textBlocks.length > 0
  let footerHeight = 0
  const footerBlocks = (['note', 'source'] as const).flatMap((field) => {
    if (!config[field] || (field === 'note' ? config.showNote : config.showSource) === false) return []
    const layout = textLayouts[field]
    const y = footerHeight
    footerHeight += layout.size.height + (config.noteSourceGap ?? 8)
    return [{ field, y, layout }]
  })
  if (footerBlocks.length) footerHeight -= config.noteSourceGap ?? 8
  textBlocks.push(...footerBlocks.map((block) => ({ ...block, y: height - bottom - footerHeight + block.y })))
  const footerTop = height - bottom - footerHeight
  const footerGap = footerHeight ? config.plotFooterGap ?? 24 : 0
  const legendGap = config.legendPlotGap ?? 24
  const normalPlotTop = headerEnd + (hasHeader ? config.headerPlotGap ?? 24 : 0)
  const topLegendY = headerEnd + (hasHeader ? config.headerLegendGap ?? 20 : 0)
  const bottomLegendEnd = footerTop - (footerHeight ? config.headerLegendGap ?? 20 : 0)
  const availableLegendHeight = legendPosition === 'top' ? footerTop - footerGap - topLegendY - legendGap
    : legendPosition === 'bottom' ? bottomLegendEnd - normalPlotTop - legendGap
    : footerTop - footerGap - normalPlotTop
  const legendScale = legend.height ? Math.max(0, Math.min(1, availableLegendHeight * (sideLegend ? 1 : .5) / legend.height)) : 0
  const legendHeight = legend.height * legendScale
  const horizontalLegendY = legendPosition === 'top' ? topLegendY : bottomLegendEnd - legendHeight
  const legendX = legendPosition === 'right' ? width - right - legend.width * legendScale : left
  const sideLegendSpace = sideLegend && legendScale > 0 ? Math.min(contentWidth - 1, legend.width * legendScale + legendGap) : 0
  const headingTop = legendPosition === 'top' && legendScale > 0 ? horizontalLegendY + legendHeight + legendGap : normalPlotTop
  const plotBottom = legendPosition === 'bottom' && legendScale > 0 ? horizontalLegendY - legendGap : footerTop - footerGap
  const availablePlotHeight = Math.max(1, plotBottom - headingTop)
  const trackHeadings = compatibleTrackHeadings(grid)
  const visibleHeadings = trackHeadings?.hidden ? undefined : trackHeadings
  const headingStyle = { ...config.titleText, size: 18, weight: 650 }
  const headingLineHeight = Math.round(headingStyle.size * headingStyle.lineHeight / 100)
  const headingGap = 12
  const plotWidth = contentWidth - sideLegendSpace
  const categoryRows = useMemo(() => sharedCategoryRows(table, config.multiples!), [table, config.multiples])
  const categoryRailWidth = useMemo(() => categoryRows.length ? Math.min(plotWidth * .28, Math.max(...categoryRows.flatMap(({ reference }) => {
    const scene = getChartPlugin(reference.kind).compile(table, reference)
    const style = reference.xAxisLabelText ?? reference.axisLabelText
    return 'categories' in scene.plot ? scene.plot.categories.flatMap(({ label }) => label.split('\n').map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight))) : [0]
  })) + 16) : 0, [table, categoryRows, plotWidth, fontRevision])
  const rowHeadingWidth = visibleHeadings?.rows.some((label) => label.trim())
    ? Math.min(Math.max(0, (plotWidth - categoryRailWidth) * .24), headingGap + Math.max(...visibleHeadings.rows.flatMap((label) =>
        label.split('\n').map((line) => measureTextWidth(line.trim(), headingStyle.size, headingStyle.fontFamily, headingStyle.weight)))))
    : 0
  const gridWidth = Math.max(1, plotWidth - categoryRailWidth - rowHeadingWidth)
  const headingLeft = left + (legendPosition === 'left' ? sideLegendSpace : 0)
  const gridLeft = headingLeft + rowHeadingWidth + categoryRailWidth
  const columnHeadingBudget = visibleHeadings?.columns.some((label) => label.trim()) ? Math.min(headingLineHeight * 2 + headingGap, availablePlotHeight * .25) : 0
  const gap = Math.max(0, Math.min(grid.gap, (gridWidth - grid.columns) / Math.max(1, grid.columns - 1), (availablePlotHeight - columnHeadingBudget - grid.rows) / Math.max(1, grid.rows - 1)))
  const measurePlot = useMemo(() => createMultiplesPlotMeasurer(table), [table, fontRevision])
  const columnWidths = useMemo(() => resolveMultiplesColumnWidths(table, grid, gridWidth - gap * (grid.columns - 1), Math.max(1, (availablePlotHeight - columnHeadingBudget - gap * (grid.rows - 1)) / grid.rows), measurePlot), [table, grid, gridWidth, gap, availablePlotHeight, columnHeadingBudget, measurePlot])
  const columnOffsets = columnWidths.map((_, column) => columnWidths.slice(0, column).reduce((sum, width) => sum + width + gap, 0))
  const columnHeadingLines = visibleHeadings?.columns.map((label, index) => headingLines(label, columnWidths[index] - headingGap, headingStyle)) ?? []
  const maxHeadingLines = Math.max(0, Math.min(Math.floor((columnHeadingBudget - headingGap) / headingLineHeight), Math.max(0, ...columnHeadingLines.map((lines) => lines.length))))
  const headingHeight = maxHeadingLines ? maxHeadingLines * headingLineHeight + headingGap : 0
  const plotTop = headingTop + headingHeight
  const plotHeight = Math.max(1, plotBottom - plotTop)
  const colorScaleRail = {
    x: 0, y: legend.scaleY, width: legend.width,
    height: sideLegend && legendScale > 0 ? Math.max(1, plotHeight / legendScale - legend.scaleY) : legend.scaleHeight,
  }
  const legendColor = legend.guide && layoutColorScale(legend.guide, colorScaleRail, colorScaleRail, { ...config, ...heatmapScale?.appearance })
  const scaleInset = sideLegend && legendColor ? legendColor.bar.y - legend.scaleY : 0
  const lastScaleMark = legendColor?.missing?.bar ?? legendColor?.bar
  const sideLegendHeight = lastScaleMark ? (lastScaleMark.y + lastScaleMark.height - scaleInset) * legendScale : legendHeight
  const legendY = sideLegend ? plotTop + Math.max(0, (plotHeight - sideLegendHeight) / 2) : horizontalLegendY
  const rowHeights = useMemo(() => drag.current?.axis === 'columns' ? drag.current.rowHeights : resolveMultiplesRowHeights(table, grid, columnWidths, Math.max(grid.rows, plotHeight - gap * (grid.rows - 1)), categoryRows), [table, grid, columnWidths, plotHeight, gap, categoryRows, fontRevision])
  const rowOffsets = rowHeights.map((_, row) => rowHeights.slice(0, row).reduce((sum, height) => sum + height + gap, 0))
  const activeWidth = Math.round(columnWidths[(selected ?? 0) % grid.columns]), activeHeight = selected !== null ? Math.round(rowHeights[Math.floor(selected / grid.columns)] ?? 0) : 0

  const panelConfigs = useMemo(() => drag.current?.panelConfigs ?? resolveMultiplesPanels(table, grid, columnWidths, rowHeights, categoryRows, heatmapScale, measurePlot), [table, grid, columnWidths, rowHeights, categoryRows, heatmapScale, measurePlot])
  useEffect(() => {
    if (!drag.current && !canvasResizePreview && activeHeight > 0 && selected !== null && panelConfigs[selected]) onPanelSizeChange?.(activeWidth, activeHeight, canvasObjectFrame(table, panelConfigs[selected]!))
  }, [table, panelConfigs, selected, activeWidth, activeHeight, onPanelSizeChange, canvasResizePreview])

  useEffect(() => {
    const frames = Object.fromEntries(grid.panels.flatMap((panel, index) => panel && !panel.config.annotationLayout && (panel.config.annotations.length || panel.config.decorations?.length) && panelConfigs[index]?.annotationLayout ? [[panel.id, panelConfigs[index]!.annotationLayout!]] : []))
    if (!canvasResizePreview && Object.keys(frames).length) onObjectLayoutsReady?.(frames)
  }, [grid.panels, panelConfigs, onObjectLayoutsReady, canvasResizePreview])

  const categoryLayouts = useMemo(() => categoryRows.flatMap(({ row, indices, reference }) => {
    const panelConfig = panelConfigs[indices[0]]!
    const scene = resolveNativeScene(getChartPlugin(panelConfig.kind).compile(table, panelConfig))
    if (!('categories' in scene.plot)) return []
    const plot = scene.geometry.plot, categories = scene.plot.categories
    const style = reference.xAxisLabelText ?? reference.axisLabelText
    return categories.map(({ label }, index) => {
      const layout = layoutText({ document: plainTextDocument(label, style), maxWidth: Math.max(1, categoryRailWidth - 16) })
      const position = (panelConfig.categoryAxisInverse ?? true) ? index : categories.length - 1 - index
      return { label, style, layout, row, panelHeight: panelConfig.canvasHeight!, centerY: plot.y + (position + .5) * plot.height / categories.length }
    })
  }), [table, categoryRows, panelConfigs, categoryRailWidth])
  const categoryLabels = categoryLayouts.map((item) => ({ ...item, y: plotTop + rowOffsets[item.row] + item.centerY * rowHeights[item.row] / item.panelHeight - item.layout.size.height / 2 }))
  // Keep charts mounted while the affected cells show lightweight size previews.
  const panelRenderConfigs = useMemo(() => panelConfigs.map((panelConfig) => {
    if (!panelConfig || !config.customFonts?.length) return panelConfig
    return { ...panelConfig, customFonts: panelConfig.customFonts?.length ? [...config.customFonts, ...panelConfig.customFonts] : config.customFonts }
  }), [panelConfigs, config.customFonts])
  const panelContents = useMemo(() => grid.panels.map((panel, index) => panel ? renderPanel(panelRenderConfigs[index]!, (handle) => {
    if (handle) handles.current.set(panel.id, handle); else handles.current.delete(panel.id)
  }, selected === index) : null), [grid.panels, panelRenderConfigs, selected, renderPanel])
  const { customFonts } = config
  const fontFamilies = JSON.stringify(collectFontFamilies(config))
  useEffect(() => {
    let active = true
    void waitForChartFonts(JSON.parse(fontFamilies), customFonts).then(() => { if (active) { invalidateTextLayoutCache(); setFontsReady((value) => value + 1) } })
    return () => { active = false }
  }, [fontFamilies, customFonts])

  const resizableCanvas = Boolean(onCanvasResize)
  useEffect(() => {
    if (!viewport.current) return
    const gutter = resizableCanvas ? 40 : 24
    const observer = new ResizeObserver(([entry]) => setScale(Math.max(.01, Math.min((entry.contentRect.width - gutter) / width, (entry.contentRect.height - gutter) / height, 1))))
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [width, height, resizableCanvas])

  const getSvg = async () => {
    await waitForChartFonts(collectFontFamilies(config), config.customFonts)
    if (!textSvg.current) throw new Error('Композиция ещё не готова к экспорту')
    const svg = textSvg.current.cloneNode(true) as SVGSVGElement
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    svg.querySelector('[data-composition-legend]')?.setAttribute('role', 'img')
    svg.querySelectorAll('[data-shared-legend-label]').forEach((text) => {
      for (const attribute of ['role', 'tabindex', 'aria-label', 'data-shared-legend-label']) text.removeAttribute(attribute)
    })
    textBlocks.forEach(({ field, y }) => {
      const style = config[`${field}Text`]
      appendAnnotationText(svg, [{ id: `composition-${field}`, x: left, y, width: contentWidth, fontFamily: style.fontFamily, fontSize: style.size, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: style.align, fragments: [{ id: field, text: field === 'title' ? textLayouts.title.lines.join('\n') : config[field], color: style.color, bold: style.weight >= 600, italic: style.italic }], html: config[`${field}Html`] }], { padding: '0', minHeight: '0', borderWidth: 0, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: `${Math.round(style.size * style.lineHeight / 100)}px` })
    })
    const children = await Promise.all(grid.panels.map(async (panel, index) => {
      if (!panel) return null
      const handle = handles.current.get(panel.id)
      if (!handle) throw new Error(`График ${index + 1} ещё не готов к экспорту`)
      const child = await handle.getSvg()
      const row = Math.floor(index / grid.columns), panelHeight = rowHeights[row], panelWidth = columnWidths[index % grid.columns]
      child.setAttribute('x', String(gridLeft + columnOffsets[index % grid.columns]))
      child.setAttribute('y', String(plotTop + rowOffsets[row]))
      child.setAttribute('width', String(panelWidth)); child.setAttribute('height', String(panelHeight))
      child.setAttribute('viewBox', `0 0 ${Math.round(panelWidth)} ${Math.round(panelHeight)}`)
      return child
    }))
    children.forEach((child) => { if (child) svg.append(child) })
    return svg
  }
  useImperativeHandle(ref, () => ({
    getSvg,
    async exportSvg(options) { await exportChartAsSvg(await getSvg(), { ...config, customFonts: [...(config.customFonts ?? []), ...grid.panels.flatMap((panel) => panel?.config.customFonts ?? [])] }, options) },
    async exportPng(options) { await exportChartAsPng(await getSvg(), { ...config, customFonts: [...(config.customFonts ?? []), ...grid.panels.flatMap((panel) => panel?.config.customFonts ?? [])] }, options) },
  }))

  const previewScale = canvasResizePreview?.scale ?? Math.max(.05, scale) * view.zoom
  const resizePatch = (axis: 'columns' | 'rows', sizes: number[]): Partial<Multiples> => axis === 'columns'
    ? { columnWeights: sizes }
    : { rowWeights: sizes, ...(!grid.panels.some((panel) => panel?.config.kind === 'waffle') || grid.panels.some((panel) => panel && usesHorizontalAxes(panel.config)) ? { equalCategorySpacing: false } : {}) }
  const resizeFrame = useMemo(() => frameTask<Partial<Multiples>>(setResizePreview), [])
  useEffect(() => () => resizeFrame.cancel(), [resizeFrame])
  const endDrag = (event: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    if (commit) {
      const delta = ((current.axis === 'columns' ? event.clientX : event.clientY) - current.start) / current.scale
      current.next = resizeMultiplesTracks(current.sizes, current.index, delta)
    }
    resizeFrame.cancel()
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (commit && current.next.some((size, index) => Math.abs(size - current.sizes[index]) > .01)) onResize?.(resizePatch(current.axis, current.next))
    setResizePreview(null)
  }
  const divider = (axis: 'columns' | 'rows', index: number, sizes: number[], style: CSSProperties) => {
    const pair = sizes[index] + sizes[index + 1]
    const percent = Math.round(sizes[index] / pair * 100)
    const minimum = Math.min(96, pair / 2)
    const label = `${axis === 'columns' ? 'Ширина колонок' : 'Высота рядов'} ${index + 1} и ${index + 2}`
    const hitStyle = { ...style, [axis === 'columns' ? 'width' : 'height']: Math.max(2 / previewScale, Math.min(gap, 12 / previewScale)) }
    return <div key={`${axis}-${index}`} className={`multiples-divider ${axis}`} style={hitStyle} role="separator" tabIndex={0}
      aria-label={label} aria-orientation={axis === 'columns' ? 'vertical' : 'horizontal'} aria-valuemin={Math.round(minimum / pair * 100)} aria-valuemax={Math.round((pair - minimum) / pair * 100)} aria-valuenow={percent} aria-valuetext={`${percent}% / ${100 - percent}%`}
      title="Тяните или используйте стрелки. Двойной клик — поровну."
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return
        event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, axis, index, start: axis === 'columns' ? event.clientX : event.clientY, scale: previewScale, sizes, next: sizes, rowHeights, panelConfigs }
        setResizePreview(resizePatch(axis, sizes))
      }}
      onPointerMove={(event) => {
        const current = drag.current
        if (!current || event.pointerId !== current.pointerId) return
        const delta = ((current.axis === 'columns' ? event.clientX : event.clientY) - current.start) / current.scale
        current.next = resizeMultiplesTracks(current.sizes, current.index, delta)
        resizeFrame.schedule(resizePatch(current.axis, current.next))
      }}
      onPointerUp={(event) => endDrag(event, true)} onPointerCancel={(event) => endDrag(event, false)} onLostPointerCapture={(event) => endDrag(event, false)}
      onDoubleClick={() => onResize?.(resizePatch(axis, resizeMultiplesTracks(sizes, index, pair / 2 - sizes[index])))}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && drag.current) {
          const pointerId = drag.current.pointerId
          resizeFrame.cancel(); drag.current = null; setResizePreview(null)
          if (event.currentTarget.hasPointerCapture(pointerId)) event.currentTarget.releasePointerCapture(pointerId)
          event.preventDefault(); return
        }
        if (drag.current) return
        const step = event.shiftKey ? 1 : 10
        const delta = event.key === 'Home' ? -pair : event.key === 'End' ? pair
          : event.key === (axis === 'columns' ? 'ArrowLeft' : 'ArrowUp') ? -step
          : event.key === (axis === 'columns' ? 'ArrowRight' : 'ArrowDown') ? step : null
        if (delta === null) return
        event.preventDefault(); event.stopPropagation()
        onResize?.(resizePatch(axis, resizeMultiplesTracks(sizes, index, delta)))
      }}><span aria-hidden="true"/></div>
  }
  return <div className="multiples-viewport" ref={viewport} onPointerLeave={clearPanelHover} onPointerCancel={clearPanelHover} onClick={(event) => {
    if (event.defaultPrevented) return
    const target = event.target
    if (target instanceof Element && target.matches('.multiples-viewport, .multiples-sized-paper, .multiples-paper, .multiples-grid')) onSelect(null)
  }}>
    <div className="multiples-sized-paper" style={{ width: (canvasResizePreview?.width ?? width) * previewScale, height: (canvasResizePreview?.height ?? height) * previewScale, transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))`, ...(canvasResizePreview ? { position: 'fixed', left: canvasResizePreview.left, top: canvasResizePreview.top, transform: 'none' } as const : {}) }}><div className={`multiples-paper ${canvasResizePreview ? 'canvas-is-resizing' : ''}`} style={{ width: canvasResizePreview?.width ?? width, height: canvasResizePreview?.height ?? height, transform: `scale(${previewScale})`, background: config.canvasBackground ?? '#fff', '--multiples-ink': contrastText(config.canvasBackground ?? '#fff'), '--canvas-ui-ink': contrastText(config.canvasBackground ?? '#fff'), '--canvas-ui-paper': config.canvasBackground ?? '#fff' } as CSSProperties}>
      {onCanvasResize && <CanvasResizeHandles size={{ width, height }} plot={{ width: plotWidth, height: availablePlotHeight }} scale={previewScale} onPreview={setCanvasResizePreview} onChange={onCanvasResize}/>}
      {canvasResizePreview && <CanvasResizePlaceholder size={canvasResizePreview} scale={previewScale}/>}
      {spacingFocus && !canvasResizePreview && <CanvasSpacingOverlay
        field={spacingFocus} config={config}
        geometry={{ canvas: { x: 0, y: 0, width, height }, content: { x: left, y: top, width: contentWidth, height: height - top - bottom } }}
        frame={{
          plot: { x: headingLeft, y: headingTop, width: plotWidth, height: availablePlotHeight },
          titleBottom: top + (textBlocks.some(({ field }) => field === 'title') ? textLayouts.title.size.height : 0),
          headerBottom: headerEnd, footerTop, sourceTop: textBlocks.find(({ field }) => field === 'source')?.y ?? footerTop,
        }}
        legend={legendScale > 0 ? { side: legendPosition, bounds: { x: legendX, y: legendY, width: legend.width * legendScale, height: sideLegend ? sideLegendHeight : legendHeight } } : undefined}
      />}
      <svg className="multiples-text" ref={textSvg} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label="Текст и легенда композиции">
        <rect width={width} height={height} fill={config.canvasBackground ?? '#fff'}/>
        {legendScale > 0 && <g data-composition-legend data-position={legendPosition} role={legendEditable ? 'group' : 'img'} aria-label="Общая легенда" transform={`translate(${legendX} ${legendY}) scale(${legendScale})`}>
          {legend.guide && legendColor && <g data-composition-color-scale transform={scaleInset ? `translate(0 ${-scaleInset})` : undefined}>
            <defs><linearGradient id={gradientId} x1="0%" y1={sideLegend ? '100%' : '0%'} x2={sideLegend ? '0%' : '100%'} y2="0%">
              {legend.guide.stops?.map(({ offset, color }, index) => <stop key={index} offset={offset} stopColor={color}/>)}
            </linearGradient></defs>
            <rect {...legendColor.bar} fill={`url(#${gradientId})`}/>
            {legendColor.ticks.map(({ x, y }, index) => {
              const bar = legendColor.bar
              return sideLegend
                ? <line key={index} x1={bar.x - 2} x2={bar.x + bar.width + 2} y1={y} y2={y} stroke={legendStyle.color}/>
                : <line key={index} x1={x} x2={x} y1={bar.y - 2} y2={bar.y + bar.height + 2} stroke={legendStyle.color}/>
            })}
            {legendColor.missing && <rect {...legendColor.missing.bar} fill={legend.guide.missing?.color}/>}
            <g fill={legendStyle.color} fontFamily={legendStyle.fontFamily} fontSize={legendStyle.size} fontWeight={legendStyle.weight} fontStyle={legendStyle.italic ? 'italic' : 'normal'}>
              {[...legendColor.ticks, ...(legendColor.missing ? [legendColor.missing.label] : [])].map(({ x, y, label, align, verticalAlign }, index) =>
                <text key={index} x={x} y={y} textAnchor={align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle'} dominantBaseline={verticalAlign === 'top' ? 'hanging' : verticalAlign === 'bottom' ? 'auto' : 'central'}>{label}</text>)}
            </g>
          </g>}
          {legend.entries.map(({ id, color, marker, markerWidth, textOffset, x, y, centerY, layout, label, style, target }) => <g key={id} transform={`translate(${x} ${y})`}>
            <LegendMarker kind={marker} size={legend.markerSize} width={markerWidth} y={centerY} color={color}/>
            <text data-shared-legend-label={id} dominantBaseline="central" role={legendEditable ? 'button' : undefined} tabIndex={legendEditable ? 0 : undefined}
              aria-label={legendEditable ? `Оформить подпись «${label}»` : undefined}
              onClick={legendEditable ? (event) => selectLegendLabel(target, event.currentTarget) : undefined}
              onKeyDown={legendEditable ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  selectLegendLabel(target, event.currentTarget)
                }
              } : undefined}
              fill={style.color} fontFamily={style.fontFamily} fontSize={style.size} fontWeight={style.weight} fontStyle={style.italic ? 'italic' : 'normal'}>
              {layout.lines.map((line, index) => <tspan key={index} x={textOffset} y={centerY + (index - (layout.lines.length - 1) / 2) * layout.lineHeight}>{line}</tspan>)}
            </text>
          </g>)}
        </g>}
        {visibleHeadings && <g fill={headingStyle.color} fontFamily={headingStyle.fontFamily} fontSize={headingStyle.size}
          fontWeight={headingStyle.weight} fontStyle={headingStyle.italic ? 'italic' : 'normal'}>
          {columnHeadingLines.map((lines, index) => maxHeadingLines > 0 && lines.length > 0 && <text key={index}
            data-track-heading="column" textAnchor="middle">
            {lines.slice(0, maxHeadingLines).map((line, lineIndex) => <tspan key={lineIndex}
              x={gridLeft + columnOffsets[index] + columnWidths[index] / 2} y={headingTop + headingStyle.size + lineIndex * headingLineHeight}>{line}</tspan>)}
          </text>)}
          {visibleHeadings.rows.map((label, index) => {
            const lines = headingLines(label, rowHeadingWidth - headingGap, headingStyle).slice(0, Math.floor(rowHeights[index] / headingLineHeight))
            const baseline = plotTop + rowOffsets[index] + (rowHeights[index] - lines.length * headingLineHeight) / 2 + headingStyle.size
            return lines.length > 0 && <text key={index} data-track-heading="row" textAnchor="end">
              {lines.map((line, lineIndex) => <tspan key={lineIndex} x={headingLeft + rowHeadingWidth - headingGap}
                y={baseline + lineIndex * headingLineHeight}>{line}</tspan>)}
            </text>
          })}
        </g>}
        {categoryLabels.map(({ label, style, layout, y }, index) => <text className="multiples-category-label" key={`${index}-${label}`} fill={style.color} fontFamily={style.fontFamily} fontSize={style.size} fontWeight={style.weight} fontStyle={style.italic ? 'italic' : 'normal'} textAnchor="end">{layout.lines.map((line, lineIndex) => <tspan key={lineIndex} x={gridLeft - 16} y={y + style.size + lineIndex * layout.lineHeight}>{line}</tspan>)}</text>)}
      </svg>
      {textBlocks.map(({ field, y }) => <div key={field} data-composition-text={field}>
        {selectedText === field && onTextChange ? <CanvasTextOverlay id={`composition-${field}`} text={config[field]} starterText={chartTextPlaceholders[field]} html={config[`${field}Html`]} style={config[`${field}Text`]} left={left} top={y} width={contentWidth} customFonts={config.customFonts} canvasBackground={config.canvasBackground}
          onChange={(html, text) => onTextChange(updateChartTextContent(config, field, text, html))}
          onStyleChange={(style) => onTextChange(updateChartTextStyle(config, `${field}Text`, style))}/>
          : <CanvasTextDisplay html={config[`${field}Html`] ?? annotationTextHtml(field === 'title' ? textLayouts.title.lines.join('\n') : config[field])} style={config[`${field}Text`]} left={left} top={y} width={contentWidth} onSelect={() => onTextSelect?.(field)}/>}
      </div>)}
      <div className="multiples-grid" style={{ left: gridLeft, top: plotTop, width: gridWidth, height: plotHeight, gap, gridTemplateColumns: columnWidths.map((width) => `${width}px`).join(' '), gridTemplateRows: rowHeights.map((height) => `${height}px`).join(' ') }}>
        {grid.panels.map((panel, index) => {
          const current = resizePreview ? drag.current : null
          const track = current?.axis === 'columns' ? index % grid.columns : Math.floor(index / grid.columns)
          const resizing = current && (track === current.index || track === current.index + 1)
          const sizes = current?.axis === 'columns' ? columnWidths : rowHeights
          const percent = Math.round(sizes[track] / sizes.reduce((sum, size) => sum + size, 0) * 100)
          return <div className={`multiples-cell ${selected === index ? 'selected' : ''} ${panel ? 'filled' : 'empty'}`} key={panel?.id ?? `empty-${index}`} data-panel-index={index}
            onPointerLeave={() => { if (hoverPanel.current === panel?.id) clearPanelHover() }}
            onPointerMove={(event) => {
              if (!panel || resizing || drag.current || event.pointerType === 'touch' || selected === index && (event.target as Element).closest('.multiples-select')) { clearPanelHover(); return }
              if (hoverPanel.current !== panel.id) clearPanelHover()
              hoverPanel.current = panel.id
              pendingHover.current = { clientX: event.clientX, clientY: event.clientY, relay: selected !== index, shared: Boolean(grid.sharedXScale) }
              if (hoverFrame.current != null) return
              hoverFrame.current = requestAnimationFrame(() => {
                hoverFrame.current = null
                const point = pendingHover.current
                const panelId = hoverPanel.current
                const handle = panelId && handles.current.get(panelId)
                if (!point || !handle) return
                if (point.relay) handle.relayPreviewPointer?.(point)
                const hover = point.shared ? handle.getSharedXHover?.(point.clientX, point.clientY) : undefined
                handles.current.forEach((peer, id) => peer.showSharedXHover?.(id === panelId ? undefined : hover))
              })
            }}>
          {panel ? <>
            <div className="multiples-chart" inert={selected !== index || Boolean(resizing)} style={resizePreview ? { width: panelConfigs[index]!.canvasWidth, height: panelConfigs[index]!.canvasHeight, visibility: resizing ? 'hidden' : undefined } : undefined}>{panelContents[index]}</div>
            <button hidden={Boolean(resizing)} className={`multiples-select ${selected === index ? 'is-selected' : ''}`} aria-label={`Выбрать график ${index + 1}: ${panel.config.title}`} onClick={() => onSelect(index)}><span>{index + 1}</span></button>
          </> : <button className="multiples-empty" onClick={() => onAdd(index)} aria-label={`Добавить график в ячейку ${index + 1}`}><Plus size={24}/><strong>Добавить график</strong><small>Ячейка {index + 1}</small></button>}
          {resizing && <div className="multiples-resize-preview" style={{ fontSize: Math.min(24 / previewScale, columnWidths[index % grid.columns] / 4, rowHeights[Math.floor(index / grid.columns)] / 3) }} aria-label={`${percent}% ${current.axis === 'columns' ? 'ширины' : 'высоты'}`}>{percent}%</div>}
        </div>})}
      </div>
      {onResize && <div className="multiples-dividers" style={{ '--divider-scale': 1 / previewScale, color: 'var(--multiples-ink)' } as CSSProperties}>
        {columnWidths.slice(0, -1).map((_, index) => divider('columns', index, columnWidths, { left: gridLeft + columnOffsets[index] + columnWidths[index] + gap / 2, top: plotTop, height: plotHeight }))}
        {rowHeights.slice(0, -1).map((_, index) => divider('rows', index, rowHeights, { left: gridLeft, top: plotTop + rowOffsets[index] + rowHeights[index] + gap / 2, width: gridWidth }))}
      </div>}
    </div></div>
    {legendEditable && sharedLegendSelected && legendScale > 0 && legendTarget && selectedLegendId && legend.entries.some((entry) => entry.id === selectedLegendId) &&
      <CanvasTextInspector target={legendTarget} config={config} canvas={viewport.current} ink={contrastText(config.canvasBackground ?? '#fff')}
        scope={legendScope} onScopeChange={setLegendScope} groupSelector=".multiples-text [data-shared-legend-label]"
        itemSelector={`.multiples-text [data-shared-legend-label="${CSS.escape(selectedLegendId)}"]`}
        onChange={(next) => onTextChange?.({ legendText: next.legendText, multiples: next.multiples, canvasTextOverrides: next.canvasTextOverrides })}
        onClose={() => { setLegendTarget(null); onSharedLegendSelect?.(false) }}/>}
    {columnWidths.some((width) => width < 180) || rowHeights.some((height) => height < 150) ? <p className="multiples-size-hint" role="status">Панели тесные — увеличьте холст или уменьшите число колонок и рядов.</p> : null}
  </div>
})

function LegendMarker({ kind, size, width, y, color }: { kind: NonNullable<ChartConfig['legendMarker']>; size: number; width: number; y: number; color: string }) {
  const x = width / 2, half = size / 2
  if (kind === 'circle') return <circle cx={x} cy={y} r={half} fill={color}/>
  if (kind === 'line') return <line x1={0} x2={width} y1={y} y2={y} stroke={color} strokeWidth={legendLineThickness}/>
  if (kind === 'diamond') return <polygon points={`${x},${y - half} ${x + half},${y} ${x},${y + half} ${x - half},${y}`} fill={color}/>
  if (kind === 'triangle') return <polygon points={`${x},${y - half} ${x + half},${y + half} ${x - half},${y + half}`} fill={color}/>
  return <rect x={x - half} y={y - half} width={size} height={size} fill={color}/>
}
