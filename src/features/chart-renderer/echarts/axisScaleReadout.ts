import type { ECharts } from 'echarts'
import { usesHorizontalAxes } from '../../../core/chartKinds'
import type { CalendarAxis } from '../../../core/chartDateAxis'
import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'

type Axis = 'x' | 'y'
type AxisDomain = {
  min: number
  max: number
  date?: boolean
  step?: number
  calendarStep?: CalendarAxis['step']
  logarithmic?: boolean
}

export type AxisScaleReadout = Partial<Record<Axis, AxisDomain>>

type RenderedAxis = {
  option: { interval?: number }
  axis: { scale: {
    type: string
    getExtent(): [number, number]
    getTicks(options?: { expandToNicedExtent: boolean }): Array<{ value: number }>
  } }
}

export function readAxisScales(chart: ECharts, scene: ResolvedScene): AxisScaleReadout {
  const { plot, compatibilityConfig: config } = scene
  const model = (chart as unknown as { getModel(): { getComponent(axis: 'xAxis' | 'yAxis'): RenderedAxis | undefined } }).getModel()
  const swapped = usesHorizontalAxes(config)

  const read = (axis: Axis): AxisDomain | undefined => {
    const component = model.getComponent(axis === 'x' ? 'xAxis' : 'yAxis')
    if (!component) return
    const scale = component.axis?.scale
    if (!scale) return
    if (scale.type === 'ordinal') return
    const [min, max] = scale.getExtent()
    if (!Number.isFinite(min) || !Number.isFinite(max)) return
    if (scale.type === 'time') return { min, max, date: true }
    const logarithmic = scale.type === 'log'
    const ticks = component.option.interval == null ? scale.getTicks({ expandToNicedExtent: true }) : []
    const step = component.option.interval ?? (ticks.length > 1 ? logarithmic ? ticks[1].value / ticks[0].value : ticks[1].value - ticks[0].value : undefined)
    return { min, max, logarithmic, step: step != null && Number.isFinite(step) && step > 0 ? step : undefined }
  }

  const y = read(swapped ? 'x' : 'y')
  const calendar = plot.kind === 'xy' ? plot.xAxis.timeScale : 'categoryAxis' in plot ? plot.categoryAxis.timeScale : undefined
  if (calendar) return { x: { min: calendar.min, max: calendar.max, date: true, calendarStep: calendar.step }, y }

  const categoryValues = plot.kind === 'slope' ? plot.positions : 'categories' in plot ? plot.categories : undefined
  if (!categoryValues) return { x: read(swapped ? 'y' : 'x'), y }
  // Some category axes use a continuous renderer scale to add visual edge padding.
  // Its coordinates are ordinal indices, so show the actual category values.
  let min = Infinity, max = -Infinity, date = false
  for (const { value } of categoryValues) {
    if (value instanceof Date) date = true
    if (!(value instanceof Date) && typeof value !== 'number') continue
    if (!Number.isFinite(+value)) continue
    min = Math.min(min, +value)
    max = Math.max(max, +value)
  }
  return { x: Number.isFinite(min) ? { min, max, date } : undefined, y }
}
