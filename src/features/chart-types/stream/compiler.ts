import type { ChartConfig, DataTable } from '../../../core/types'
import { prepareVisibleChartData, niceNumericScale, orderedBounds } from '../../../core/chartScale'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import type { NativeAreaChartScene } from '../../../entities/chart/model/ChartScene'
import { compileNativeAreaScene } from '../area/compiler'
import { missingCalendarPeriod } from '../../../core/chartDateAxis'
import { streamBoundaryTangents } from '../../chart-renderer/echarts/streamCurve'

export function validateStreamMapping(table: DataTable, config: ChartConfig) {
  const fields = config.yFields.length ? config.yFields : [config.yField]
  const errors: Array<{ field: string; message: string }> = []
  if (table.rows.some((row) => fields.some((field) => row[field] != null && row[field] !== '' && (typeof row[field] !== 'number' || !Number.isFinite(row[field]) || Number(row[field]) < 0)))) errors.push({ field: 'yField', message: 'Stream Graph требует конечных неотрицательных значений.' })
  const prepared = prepareVisibleChartData(table, config)
  if (prepared.categories.length < 2) errors.push({ field: 'xField', message: 'Для Stream Graph нужны минимум две позиции по оси X.' })
  if (prepared.categories.some((_, index) => !Number.isFinite(prepared.series.reduce((sum, series) => sum + (series.data[index] ?? 0), 0)))) errors.push({ field: 'yField', message: 'Сумма потоков слишком велика. Уменьшите единицы измерения.' })
  return { ok: !errors.length, errors }
}

export function compileStreamScene(table: DataTable, config: ChartConfig): NativeAreaChartScene {
  const validation = validateStreamMapping(table, config)
  if (!validation.ok) throw new Error(validation.errors[0].message)
  const scene = compileNativeAreaScene(table, { ...config, kind: 'stacked-area', yAxisScaleType: 'linear' })
  let series = scene.plot.series
  if ((config.streamOrder ?? 'inside-out') === 'inside-out' && !config.seriesOrder?.length) {
    const ranked = series.map((item, index) => ({ index, peak: item.points.reduce((peak, point, i, points) => (point.value ?? 0) > (points[peak]?.value ?? 0) ? i : peak, 0), total: item.points.reduce((sum, point) => sum + (point.value ?? 0), 0) })).sort((a, b) => a.peak - b.peak)
    const lower: number[] = [], upper: number[] = []
    let lowerTotal = 0, upperTotal = 0
    for (const item of ranked) {
      if (lowerTotal < upperTotal) { lower.push(item.index); lowerTotal += item.total }
      else { upper.push(item.index); upperTotal += item.total }
    }
    series = [...lower.reverse(), ...upper].map((index) => series[index])
  }
  const values = series.map((item) => item.points.map((point) => point.value ?? 0))
  const totals = scene.plot.categories.map((_, index) => values.reduce((sum, item) => sum + item[index], 0))
  const baseline = totals.map((total) => -total / 2)
  if ((config.streamBaseline ?? 'centered') === 'wiggle') {
    // Weighted slope offset, as in d3-shape's stackOffsetWiggle; one pass per column.
    baseline[0] = 0
    for (let column = 1; column < totals.length; column++) {
      let lowerSlope = 0, weightedSlope = 0
      for (const layer of values) {
        const slope = layer[column] - layer[column - 1]
        weightedSlope += (lowerSlope + slope / 2) * (totals[column] ? layer[column] / totals[column] : 0)
        lowerSlope += slope
      }
      baseline[column] = baseline[column - 1] - weightedSlope
    }
    const center = (Math.min(...baseline) + Math.max(...baseline.map((value, index) => value + totals[index]))) / 2
    for (let column = 0; column < baseline.length; column++) baseline[column] -= center
  }
  const accumulated = [...baseline]
  series = series.map((item, index) => ({ ...item, streamBands: values[index].map((value, column) => {
    const lower = accumulated[column]
    accumulated[column] += value
    return { lower, upper: accumulated[column] }
  }) }))
  const axis = scene.plot.dateAxis
  let scaleValues = [...baseline, ...accumulated]
  if (axis && (config.xAxisMin || config.xAxisMax)) {
    scaleValues = []
    const cache = new Map<string, ReturnType<typeof streamBoundaryTangents>>()
    for (const [layerIndex, item] of series.entries()) {
      const runs: number[][] = []
      for (const [index, point] of item.points.entries()) {
        if (point.value == null) continue
        const previous = runs.at(-1)?.at(-1)
        if (previous == null || item.missing !== 'connect' && index !== previous + 1 || item.missing === 'gap' && missingCalendarPeriod(scene.plot.categories[previous]?.value, scene.plot.categories[index]?.value, axis.frequency)) runs.push([index])
        else runs.at(-1)!.push(index)
        const date = scene.plot.categories[index]?.value
        if (date instanceof Date && +date >= axis.min && +date <= axis.max) scaleValues.push(item.streamBands![index].lower, item.streamBands![index].upper)
      }
      for (const run of runs) {
        if (run.length < 2) continue
        const x = run.map((index) => Number(scene.plot.categories[index].value)), key = run.join(',')
        if (!cache.has(key)) cache.set(key, streamBoundaryTangents(x, series.map((layer) => run.map((index) => layer.streamBands![index]))))
        const tangents = cache.get(key)!
        for (let i = 0; i < run.length - 1; i++) {
          const x0 = x[i], x1 = x[i + 1]
          if (!(x1 > x0) || x1 < axis.min || x0 > axis.max) continue
          const from = Math.max(0, (axis.min - x0) / (x1 - x0)), to = Math.min(1, (axis.max - x0) / (x1 - x0))
          for (const side of ['lower', 'upper'] as const) {
            const y0 = item.streamBands![run[i]][side], y3 = item.streamBands![run[i + 1]][side], slopes = tangents[layerIndex + (side === 'upper' ? 1 : 0)]
            const y1 = config.streamSmooth === false ? y0 + (y3 - y0) / 3 : y0 + (x1 - x0) * slopes[i] / 3
            const y2 = config.streamSmooth === false ? y0 + 2 * (y3 - y0) / 3 : y3 - (x1 - x0) * slopes[i + 1] / 3
            const a = -y0 + 3 * y1 - 3 * y2 + y3, b = 3 * y0 - 6 * y1 + 3 * y2, c = 3 * (y1 - y0)
            const discriminant = 4 * b * b - 12 * a * c
            const roots = Math.abs(a) < 1e-12 ? Math.abs(b) < 1e-12 ? [] : [-c / (2 * b)] : discriminant < 0 ? [] : [(-2 * b + Math.sqrt(discriminant)) / (6 * a), (-2 * b - Math.sqrt(discriminant)) / (6 * a)]
            for (const t of [from, to, ...roots.filter((value) => value > from && value < to)]) scaleValues.push(((a * t + b) * t + c) * t + y0)
          }
        }
      }
    }
  }
  const automatic = niceNumericScale(scaleValues, false)
  const [minimum, maximum] = orderedBounds(config.yAxisMin, config.yAxisMax)
  return {
    ...scene, document: chartDocumentFromLegacy(table, config), compatibilityConfig: { ...config, yAxisScaleType: 'linear' },
    guides: scene.guides.map((guide) => guide.kind === 'direct-series' ? { ...guide, placement: 'inside', items: guide.items.map((item) => ({ ...item, leaderLine: false })) } : guide),
    plot: { ...scene.plot, series, valueDomain: { min: minimum ?? automatic.min, max: maximum ?? automatic.max, step: config.yAxisStep ?? automatic.step } },
  }
}
