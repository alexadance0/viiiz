import type { ECharts } from 'echarts'
import { dateValue, orderedBounds } from '../../../core/chartScale'
import type { ChartConfig } from '../../../core/types'

// ECharts owns the line's clipping path; keeping its original points preserves spline tangents.
export function clipDateSpline(instance: ECharts, config: ChartConfig) {
  const [min, max] = orderedBounds(dateValue(config.xAxisMin), dateValue(config.xAxisMax))
  if (min == null && max == null) return
  const chart = instance as unknown as {
    getModel(): { eachSeries(callback: (model: { subType: string; get(key: string): unknown }) => void): void }
    getViewOfSeriesModel(model: unknown): { _lineGroup?: { getClipPath(): { shape: { x: number; width: number }; stopAnimation(): void; setShape(shape: { x: number; width: number }): void } | null } } | undefined
  }
  chart.getModel().eachSeries((series) => {
    if (series.subType !== 'line' || !series.get('smooth')) return
    const path = chart.getViewOfSeriesModel(series)?._lineGroup?.getClipPath()
    if (!path) return
    path.stopAnimation()
    const left = min == null ? path.shape.x : Number(instance.convertToPixel({ xAxisIndex: 0 }, min))
    const right = max == null ? path.shape.x + path.shape.width : Number(instance.convertToPixel({ xAxisIndex: 0 }, max))
    const x = Math.min(left, right), width = Math.abs(right - left)
    if (Number.isFinite(x) && Number.isFinite(width) && (Math.abs(path.shape.x - x) > .001 || Math.abs(path.shape.width - width) > .001)) path.setShape({ x, width })
  })
}
