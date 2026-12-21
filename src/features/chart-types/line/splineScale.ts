import { ECPolyline } from 'echarts/lib/chart/line/poly.js'
import { missingCalendarPeriod } from '../../../core/chartDateAxis'
import { niceNumericScale, orderedBounds } from '../../../core/chartScale'
import type { NativeLineChartScene, ResolvedSceneGeometry } from '../../../entities/chart/model/ChartScene'

type LineLayout = NativeLineChartScene & { geometry: ResolvedSceneGeometry }

export function splineValueDomain(scene: LineLayout) {
  const { plot, compatibilityConfig: config } = scene
  const axis = plot.dateAxis
  if (!axis || config.kind !== 'spline' || !config.xAxisMin && !config.xAxisMax || config.yAxisMin != null && config.yAxisMax != null) return undefined
  const bounds = scene.geometry.plot, domain = plot.valueDomain
  const logarithmic = config.yAxisScaleType === 'log'
  const transform = (value: number) => logarithmic ? Math.log10(value) : value
  const min = transform(domain.min), max = transform(domain.max)
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return undefined
  const axisX = (time: number) => {
    const start = plot.categoryAxis.pointInsetStart ?? plot.categoryAxis.pointInset ?? 0, end = plot.categoryAxis.pointInsetEnd ?? plot.categoryAxis.pointInset ?? 0
    return bounds.x + bounds.width * (axis.min === axis.max ? .5 + (time - axis.min) / 86400000 : start + (1 - start - end) * (time - axis.min) / (axis.max - axis.min))
  }
  const values: number[] = []
  for (const series of plot.series) {
    const entries = series.points.flatMap((point, index) => point.absent ? [] : [{ point, index }])
    const coordinates: number[] = []
    entries.forEach(({ point }, position) => {
      const previous = entries[position - 1]
      if (previous && series.missing === 'gap') {
        const gap = missingCalendarPeriod(previous.point.category, point.category, series.frequency ?? axis.frequency)
        if (gap) coordinates.push(axisX(+gap), NaN)
      }
      const x = axisX(+(point.category as Date))
      const value = point.value == null ? NaN : transform(point.value)
      const y = Number.isFinite(value) ? bounds.y + bounds.height * (1 - (value - min) / (max - min)) : NaN
      coordinates.push(x, y)
      if (point.category instanceof Date && +point.category >= axis.min && +point.category <= axis.max && point.value != null && Number.isFinite(value)) values.push(point.value)
    })
    if (series.interpolation === 'spline') {
      const curve = new ECPolyline({ shape: { points: new Float32Array(coordinates), smooth: .45, connectNulls: series.missing === 'connect' } })
      for (const edge of [axis.min, axis.max]) {
        const x = axisX(edge)
        const point = curve.getPointOn(x, 'x')
        if (point && Number.isFinite(point[1])) {
          const value = min + (1 - (point[1] - bounds.y) / bounds.height) * (max - min)
          values.push(logarithmic ? 10 ** value : value)
        }
      }
    } else {
      const valid = entries.filter(({ point }) => point.value != null && Number.isFinite(point.value))
      for (let i = 1; i < valid.length; i++) {
        const a = valid[i - 1], b = valid[i]
        if (!(a.point.category instanceof Date) || !(b.point.category instanceof Date) || +a.point.category >= +b.point.category) continue
        if (series.missing !== 'connect' && (entries.slice(entries.indexOf(a) + 1, entries.indexOf(b)).some(({ point }) => point.value == null) || missingCalendarPeriod(a.point.category, b.point.category, series.frequency ?? axis.frequency))) continue
        for (const edge of [axis.min, axis.max]) if (edge > +a.point.category && edge < +b.point.category) values.push(series.interpolation === 'step-start' ? b.point.value! : series.interpolation === 'step-end' ? a.point.value! : a.point.value! + (b.point.value! - a.point.value!) * (edge - +a.point.category) / (+b.point.category - +a.point.category))
      }
    }
  }
  const automatic = niceNumericScale(values)
  const positive = values.filter((value) => value > 0)
  const logMin = 10 ** Math.floor(Math.log10(positive.length ? Math.min(...positive) : 1))
  const logMax = 10 ** Math.ceil(Math.log10(positive.length ? Math.max(...positive) : 10))
  const [manualMin, manualMax] = orderedBounds(config.yAxisMin, config.yAxisMax)
  return logarithmic
    ? { min: manualMin != null && manualMin > 0 ? manualMin : logMin, max: manualMax != null && manualMax > (manualMin != null && manualMin > 0 ? manualMin : logMin) ? manualMax : Math.max(logMin * 10, logMax), step: config.yAxisStep ?? automatic.step }
    : { min: manualMin ?? automatic.min, max: manualMax ?? automatic.max, step: config.yAxisStep ?? automatic.step }
}
