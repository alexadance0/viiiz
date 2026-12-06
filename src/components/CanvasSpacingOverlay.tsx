import { usesHorizontalAxes } from '../core/chartKinds'
import type { ChartConfig } from '../core/types'
import type { ResolvedSceneGeometry } from '../entities/chart/model/ChartScene'
import type { Rect } from '../features/chart-layout/geometry'
import type { ResolvedReservation } from '../features/chart-layout/reservations'
import { spacingDefaults, type SpacingGeometry, type SpacingKey } from '../features/editor/model/canvasSpacing'

type Side = 'top' | 'right' | 'bottom' | 'left'
type Band = Rect & { direction: 'vertical' | 'horizontal' }

const isHorizontalEdge = (side: Side) => side === 'top' || side === 'bottom'
const outward = (side: Side) => side === 'top' || side === 'left' ? -1 : 1
const opposite: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }
const edge = (rect: Rect, side: Side) => {
  if (side === 'top') return rect.y
  if (side === 'bottom') return rect.y + rect.height
  return side === 'left' ? rect.x : rect.x + rect.width
}

interface Props {
  field: SpacingKey
  config: ChartConfig
  geometry: Pick<ResolvedSceneGeometry, 'canvas' | 'content'>
  frame: Pick<SpacingGeometry, 'plot' | 'titleBottom' | 'headerBottom' | 'footerTop' | 'sourceTop'> & Partial<SpacingGeometry>
  resolvedReservations?: ResolvedReservation[]
  legend?: { bounds: Rect; side: Side }
}

export function CanvasSpacingOverlay({ field, config, geometry, frame, resolvedReservations, legend: compositionLegend }: Props) {
  const { canvas, content } = geometry
  const { plot } = frame
  const value = config[field] ?? spacingDefaults[field]
  const legendRail = resolvedReservations?.find(({ reservation }) => reservation.id === 'guide:legend' || reservation.id === 'guide:color-scale')
  const legend = compositionLegend?.bounds ?? legendRail?.bounds
  const legendSide = compositionLegend?.side ?? legendRail?.reservation.side ?? (config.kind === 'waffle' ? 'top' : config.legendPosition ?? 'top')

  function band(side: Side, position: number, span: Rect): Band {
    const size = value
    const start = position + (outward(side) < 0 ? -size : 0)
    return isHorizontalEdge(side)
      ? { x: span.x, y: start, width: span.width, height: size, direction: 'vertical' }
      : { x: start, y: span.y, width: size, height: span.height, direction: 'horizontal' }
  }

  function spacingBand(): Band | undefined {
    switch (field) {
      case 'canvasMarginTop': return band('top', content.y, canvas)
      case 'canvasMarginRight': return band('right', edge(content, 'right'), canvas)
      case 'canvasMarginBottom': return band('bottom', edge(content, 'bottom'), canvas)
      case 'canvasMarginLeft': return band('left', content.x, canvas)
      case 'titleSubtitleGap': return band('bottom', frame.titleBottom, content)
      case 'headerPlotGap': return band('bottom', frame.headerBottom, content)
      case 'headerLegendGap': {
        if (legend) return band(legendSide, edge(legend, legendSide), content)
        return legendSide === 'bottom' ? band('top', frame.footerTop, content) : band('bottom', frame.headerBottom, content)
      }
      case 'plotFooterGap': return band('top', frame.footerTop, content)
      case 'noteSourceGap': return band('top', frame.sourceTop, content)
      case 'legendPlotGap': {
        const towardPlot = opposite[legendSide]
        return legend
          ? band(towardPlot, edge(legend, towardPlot), isHorizontalEdge(legendSide) ? content : legend)
          : band(legendSide, edge(plot, legendSide), plot)
      }
      default: {
        const horizontal = field.startsWith('x') !== usesHorizontalAxes(config)
        const side = horizontal ? config.xAxisPosition : config.yAxisPosition
        if (field.endsWith('TitleGap')) {
          const position = horizontal ? frame.horizontalTitleInnerEdge : frame.verticalTitleInnerEdge
          return position == null ? undefined : band(opposite[side], position, plot)
        }
        const offset = horizontal ? frame.horizontalLabelOffset : frame.verticalLabelOffset
        return offset == null ? undefined : band(side, edge(plot, side) + outward(side) * offset, plot)
      }
    }
  }

  const rect = spacingBand()
  if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return null
  const left = Math.max(0, Math.min(rect.x, canvas.width - 1))
  const top = Math.max(0, Math.min(rect.y, canvas.height - 1))
  const width = Math.max(1, Math.min(rect.x + rect.width, canvas.width) - left)
  const height = Math.max(1, Math.min(rect.y + rect.height, canvas.height) - top)
  const labelX = Math.max(38, Math.min(left + width / 2, canvas.width - 38))
  const labelY = Math.max(15, Math.min(top + height / 2, canvas.height - 15))

  return <div className="canvas-spacing-overlay" aria-hidden="true">
    <div className="canvas-spacing-band" data-direction={rect.direction} style={{ left, top, width, height }}/>
    <span className="canvas-spacing-value" style={{ left: labelX, top: labelY }}>{value} px</span>
  </div>
}
