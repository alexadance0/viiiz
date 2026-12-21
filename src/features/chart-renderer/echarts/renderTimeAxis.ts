import type { ChartConfig, ChartTextStyle } from '../../../core/types'
import type { AxisSpec } from '../../chart-layout/axisLayout'
import { measureTextWidth } from '../../../core/textMetrics'
import type { Rect } from '../../chart-layout/geometry'
import { horizontalCategoryLabelPlacement, reservedAxisLabelGap, verticalAxisLabelPlacement } from '../../chart-layout/axisLabelPlacement'

const textStyle = (style: ChartTextStyle) => ({ color: style.color, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', lineHeight: Math.round(style.size * style.lineHeight / 100) })

export function renderTimeAxis(axis: AxisSpec, config: ChartConfig, plot: Rect, rail?: Rect) {
  const { min: start, max: end, ticks } = axis.timeScale!
  const left = axis.pointInsetStart ?? axis.pointInset ?? 0, right = axis.pointInsetEnd ?? axis.pointInset ?? 0
  const span = (end - start) / (1 - left - right)
  const min = start === end ? start - 43200000 : start - span * left, max = start === end ? end + 43200000 : end + span * right
  const side = axis.placement.kind === 'side' ? axis.placement.side : axis.orientation === 'horizontal' ? config.xAxisPosition : config.yAxisPosition
  const values = ticks.map((tick) => tick.value), labels = new Map(ticks.map((tick) => [tick.value, tick.label]))
  const lineStyle = { color: config.axisLineColor, width: config.axisLineWidth, type: config.axisLineType }
  const rotation = axis.labels.rotation ?? (typeof config.xAxisLabelRotate === 'number' ? config.xAxisLabelRotate : 0)
  const labelStyle = axis.labels.style
  const halfWidth = (label: string) => Math.max(...label.split('\n').map((line) => measureTextWidth(line, labelStyle.size, labelStyle.fontFamily, labelStyle.weight))) / 2
  const position = (value: number) => plot.x + (value - min) / Math.max(1, max - min) * plot.width
  const first = ticks[0], last = ticks.at(-1)
  const insetEdges = axis.orientation === 'horizontal' && rotation === 0 && !config.centerXAxisLabels
    ? { ...(first && position(first.value) < halfWidth(first.label) ? { alignMinLabel: 'left' as const } : {}),
        ...(last && config.canvasWidth != null && position(last.value) + halfWidth(last.label) > config.canvasWidth ? { alignMaxLabel: 'right' as const } : {}) }
    : {}
  const nameGap = (axis.ticks.visible ? axis.ticks.length : 0) + (axis.labels.visible ? axis.labels.gap + axis.labels.size : 0) + (axis.title?.gap ?? 0)
  return {
    type: 'time', min, max: min === max ? max + 86400000 : max, boundaryGap: false, position: side, triggerEvent: true,
    inverse: axis.orientation === 'vertical' ? config.categoryAxisInverse ?? true : false,
    name: axis.orientation === 'vertical' ? '' : axis.title?.visible ? axis.title.text : '', nameLocation: 'middle', nameGap, nameTextStyle: axis.title ? textStyle(axis.title.style) : undefined,
    axisLine: { show: axis.line.visible, onZero: false, lineStyle },
    axisTick: { show: axis.ticks.visible, customValues: values, length: axis.ticks.length, lineStyle },
    axisLabel: { show: axis.labels.visible, customValues: values, formatter: (value: number) => labels.get(value) ?? '', hideOverlap: true, margin: axis.labels.gap, rotate: rotation, ...textStyle(axis.labels.style), ...insetEdges, ...(axis.orientation === 'horizontal' ? horizontalCategoryLabelPlacement(side as 'top' | 'bottom', rotation) : verticalAxisLabelPlacement(side as 'left' | 'right', axis.labels.size, reservedAxisLabelGap(axis, plot, rail), axis.ticks.visible ? axis.ticks.length : 0, config.categoryAxisLabelAlignment)) },
    splitLine: { show: axis.orientation === 'horizontal' ? config.showVerticalGrid : config.showHorizontalGrid, lineStyle: { color: config.gridColor, width: config.gridWidth, type: config.gridType } },
  }
}
