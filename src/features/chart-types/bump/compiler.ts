import type { PreparedChartData } from '../../../core/chartData'
import { prepareVisibleChartData } from '../../../core/chartScale'
import { formatChartNumber } from '../../../core/numberFormat'
import type { ChartConfig, DataTable } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import type { NativeLineChartScene } from '../../../entities/chart/model/ChartScene'
import { compilePreparedPointScene } from '../line/compiler'
import { missingCalendarPeriod } from '../../../core/chartDateAxis'

// Competition ranking: tied leaders are 1, 1, 3. Missing observations have no rank.
export function rankBumpData(prepared: PreparedChartData, mode: 'rank' | 'value', direction: 'desc' | 'asc'): PreparedChartData {
  const series = prepared.series.map((item) => ({ ...item, data: item.data.map(() => null as number | null) }))
  prepared.categories.forEach((_, index) => {
    const entries = prepared.series.flatMap((item, seriesIndex) => {
      const value = item.data[index]
      return value != null && Number.isFinite(value) ? [{ value, seriesIndex }] : []
    }).sort((a, b) => direction === 'asc' ? a.value - b.value : b.value - a.value)
    let rank = 1
    entries.forEach((entry, position) => {
      if (position && entry.value !== entries[position - 1].value) rank = position + 1
      series[entry.seriesIndex].data[index] = mode === 'rank'
        ? Number.isInteger(entry.value) && entry.value >= 1 ? entry.value : null
        : rank
    })
  })
  return { categories: [...prepared.categories], series }
}

const preparedValues = (table: DataTable, config: ChartConfig) => prepareVisibleChartData(table, { ...config, kind: 'line', valueMode: 'absolute', missingMode: config.missingMode === 'connect' ? 'connect' : 'gap' })

export function validateBumpMapping(table: DataTable, config: ChartConfig) {
  const prepared = preparedValues(table, config)
  const errors: Array<{ field: string; message: string }> = []
  if (prepared.categories.length < 2) errors.push({ field: 'xField', message: 'Для динамики рейтинга нужны минимум два периода.' })
  if (prepared.series.length < 2) errors.push({ field: 'yField', message: 'Выберите минимум два ряда или колонку с участниками рейтинга.' })
  if (config.bumpMode === 'rank' && prepared.series.some((item) => item.data.some((value) => value != null && (!Number.isInteger(value) || value < 1)))) errors.push({ field: 'bumpMode', message: 'Готовые места должны быть целыми числами от 1. Для величин выберите расчёт рейтинга.' })
  return { ok: errors.length === 0, errors }
}

export function compileNativeBumpScene(table: DataTable, config: ChartConfig): NativeLineChartScene {
  const prepared = preparedValues(table, config)
  const ranked = rankBumpData(prepared, config.bumpMode ?? 'value', config.bumpRankDirection ?? 'desc')
  const effective: ChartConfig = {
    ...config, valueMode: 'absolute', missingMode: config.missingMode === 'connect' ? 'connect' : 'gap',
    yAxisScaleType: 'linear', yAxisMin: null, yAxisMax: null, yAxisStep: 1, showZeroLine: false,
    numberDecimals: 0, numberOperation: 'none', numberFactor: 1, numberPrefix: '', numberSuffix: '',
    seriesStyles: Object.fromEntries(prepared.series.map((item) => [item.name, { showMarker: true, ...config.seriesStyles[item.name] }])),
  }
  const scene = compilePreparedPointScene(table, effective, config.bumpSmooth === false ? 'line' : 'spline', ranked, { directSide: 'right' }) as NativeLineChartScene
  scene.document = chartDocumentFromLegacy(table, config)
  scene.plot.valueAxisInverse = true
  const axis = scene.plot.dateAxis
  const visibleRanks = scene.plot.series.flatMap((item) => item.points.flatMap((point) => point.value != null && (!axis || !(point.category instanceof Date) || +point.category >= axis.min && +point.category <= axis.max) ? [point.value] : []))
  if (axis) for (const item of scene.plot.series) {
    const runs: typeof item.points[] = []
    let run: typeof item.points = []
    for (const point of item.points) {
      if (point.absent) continue
      if (point.value == null || !(point.category instanceof Date)) { if (item.missing !== 'connect' && run.length) { runs.push(run); run = [] }; continue }
      const previous = run.at(-1)
      if (previous && item.missing === 'gap' && missingCalendarPeriod(previous.category, point.category, item.frequency ?? axis.frequency)) { runs.push(run); run = [] }
      run.push(point)
    }
    if (run.length) runs.push(run)
    for (const points of runs) for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], x0 = +(a.category as Date), x1 = +(b.category as Date)
      if (x1 <= x0) continue
      for (const edge of [axis.min, axis.max]) {
        if (edge <= x0 || edge >= x1) continue
        let t = (edge - x0) / (x1 - x0)
        if (item.interpolation === 'spline') {
          const c1 = i === 1 ? 0 : .45, c2 = i === points.length - 1 ? 1 : .55
          let lo = 0, hi = 1
          for (let step = 0; step < 30; step++) { const mid = (lo + hi) / 2, x = 3 * (1 - mid) ** 2 * mid * c1 + 3 * (1 - mid) * mid ** 2 * c2 + mid ** 3; if (x < t) lo = mid; else hi = mid }
          t = (lo + hi) / 2
          t = t * t * (3 - 2 * t)
        }
        visibleRanks.push(a.value! + (b.value! - a.value!) * t)
      }
    }
  }
  const maximum = Math.max(2, Math.ceil(Math.max(0, ...visibleRanks)))
  scene.plot.valueDomain = { min: 1, max: maximum, step: Math.max(1, Math.ceil((maximum - 1) / 12)) }
  scene.plot.series.forEach((item, seriesIndex) => item.points.forEach((point, index) => {
    const source = prepared.series[seriesIndex].data[index]
    point.displayValue = point.value == null ? 'пропуск' : `${point.value} место${config.bumpMode === 'rank' || source == null ? '' : ` · ${formatChartNumber(source, config)}`}`
  }))
  const direct = scene.guides.find((guide) => guide.kind === 'direct-series')
  if (direct && (config.bumpShowStartLabels ?? false)) scene.guides.push({ ...direct, id: 'bump-start', side: 'left' })
  return scene
}
