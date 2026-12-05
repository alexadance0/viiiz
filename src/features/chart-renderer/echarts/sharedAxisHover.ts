import type { ECharts } from 'echarts/core'
import { chartDataValueKey } from '../../../core/chartData'
import { usesHorizontalAxes } from '../../../core/chartKinds'
import type { DataValue } from '../../../core/types'
import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'

export type SharedXHover = { group: string; value: string | number; date?: number }

export function sharedHoverAxis(scene: ResolvedScene, instance: ECharts, axisType: unknown) {
  const config = scene.compatibilityConfig
  const plot = scene.plot.kind === 'dual-axis'
    ? (scene.plot.layers.find((layer) => layer.plot.kind === 'bar') ?? scene.plot.layers[0]).plot
    : scene.plot
  const bounds = scene.geometry.plot, finder = { xAxisIndex: 0 }
  if (!axisType || bounds.width <= 0 || bounds.height <= 0 || config.kind === 'calendar-heatmap') return
  if (plot.kind === 'xy' || plot.kind === 'distribution' && plot.variant === 'histogram' && plot.orientation === 'horizontal') {
    const group = plot.kind === 'xy' ? `xy:${plot.xScale.type === 'time' ? 'date' : 'number'}` : 'histogram:horizontal'
    return {
      at: (x: number): SharedXHover => ({ group, value: Number(instance.convertFromPixel(finder, x)) }),
      pixel: (hover: SharedXHover) => hover.group === group && typeof hover.value === 'number' ? Number(instance.convertToPixel(finder, hover.value)) : undefined,
    }
  }
  if (usesHorizontalAxes(config) || plot.kind === 'butterfly') return
  const categories: Array<{ value: DataValue; coordinate: string; span?: { start: number; end: number } }> = plot.kind === 'slope' ? plot.positions : 'categories' in plot ? plot.categories : []
  const group = `category:${config.xField}`
  const points = categories.flatMap((category, index) => {
    const coordinate = category.span ? (category.span.start + category.span.end) / 2
      : axisType === 'category' ? category.coordinate : 'categoryAxis' in plot && plot.categoryAxis.pointInset && !plot.categoryAxis.timeScale ? index : Number(category.value)
    const pixel = Number(instance.convertToPixel(finder, coordinate))
    return Number.isFinite(pixel) && pixel >= bounds.x - 1 && pixel <= bounds.x + bounds.width + 1
      ? [{ pixel, value: chartDataValueKey(category.value), date: category.value instanceof Date ? Number(category.value) : undefined }] : []
  }).sort((a, b) => a.pixel - b.pixel)
  if (!points.length) return
  const pixels = new Map(points.map(({ pixel, value }) => [value, pixel]))
  return {
    at(x: number): SharedXHover {
      let left = 0, right = points.length - 1
      while (left < right) {
        const middle = Math.floor((left + right) / 2)
        if (x > (points[middle].pixel + points[middle + 1].pixel) / 2) left = middle + 1
        else right = middle
      }
      return { group, value: points[left].value, date: points[left].date }
    },
    pixel(hover: SharedXHover) {
      if (hover.group !== group || typeof hover.value !== 'string') return
      return pixels.get(hover.value) ?? (axisType === 'time' && hover.date != null ? Number(instance.convertToPixel(finder, hover.date)) : undefined)
    },
  }
}
