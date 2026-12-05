import type { ChartAnnotation, ChartConfig, ChartDecoration, DataTable } from '../../../core/types'
import { getChartPlugin } from '../../../core/chartRegistry'
import { resolveNativeScene } from '../../chart-renderer/echarts/renderScene'

export interface ObjectLayoutFrame {
  width: number
  height: number
  plot: { x: number; y: number; width: number; height: number }
}

// Only geometry changes require another layout; moving or recoloring an object does not.
const layoutKeys = [
  'kind', 'canvasWidth', 'canvasHeight', 'canvasMarginTop', 'canvasMarginRight', 'canvasMarginBottom', 'canvasMarginLeft',
  'title', 'subtitle', 'note', 'source', 'titleHtml', 'subtitleHtml', 'noteHtml', 'sourceHtml',
  'showTitle', 'showSubtitle', 'showNote', 'showSource', 'titleText', 'subtitleText', 'noteText', 'sourceText',
  'titleSubtitleGap', 'headerPlotGap', 'headerLegendGap', 'legendPlotGap', 'plotFooterGap', 'noteSourceGap',
  'showLegend', 'legendPosition', 'legendText', 'showDirectLabels', 'directLabelText', 'directLabelGap',
  'showXAxisTitle', 'showYAxisTitle', 'xAxisTitle', 'yAxisTitle', 'axisTitleText', 'xAxisTitleText', 'yAxisTitleText',
  'axisLabelText', 'xAxisLabelText', 'yAxisLabelText', 'showXAxisLabels', 'showYAxisLabels', 'xAxisPosition', 'yAxisPosition',
  'xAxisTitleGap', 'yAxisTitleGap', 'xAxisLabelGap', 'yAxisLabelGap', 'xAxisLabelRotate',
  'xAxisLabelOverflow', 'directLabelMaxWidth', 'showXTicks', 'showYTicks', 'tickLength',
  'barOrientation', 'dualAxis', 'categoryOrder', 'customFonts', 'heatmapShowScale', 'heatmapScalePosition',
  'colorScaleLengthPercent', 'colorScaleThickness',
] as const satisfies ReadonlyArray<keyof ChartConfig>

export function canvasObjectFrame(table: DataTable, config: ChartConfig): ObjectLayoutFrame {
  const width = config.canvasWidth ?? 1000, height = config.canvasHeight ?? 563
  const fallback = { width, height, plot: { x: 0, y: 0, width, height } }
  if (config.multiples) return fallback
  const plugin = getChartPlugin(config.kind)
  if (!plugin.validate(table, config).ok) return fallback
  const { plot } = resolveNativeScene(plugin.compile(table, { ...config, axisTitleMode: 'standard' })).geometry
  return { width, height, plot }
}

// Objects outside the plot stay in their margin rather than being pulled across an axis.
function mapAxis(value: number, oldStart: number, oldLength: number, oldCanvas: number, start: number, length: number, canvas: number) {
  if (value < oldStart && oldStart > 0) return value * start / oldStart
  const end = oldStart + oldLength
  if (value > end && oldCanvas > end) return start + length + (value - end) * (canvas - start - length) / (oldCanvas - end)
  return start + (value - oldStart) * length / Math.max(1, oldLength)
}

export function remapCanvasObjects(annotations: ChartAnnotation[], decorations: ChartDecoration[] | undefined, from: ObjectLayoutFrame, to: ObjectLayoutFrame) {
  const x = (value: number) => mapAxis(value, from.plot.x, from.plot.width, from.width, to.plot.x, to.plot.width, to.width)
  const y = (value: number) => mapAxis(value, from.plot.y, from.plot.height, from.height, to.plot.y, to.plot.height, to.height)
  return {
    annotations: annotations.map((item) => ({ ...item, x: x(item.x), y: y(item.y), width: Math.max(1, x(item.x + item.width) - x(item.x)), ...(item.height == null ? {} : { height: Math.max(1, y(item.y + item.height) - y(item.y)) }) })),
    decorations: decorations?.map((item) => {
      const endX = item.x + item.width, endY = item.y + item.height
      return { ...item, x: x(item.x), y: y(item.y), width: x(endX) - x(item.x), height: y(endY) - y(item.y),
        ...(item.controlPoints ? { controlPoints: {
          first: { x: x(item.x + item.controlPoints.first.x) - x(item.x), y: y(item.y + item.controlPoints.first.y) - y(item.y) },
          second: { x: x(endX + item.controlPoints.second.x) - x(endX), y: y(endY + item.controlPoints.second.y) - y(endY) },
        } } : {}),
      }
    }),
  }
}

/** Reflow in the same edit as the canvas change, so undo and saved projects stay consistent. */
export function reflowCanvasObjects(table: DataTable, before: ChartConfig, after: ChartConfig, previousTable = table): ChartConfig {
  const annotations = before.annotations === after.annotations && after.annotations.length > 0
  const decorations = before.decorations === after.decorations && Boolean(after.decorations?.length)
  if ((!annotations && !decorations) || !layoutKeys.some((key) => before[key] !== after[key])) return after
  const from = before.annotationLayout ?? canvasObjectFrame(previousTable, before), to = canvasObjectFrame(table, after)
  if (JSON.stringify(from) === JSON.stringify(to)) return after
  const objects = remapCanvasObjects(after.annotations, after.decorations, from, to)
  return { ...after, ...(before.annotationLayout ? { annotationLayout: to } : {}), ...(annotations ? { annotations: objects.annotations } : {}), ...(decorations ? { decorations: objects.decorations } : {}) }
}

function containAnnotationBoxes(config: ChartConfig): ChartConfig {
  const width = config.canvasWidth ?? 1000
  let changed = false
  const annotations = config.annotations.map((annotation) => {
    const x = Math.max(28, Math.min(annotation.x, width - 48))
    const fitted = Math.max(20, Math.min(annotation.width, width - x - 28))
    if (x === annotation.x && fitted === annotation.width) return annotation
    changed = true
    return { ...annotation, x, width: fitted }
  })
  return changed ? { ...config, annotations } : config
}

/** Panel coordinates belong to the last edited plot, not the current grid cell dimensions. */
export function projectCanvasObjects(table: DataTable, source: ChartConfig, view: ChartConfig, frame?: ObjectLayoutFrame): ChartConfig {
  if (!source.annotations.length && !source.decorations?.length) return containAnnotationBoxes(view)
  const to = frame ?? canvasObjectFrame(table, view)
  // Older panels stored screen coordinates without a reference frame; keep their initial placement.
  if (!source.annotationLayout) return containAnnotationBoxes({ ...view, annotationLayout: to })
  if (JSON.stringify(source.annotationLayout) === JSON.stringify(to)) return containAnnotationBoxes(view)
  return containAnnotationBoxes({ ...view, ...remapCanvasObjects(source.annotations, source.decorations, source.annotationLayout, to), annotationLayout: to })
}
