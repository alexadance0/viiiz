import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { hasPartialTickInterval, numericTicks } from '../../chart-layout/axisTicks'

type Grid = { left?: number; right?: number; top?: number; bottom?: number; width?: number; height?: number }
type Axis = {
  type?: string; min?: number; max?: number; interval?: number; gridIndex?: number; position?: string; offset?: number
  axisTick?: { gridLabelGutter?: number; customValues?: number[] | null }
  axisLabel?: { customValues?: number[] | null }
  axisLine?: { show?: boolean; onZero?: boolean; symbol?: unknown; lineStyle?: { color?: string; width?: number; type?: string; opacity?: number } }
}

function alignNumericAxisTicks(axis: Axis) {
  const { min, max, interval } = axis
  if (axis.type !== 'value' || min == null || max == null || !Number.isFinite(min) || !Number.isFinite(max)) return
  if (axis.axisTick?.customValues || axis.axisLabel?.customValues) return
  // Match the native scale's limit instead of truncating a dense grid partway across the plot.
  const limit = 3_000
  const values = interval && (max - min) / interval < limit && hasPartialTickInterval(min, max, interval)
    ? numericTicks(min, max, interval, limit) : null
  // ECharts uses axisTick.customValues for split lines too. Keep one list for lines, ticks and labels.
  axis.axisTick = { ...axis.axisTick, customValues: values }
  axis.axisLabel = { ...axis.axisLabel, customValues: values }
}

export function renderAxisRules(option: Record<string, unknown>, scene: ResolvedScene) {
  if (!option.grid) return
  const grids = (Array.isArray(option.grid) ? option.grid : [option.grid]) as Grid[]
  const canvas = scene.geometry.canvas
  const yAxes = (Array.isArray(option.yAxis) ? option.yAxis : [option.yAxis]) as Array<Axis | undefined>
  const rules = []
  for (const channel of ['x', 'y'] as const) {
    const axes = option[`${channel}Axis`]
    for (const [index, axis] of ((Array.isArray(axes) ? axes : [axes]) as Array<Axis | undefined>).entries()) {
      if (!axis) continue
      alignNumericAxisTicks(axis)
      if (!axis.axisLine?.show || axis.axisLine.onZero === true || axis.axisLine.symbol) continue
      const grid = grids[axis.gridIndex ?? 0]
      if (!grid) continue
      const horizontal = channel === 'x'
      const left = grid.left ?? 0, top = grid.top ?? 0
      const width = grid.width ?? canvas.width - left - (grid.right ?? 0)
      const height = grid.height ?? canvas.height - top - (grid.bottom ?? 0)
      const near = horizontal ? axis.position === 'top' : axis.position !== 'right'
      const fixed = (horizontal ? near ? top : top + height : near ? left : left + width) + (near ? -1 : 1) * (axis.offset ?? 0)
      const gutterAxes = yAxes.filter((other) => other && (other.gridIndex ?? 0) === (axis.gridIndex ?? 0))
      const leftGutter = Math.max(0, ...gutterAxes.filter((other) => other!.position !== 'right').map((other) => other!.axisTick?.gridLabelGutter ?? 0))
      const rightGutter = Math.max(0, ...gutterAxes.filter((other) => other!.position === 'right').map((other) => other!.axisTick?.gridLabelGutter ?? 0))
      const start = horizontal ? left - leftGutter : top
      const end = horizontal ? left + width + rightGutter : top + height
      const style = axis.axisLine.lineStyle ?? {}
      // One continuous axis includes the same label rails as the grid.
      axis.axisLine = { ...axis.axisLine, lineStyle: { ...style, opacity: 0 } }
      rules.push({ id: `axis-rule:${channel}:${index}`, type: 'line', silent: true, subPixelOptimize: true, z: scene.document.chart.kind === 'waterfall' ? 45 : 1,
        shape: horizontal ? { x1: start, y1: fixed, x2: end, y2: fixed } : { x1: fixed, y1: start, x2: fixed, y2: end },
        style: { stroke: style.color ?? '#55515e', lineWidth: style.width ?? 1, opacity: style.opacity ?? 1, lineDash: style.type === 'dashed' ? [6, 4] : style.type === 'dotted' ? [2, 3] : undefined },
      })
    }
  }
  if (rules.length) option.graphic = [...(Array.isArray(option.graphic) ? option.graphic : option.graphic ? [option.graphic] : []), ...rules]
}
