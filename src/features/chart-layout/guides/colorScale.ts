import type { ChartConfig } from '../../../core/types'
import { measureTextWidth, wrapMeasuredText } from '../../../core/textMetrics'
import type { Rect } from '../geometry'
import type { LayoutReservation } from '../reservations'
import type { GuideSpec } from './types'
import { compositionSpacing } from '../spacing'

export type ColorScaleGuide = Extract<GuideSpec, { kind: 'color-scale' }>
export interface ColorScaleTick { x: number; y: number; value: number; label: string; align: 'left' | 'center' | 'right'; verticalAlign: 'top' | 'middle' | 'bottom' }
export interface ColorScaleGeometry { bar: Rect; ticks: ColorScaleTick[]; missing?: { bar: Rect; label: ColorScaleTick } }
const verticalScale = (guide: ColorScaleGuide) => guide.position === 'left' || guide.position === 'right'
const labelGap = 8
export const colorScaleTickOverhang = 3
const tickOverhang = (guide: ColorScaleGuide) => guide.intervalLabels || !guide.ticks?.length ? 0 : colorScaleTickOverhang
const labelLines = (label: string) => label.split('\n')

export const colorScaleLength = { min: 10, max: 100, defaultValue: 75 }
export const colorScaleThickness = { min: 2, max: 48, defaultValue: 12 }

function scaleDimension(value: number | undefined, limits: typeof colorScaleLength) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(limits.max, Math.max(limits.min, value)) : limits.defaultValue
}

function horizontalScaleSize(guide: ColorScaleGuide, style: ChartConfig['legendText'], availableWidth: number, fraction: number) {
  const tickPadding = Math.max(0, ...(guide.ticks ?? []).flatMap(({ label }) =>
    label.split('\n').map((line) => measureTextWidth(line, style.size, style.fontFamily, style.weight) / 2),
  ))
  const width = availableWidth * fraction
  if (!guide.missing) return { width: Math.min(width, Math.max(1, availableWidth - 2 * tickPadding)), tickPadding: 0, missingWidth: 0, missingGap: 0 }
  const missingWidth = Math.max(50, measureTextWidth(guide.missing.label, style.size, style.fontFamily, style.weight))
  const missingGap = tickPadding + Math.max(16, style.size)
  return { width: Math.min(width, Math.max(1, availableWidth - tickPadding - missingWidth - missingGap)), tickPadding, missingWidth, missingGap }
}

const intervalLabelWidth = (guide: ColorScaleGuide, scaleWidth: number) => Math.max(30, scaleWidth / Math.max(1, guide.segments?.length ?? guide.stops?.length ?? 1) - 6)

export function colorScaleReservation(guide: ColorScaleGuide, config: ChartConfig, availableWidth: number): LayoutReservation | undefined {
  if (!guide.visible) return undefined
  const style = guide.style ?? config.legendText, vertical = verticalScale(guide)
  const thickness = scaleDimension(config.colorScaleThickness, colorScaleThickness)
  const labels = (guide.ticks ?? []).map((tick) => tick.label)
  const missingLines = guide.missing ? labelLines(guide.missing.label) : []
  const labelWidth = Math.max(0, ...[...labels.flatMap(labelLines), ...missingLines].map((label) => measureTextWidth(label, style.size, style.fontFamily, style.weight)))
  const lineHeight = Math.round(style.size * style.lineHeight / 100)
  let rows = Math.max(0, missingLines.length, ...labels.map((label) => labelLines(label).length))
  if (guide.intervalLabels && !vertical) {
    const fraction = scaleDimension(config.colorScaleLengthPercent, colorScaleLength) / 100
    const labelWidth = intervalLabelWidth(guide, horizontalScaleSize(guide, style, availableWidth, fraction).width)
    rows = Math.max(missingLines.length, ...(guide.ticks ?? []).map(({ label }) =>
      wrapMeasuredText(label, style.size, labelWidth, style.fontFamily, style.weight, false).text.split('\n').length,
    ))
  }
  const labelSize = vertical ? labelWidth : lineHeight * rows
  const size = thickness + tickOverhang(guide) + (labelSize ? labelGap + labelSize : tickOverhang(guide))
  return { id: `guide:${guide.id}`, side: guide.position, size: Math.ceil(size), gap: compositionSpacing(config).legendPlot, mode: 'outside', priority: 40 }
}

export function layoutColorScale(guide: ColorScaleGuide, plot: Rect, rail: Rect, config: ChartConfig): ColorScaleGeometry {
  const vertical = verticalScale(guide), style = guide.style ?? config.legendText
  const thickness = scaleDimension(config.colorScaleThickness, colorScaleThickness)
  const fraction = scaleDimension(config.colorScaleLengthPercent, colorScaleLength) / 100
  const { width: horizontalWidth, tickPadding, missingWidth, missingGap } = horizontalScaleSize(guide, style, plot.width, fraction)
  const extraWidth = missingWidth + missingGap
  const extraHeight = vertical && guide.missing ? Math.round(style.size * style.lineHeight / 100) + thickness + 24 : 0
  const verticalHeight = Math.max(1, Math.min(plot.height * fraction, plot.height - extraHeight))
  const overhang = tickOverhang(guide)
  const bar: Rect = vertical
    ? { x: guide.position === 'left' ? rail.x + overhang : rail.x + rail.width - thickness - overhang, y: plot.y + (plot.height - verticalHeight - extraHeight) / 2, width: thickness, height: verticalHeight }
    : { x: plot.x + (plot.width - horizontalWidth - extraWidth + tickPadding) / 2, y: guide.position === 'top' ? rail.y + rail.height - thickness - overhang : rail.y + overhang, width: horizontalWidth, height: thickness }
  const ticks: ColorScaleTick[] = (guide.ticks ?? []).map((tick) => {
    const label = guide.intervalLabels && !vertical ? wrapMeasuredText(tick.label, style.size, intervalLabelWidth(guide, horizontalWidth), style.fontFamily, style.weight, false).text : tick.label
    return vertical ? { x: guide.position === 'left' ? bar.x + bar.width + labelGap : bar.x - labelGap, y: bar.y + bar.height * (1 - tick.offset), value: tick.value, label, align: guide.position === 'left' ? 'left' : 'right', verticalAlign: 'middle' } : { x: bar.x + bar.width * tick.offset, y: guide.position === 'top' ? bar.y - labelGap : bar.y + bar.height + labelGap, value: tick.value, label, align: 'center', verticalAlign: guide.position === 'top' ? 'bottom' : 'top' }
  })
  const result: ColorScaleGeometry = { bar, ticks }
  if (guide.missing) {
    const sample: Rect = vertical ? { x: bar.x, y: bar.y + bar.height + 24, width: thickness, height: thickness } : { x: bar.x + bar.width + missingGap + (missingWidth - 32) / 2, y: bar.y, width: 32, height: thickness }
    result.missing = { bar: sample, label: { x: vertical ? guide.position === 'left' ? sample.x + sample.width + 8 : sample.x - 8 : sample.x + sample.width / 2, y: vertical ? sample.y + sample.height / 2 : guide.position === 'top' ? sample.y - 8 : sample.y + sample.height + 8, value: 0, label: guide.missing.label, align: vertical ? guide.position === 'left' ? 'left' : 'right' : 'center', verticalAlign: vertical ? 'middle' : guide.position === 'top' ? 'bottom' : 'top' } }
  }
  return result
}
