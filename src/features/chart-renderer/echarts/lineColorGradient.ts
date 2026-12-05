import { gradientColor, segmentColorStops, type ColorAnchor } from '../../../core/colorEncoding'
import type { LineSeriesScene } from '../../../entities/chart/model/ChartScene'
import { categoryAxisFraction } from '../../chart-layout/axisLayout'
import type { ResolvedCartesianPointRenderModel } from './renderLineAreaScene'

export function lineColorGradient(scene: ResolvedCartesianPointRenderModel, series: LineSeriesScene) {
  const scale = scene.plot.colorGradient
  if (!scale || !series.colorChannel) return undefined
  const { anchors, hard, missingColor, mode } = scale
  const { x, y, width, height } = scene.geometry.plot
  const vertical = series.colorChannel === 'y'
  let stops: ColorAnchor[]
  if (vertical) {
    const { min, max } = scene.plot.valueDomain
    const logarithmic = scene.compatibilityConfig.yAxisScaleType === 'log'
    const inside = mode && mode !== 'linear'
      ? segmentColorStops(min, max, scale).slice(1, -1).map(({ value, color }) => ({ value: min + (max - min) * value, color }))
      : anchors.filter((anchor) => anchor.value > min && anchor.value <= max)
    // A log axis needs extra samples to keep the gradient linear in the data values.
    const samples = logarithmic && !hard ? Array.from({ length: 31 }, (_, index) => {
      const value = min * (max / min) ** ((index + 1) / 32)
      return { value, color: gradientColor(anchors, value, 'before', mode) }
    }) : []
    const colors = [{ value: min, color: gradientColor(anchors, min, 'after', mode) }, ...inside, ...samples, { value: max, color: gradientColor(anchors, max, 'after', mode) }]
    if (samples.length) colors.sort((a, b) => a.value - b.value)
    stops = colors.map(({ value, color }) => ({
      value: logarithmic ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min),
      color,
    }))
  } else {
    const { categories, categoryAxis, categoryPlacement } = scene.plot
    const samples = series.points.flatMap((point, index) => !point.absent && point.value != null
      ? [{ offset: categoryAxisFraction(categories, categoryAxis, index, categoryPlacement), value: point.colorValue, color: point.displayColor ?? missingColor }]
      : [])
    if (samples.length < 2) return samples[0]?.color ?? missingColor
    if (categoryAxis.timeScale && scene.compatibilityConfig.categoryOrder?.length) samples.sort((a, b) => a.offset - b.offset)
    stops = samples.slice(1).flatMap((sample, index) => {
      const previous = samples[index]
      const segment = segmentColorStops(previous.value ?? null, sample.value ?? null, scale)
      return segment.slice(index === 0 || hard ? 0 : 1).map(({ value, color }) => ({
        value: previous.offset + (sample.offset - previous.offset) * value, color,
      }))
    })
    // Interpolate the color where a date range clips an edge between observations.
    stops = [{ value: 0, color: gradientColor(stops, 0, 'after') }, ...stops.filter((stop) => stop.value > 0 && stop.value < 1), { value: 1, color: gradientColor(stops, 1) }]
  }
  const bottomUp = vertical && !scene.plot.valueAxisInverse
  return {
    type: 'linear' as const, global: true,
    x, y: bottomUp ? y + height : y,
    x2: vertical ? x : x + width, y2: vertical && !bottomUp ? y + height : y,
    colorStops: stops.map(({ value, color }) => ({ offset: value, color })),
  }
}
