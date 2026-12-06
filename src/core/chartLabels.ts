import type { ChartConfig } from './types'

export const valueLabelPosition = (position: ChartConfig['valueLabelPosition'], horizontal: boolean, value = 0) => {
  const configured = position ?? 'auto'
  if (configured === 'auto' && value < 0) return horizontal ? 'left' : 'bottom'
  if (horizontal) return ({ auto: 'right', top: 'right', bottom: 'left', 'inside-top': 'insideRight', 'inside-center': 'inside', 'inside-bottom': 'insideLeft' } as const)[configured]
  if (configured === 'auto') return 'top'
  return ({ 'inside-top': 'insideTop', 'inside-center': 'inside', 'inside-bottom': 'insideBottom' } as const)[configured as 'inside-top' | 'inside-center' | 'inside-bottom'] ?? configured
}

export const valueLabelAlignment = (position: string) => ({
  align: position === 'left' || position === 'insideRight' ? 'right' as const : position === 'right' || position === 'insideLeft' ? 'left' as const : 'center' as const,
  verticalAlign: position === 'top' || position === 'insideBottom' ? 'bottom' as const : position === 'bottom' || position === 'insideTop' ? 'top' as const : 'middle' as const,
})

export const isInsideValueLabel = (config: Pick<ChartConfig, 'valueLabelPosition'>) =>
  ['inside-top', 'inside-center', 'inside-bottom'].includes(config.valueLabelPosition ?? '')

export const insideBarLabelPosition = (position: ChartConfig['valueLabelPosition']) =>
  position === 'inside-top' || position === 'inside-bottom' ? position : 'inside-center' as const

export const barLabelPosition = (position: ChartConfig['valueLabelPosition'], insideOnly: boolean) =>
  insideOnly ? insideBarLabelPosition(position) : position === 'bottom' ? 'top' : position ?? 'auto'

export const supportsBarLabelAbsorption = (kind: ChartConfig['kind']) => kind === 'bar' || kind === 'horizontal-bar'

export const absorbedBarLabelPlacement = (
  horizontal: boolean,
  start: number,
  end: number,
  category: number,
  textWidth: number,
  textHeight: number,
  padding: number,
  insidePosition: NonNullable<ChartConfig['barValueLabelInsidePosition']>,
  outsidePosition: NonNullable<ChartConfig['barValueLabelOutsidePosition']>,
  availableThickness?: number,
) => {
  const direction = end >= start ? 1 : -1
  const inside = Math.abs(end - start) >= (horizontal ? textWidth : textHeight) + padding * 2
    && (availableThickness == null || availableThickness >= (horizontal ? textHeight : textWidth) + 4)
  const position = inside ? insidePosition : outsidePosition
  if (position === 'center') return { inside, x: horizontal ? (start + end) / 2 : category, y: horizontal ? category : (start + end) / 2, align: 'center' as const, verticalAlign: 'middle' as const }
  const atEnd = position === 'end'
  const coordinate = atEnd
    ? end + direction * (inside ? -padding : padding)
    : start + direction * (inside ? padding : -padding)
  if (horizontal) {
    const align = atEnd
      ? inside ? direction > 0 ? 'right' : 'left' : direction > 0 ? 'left' : 'right'
      : inside ? direction > 0 ? 'left' : 'right' : direction > 0 ? 'right' : 'left'
    return { inside, x: coordinate, y: category, align: align as 'left' | 'right', verticalAlign: 'middle' as const }
  }
  const verticalAlign = atEnd
    ? inside ? direction > 0 ? 'bottom' : 'top' : direction > 0 ? 'top' : 'bottom'
    : inside ? direction > 0 ? 'top' : 'bottom' : direction > 0 ? 'bottom' : 'top'
  return { inside, x: category, y: coordinate, align: 'center' as const, verticalAlign: verticalAlign as 'top' | 'bottom' }
}

export const barSeriesGap = (value: number | undefined) => Math.max(0, value ?? 30)

export const barSeriesGeometry = (band: number, config: Pick<ChartConfig, 'barWidth' | 'barSeriesGap'>, seriesCount: number, seriesIndex: number, stacked: boolean, widthScale = 100) => {
  const groupWidth = band * Math.max(.1, Math.min(1, (config.barWidth ?? 68) / 100))
  const count = stacked ? 1 : Math.max(1, seriesCount)
  const gapRatio = barSeriesGap(config.barSeriesGap) / 100
  const width = groupWidth / Math.max(.1, count + Math.max(0, count - 1) * gapRatio)
  const offset = stacked ? 0 : -groupWidth / 2 + width / 2 + seriesIndex * width * (1 + gapRatio)
  return { groupWidth, width: width * Math.max(.1, Math.min(2, Number.isFinite(widthScale) ? widthScale / 100 : 1)), offset }
}

export const denseValueLabelStride = (
  horizontal: boolean,
  band: number,
  textWidth: number,
  textHeight: number,
  hideOverlap: boolean,
) => hideOverlap
  ? Math.max(1, Math.ceil(((horizontal ? textHeight : textWidth) * 1.25 + 8) / Math.max(1, band)))
  : 1

export const showDenseValueLabel = (dataIndex: number, itemCount: number, stride: number) =>
  stride <= 1 || dataIndex > 0 && (itemCount - 1 - dataIndex) % stride === 0

export const valueLabelBoxPlacement = ({
  horizontal, configured, absorption, baseline, value, category, width, height, padding, insidePosition, outsidePosition,
}: {
  horizontal: boolean
  configured: NonNullable<ChartConfig['valueLabelPosition']>
  absorption: boolean
  baseline: number
  value: number
  category: number
  width: number
  height: number
  padding: number
  insidePosition: NonNullable<ChartConfig['barValueLabelInsidePosition']>
  outsidePosition: NonNullable<ChartConfig['barValueLabelOutsidePosition']>
}) => {
  if (absorption) {
    const placement = absorbedBarLabelPlacement(horizontal, baseline, value, category, width, height, padding, insidePosition, outsidePosition)
    return {
      x: placement.x - (placement.align === 'center' ? width / 2 : placement.align === 'right' ? width : 0),
      y: placement.y - (placement.verticalAlign === 'middle' ? height / 2 : placement.verticalAlign === 'bottom' ? height : 0),
    }
  }
  const inside = configured.startsWith('inside-')
  let x = category - width / 2, y = value - height - 3
  if (configured === 'auto' && value > baseline) y = value + 3
  if (horizontal) {
    x = value + 3
    if (configured === 'auto' && value < baseline) x = value - width - 3
    y = category - height / 2
    if (inside) x = configured === 'inside-center' ? (baseline + value) / 2 - width / 2 : configured === 'inside-bottom' ? baseline + (value >= baseline ? 3 : -width - 3) : value + (value >= baseline ? -width - 3 : 3)
    else if (configured === 'bottom') x = baseline + (value >= baseline ? -width - 3 : 3)
  } else if (inside) {
    y = configured === 'inside-center' ? (baseline + value) / 2 - height / 2 : configured === 'inside-bottom' ? baseline + (value <= baseline ? -height - 3 : 3) : value + (value <= baseline ? 3 : -height - 3)
  } else if (configured === 'bottom') y = baseline + (value <= baseline ? 3 : -height - 3)
  return { x, y }
}
