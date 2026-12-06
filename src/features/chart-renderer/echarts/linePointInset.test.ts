import { init, type EChartsOption } from 'echarts'
import { expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { ChartConfig, ChartKind, DataTable, DataValue } from '../../../core/types'
import { lineAreaFixtures } from '../../../test-fixtures/charts/lineArea'
import { dualAxisSettings } from '../../chart-types/dual-axis/config'
import { editableCanvasAxisLabels } from './canvasTextOverrides'
import { resolveNativeScene, renderScene } from './renderScene'
import { clipDateSpline } from './clipDateSpline'
import { niceNumericScale } from '../../../core/chartScale'
import { splineValueDomain } from '../../chart-types/line/splineScale'

it.each(['top', 'bottom'] as const)('keeps the %s legend full-width with a docked date zoom', (legendPosition) => {
  const dates = [1, 2, 3].map((month) => new Date(2025, month, 1))
  const table: DataTable = { name: 'zoom', columns: ['period', 'first', 'second'], rows: dates.map((period, index) => ({ period, first: 20 + index, second: 4 + index })) }
  const config = { ...lineAreaFixtures[0].config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first', 'second'], showLegend: true, showDirectLabels: false, legendPosition }
  const resolve = (settings: ChartConfig) => resolveNativeScene(getChartPlugin('line').compile(table, settings)).geometry
  const regular = resolve(config)
  const docked = resolve({ ...config, lineInset: {
    xField: 'period', from: +dates[0], to: +dates[1], placement: 'right', rightWidthPercent: 50,
    frame: { x: .5, y: .2, width: .4, height: .6 },
  } })
  expect(docked.reservations['line-inset:right']?.width).toBeGreaterThan(0)
  expect(docked.plot.width).toBeLessThan(regular.plot.width)
  expect(docked.reservations['guide:legend']).toEqual(regular.reservations['guide:legend'])
})

it('settles the automatic spline scale for varied ranges and chart shapes', () => {
  let seed = 17
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let trial = 0; trial < 50; trial++) {
    const table: DataTable = { name: 'curves', columns: ['period', 'first'], rows: [1, 6, 11, 16, 21, 26].map((day) => ({ period: new Date(2025, 0, day), first: random() * 1000 - 300 })) }
    const config = { ...lineAreaFixtures[0].config, kind: 'spline' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-08', xAxisMax: '2025-01-19', yAxisMin: null, yAxisMax: null, missingMode: 'connect' as const, canvasWidth: 400 + Math.round(random() * 1000) }
    const scene = resolveNativeScene(getChartPlugin('spline').compile(table, config))
    if (scene.plot.kind !== 'line') throw new Error('Expected a line plot')
    const measured = splineValueDomain(scene as Parameters<typeof splineValueDomain>[0])!
    expect(scene.plot.valueDomain.min).toBeLessThanOrEqual(measured.min)
    expect(scene.plot.valueDomain.max).toBeGreaterThanOrEqual(measured.max)
  }
})

it.each([600, 1100])('uses the rendered spline at both date boundaries for the Y scale at width %i', (width) => {
  const table: DataTable = { name: 'curve', columns: ['period', 'first'], rows: [1, 11, 21, 31].map((day, index) => ({ period: new Date(2025, 0, day), first: [100, 0, 80, 5][index] })) }
  const config = { ...lineAreaFixtures[0].config, kind: 'spline' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-14', xAxisMax: '2025-01-17', yAxisMin: null, yAxisMax: null, missingMode: 'connect' as const, canvasWidth: width }
  const scene = resolveNativeScene(getChartPlugin('spline').compile(table, config))
  if (scene.plot.kind !== 'line') throw new Error('Expected a line plot')
  const instance = init(null, undefined, { renderer: 'svg', ssr: true, width, height: config.canvasHeight ?? 600 })
  try {
    instance.setOption({ ...renderScene(scene), animation: false } as EChartsOption)
    const chart = instance as unknown as { getModel(): { eachSeries(callback: (model: { get(key: string): unknown }) => void): void }; getViewOfSeriesModel(model: unknown): { _polyline?: { getPointOn(x: number, dim: 'x'): [number, number] | undefined } } }
    let edges: number[] = []
    chart.getModel().eachSeries((model) => {
      if (!model.get('smooth') || edges.length) return
      const curve = chart.getViewOfSeriesModel(model)._polyline!
      edges = [14, 17].map((day) => {
        const x = Number(instance.convertToPixel({ xAxisIndex: 0 }, +new Date(2025, 0, day)))
        const point = curve.getPointOn(x, 'x')!
        return Number(instance.convertFromPixel({ yAxisIndex: 0 }, point[1]))
      })
    })
    expect(edges).toHaveLength(2)
    expect(Math.abs(edges[0] - 24)).toBeGreaterThan(.1)
    expect(scene.plot.valueDomain).toEqual(niceNumericScale(edges))
  } finally { instance.dispose() }
})

it('does not bridge a missing value for spline autoscaling unless connection is enabled', () => {
  const table: DataTable = { name: 'gap', columns: ['period', 'first'], rows: [{ period: new Date(2025, 0, 1), first: 10 }, { period: new Date(2025, 0, 11), first: null }, { period: new Date(2025, 0, 21), first: 100 }] }
  const config = { ...lineAreaFixtures[0].config, kind: 'spline' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-04', xAxisMax: '2025-01-08', yAxisMin: null, yAxisMax: null }
  const scene = (missingMode: 'gap' | 'connect') => resolveNativeScene(getChartPlugin('spline').compile(table, { ...config, missingMode }))
  const gap = scene('gap'), connected = scene('connect')
  if (gap.plot.kind !== 'line' || connected.plot.kind !== 'line') throw new Error('Expected line plots')
  expect(gap.plot.valueDomain).toEqual({ min: 0, max: 1, step: .2 })
  expect(connected.plot.valueDomain.min).toBeGreaterThan(10)
  expect(connected.plot.valueDomain.max).toBeLessThan(100)
})

it('keeps a manual Y minimum while scaling a logarithmic spline at the visible boundaries', () => {
  const table: DataTable = { name: 'log', columns: ['period', 'first'], rows: [1, 11, 21, 31].map((day, index) => ({ period: new Date(2025, 0, day), first: [1, 100, 10000, 100][index] })) }
  const config = { ...lineAreaFixtures[0].config, kind: 'spline' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-14', xAxisMax: '2025-01-17', yAxisScaleType: 'log' as const, yAxisMin: 10, yAxisMax: null, missingMode: 'connect' as const }
  const scene = resolveNativeScene(getChartPlugin('spline').compile(table, config))
  if (scene.plot.kind !== 'line') throw new Error('Expected a line plot')
  expect(scene.plot.valueDomain.min).toBe(10)
  expect(scene.plot.valueDomain.max).toBeGreaterThan(100)
  expect(scene.plot.valueDomain.max).toBeLessThanOrEqual(10000)
})

it('clips a spline at manual dates without replacing its original control points', () => {
  const table: DataTable = { name: 'spline', columns: ['period', 'first'], rows: [1, 11, 21, 31].map((day, index) => ({ period: new Date(2025, 0, day), first: [1, 9, 2, 7][index] })) }
  const config = { ...lineAreaFixtures[0].config, kind: 'spline' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-06', xAxisMax: '2025-01-26' }
  const option = renderScene(resolveNativeScene(getChartPlugin('spline').compile(table, config)))
  const data = (option.series as Array<{ id?: string; data: Array<{ value: [number, number] }> }>).find((item) => item.id?.startsWith('series:'))!.data
  expect(data.filter((item) => item.value[1] != null).map((item) => item.value[0])).toEqual(table.rows.map((row) => +(row.period as Date)))
  const instance = init(null, undefined, { renderer: 'svg', ssr: true, width: 1000, height: 600 })
  try {
    instance.setOption({ ...option, animation: false } as EChartsOption)
    clipDateSpline(instance, config)
    const chart = instance as unknown as { getModel(): { eachSeries(callback: (model: { get(key: string): unknown }) => void): void }; getViewOfSeriesModel(model: unknown): { _lineGroup?: { getClipPath(): { shape: { x: number; width: number } } } } }
    chart.getModel().eachSeries((model) => {
      if (!model.get('smooth')) return
      const shape = chart.getViewOfSeriesModel(model)._lineGroup!.getClipPath().shape
      expect(shape.x).toBeCloseTo(Number(instance.convertToPixel({ xAxisIndex: 0 }, +new Date(2025, 0, 6))))
      expect(shape.x + shape.width).toBeCloseTo(Number(instance.convertToPixel({ xAxisIndex: 0 }, +new Date(2025, 0, 26))))
    })
    expect(instance.renderToSVGString()).toContain('clipPath')
  } finally { instance.dispose() }
})

function chart(kind: ChartKind, categories: DataValue[], width = 1000) {
  const table: DataTable = { name: 'Inset', columns: ['period', 'first', 'second', 'third'], rows: categories.map((period, index) => ({ period, first: index + 1, second: index + 5, third: index + 3 })) }
  const config: ChartConfig = { ...lineAreaFixtures[0].config, kind, dumbbellOrientation: 'vertical', dumbbellStartField: 'first', dumbbellEndField: 'second', rangeLowerField: 'first', rangeUpperField: 'second', intervalGroups: [{ main: 'third', lower: 'first', upper: 'second', showBounds: true }], canvasWidth: width, canvasHeight: 600, showVerticalGrid: true }
  const scene = resolveNativeScene(getChartPlugin(kind).compile(table, config))
  const option = renderScene(scene)
  const instance = init(null, undefined, { renderer: 'svg', ssr: true, width, height: 600 })
  instance.setOption({ ...option, animation: false } as EChartsOption)
  return { scene, option, instance }
}

it.each(['line', 'spline', 'step-line', 'indexed-line', 'moving-average-line', 'moving-average-scatter', 'area', 'stacked-area', 'normalized-stacked-area', 'stream-graph', 'range-line', 'step-range-line', 'confidence-line'] as const)('%s insets endpoints equally while preserving grid bounds and category labels', (kind) => {
  const { scene, instance, option } = chart(kind, ['A', 'B', 'C'])
  try {
    const plot = scene.geometry.plot
    expect(Number(instance.convertToPixel({ xAxisIndex: 0 }, 0)) - plot.x).toBeCloseTo(20)
    expect(plot.x + plot.width - Number(instance.convertToPixel({ xAxisIndex: 0 }, 2))).toBeCloseTo(20)
    expect(option.grid).toMatchObject({ left: plot.x, right: scene.geometry.canvas.width - plot.x - plot.width })
    const axis = option.xAxis as { axisLabel: { customValues: number[]; formatter(value: number, index: number): string } }
    expect(axis.axisLabel.customValues).toEqual([0, 1, 2])
    expect(axis.axisLabel.formatter(1, 1)).toBe('B')
    expect(editableCanvasAxisLabels(scene).get('x:1')).toMatchObject({ sourceKey: '1:B', displayText: 'B' })
  } finally { instance.dispose() }
})

it.each([['numbers', [2021, 2022, 2023]], ['dates', [new Date(2021, 0, 1), new Date(2022, 0, 1), new Date(2023, 0, 1)]]] as const)('insets %s without changing their labels or observations', (_name, categories) => {
  const { scene, instance } = chart('line', [...categories])
  try {
    const value = (index: number) => categories[index] instanceof Date ? Number(categories[index]) : index
    const plot = scene.geometry.plot
    expect(Number(instance.convertToPixel({ xAxisIndex: 0 }, value(0))) - plot.x).toBeCloseTo(20)
    expect(plot.x + plot.width - Number(instance.convertToPixel({ xAxisIndex: 0 }, value(2)))).toBeCloseTo(20)
  } finally { instance.dispose() }
})

it.each([
  ['categories', ['A', 'B', 'C']],
  ['numbers', [2021, 2022, 2023]],
  ['dates', [new Date(2021, 0, 1), new Date(2022, 0, 1), new Date(2023, 0, 1)]],
] as const)('places bump endpoints at the plot edges for %s', (_name, categories) => {
  const { scene, instance } = chart('bump', [...categories])
  try {
    const { x, width } = scene.geometry.plot
    const coordinate = (index: number) => {
      const category = categories[index]
      return category instanceof Date ? +category : index
    }
    expect(Number(instance.convertToPixel({ xAxisIndex: 0 }, coordinate(0)))).toBeCloseTo(x)
    expect(Number(instance.convertToPixel({ xAxisIndex: 0 }, coordinate(2)))).toBeCloseTo(x + width)
  } finally { instance.dispose() }
})

it('centers a single category and limits the inset on a narrow canvas', () => {
  for (const categories of [['A'], ['A', 'B', 'C']]) {
    const { scene, instance } = chart('line', categories, 320)
    try {
      const plot = scene.geometry.plot
      const x = Number(instance.convertToPixel({ xAxisIndex: 0 }, 0))
      expect(x - plot.x).toBeCloseTo(categories.length === 1 ? plot.width / 2 : plot.width * .04)
    } finally { instance.dispose() }
  }
})

it.each(['lollipop', 'dumbbell', 'dot-plot', 'arrow-plot'] as const)('%s keeps vertical markers and connectors inside both category edges', (kind) => {
  for (const categories of [['A', 'B', 'C'], [new Date(2020, 0, 1), new Date(2021, 0, 1), new Date(2022, 0, 1)]]) {
    const { scene, instance } = chart(kind, categories)
    try {
      if (scene.plot.kind !== 'comparison-stem' || !('comparisonGeometry' in scene)) throw new Error('Expected comparison geometry')
      const geometry = scene as typeof scene & { comparisonGeometry: { points: Record<string, { x: number }>; connectors: Record<string, { x1: number; x2: number }> } }
      const plot = scene.geometry.plot
      const positions = Object.values(geometry.comparisonGeometry.points).map((point) => point.x)
      const first = Math.min(...positions), last = Math.max(...positions)
      expect(first - plot.x).toBeGreaterThanOrEqual(19.99)
      expect(first - plot.x).toBeCloseTo(plot.x + plot.width - last)
      for (const [index, category] of categories.entries()) {
        const x = Number(instance.convertToPixel({ xAxisIndex: 0 }, category instanceof Date ? +category : index))
        expect(positions.some((position) => Math.abs(position - x) < .01)).toBe(true)
      }
      for (const connector of Object.values(geometry.comparisonGeometry.connectors)) {
        expect(connector.x1).toBeGreaterThanOrEqual(first)
        expect(connector.x2).toBeLessThanOrEqual(last)
      }
    } finally { instance.dispose() }
  }
})

it.each(['range-line', 'step-range-line', 'confidence-line'] as const)('%s aligns the filled band with its inset boundary lines for categories and dates', (kind) => {
  for (const categories of [['A', 'B', 'C'], [new Date(2020, 0, 1), new Date(2021, 0, 1), new Date(2022, 0, 1)]]) {
    const { scene, instance, option } = chart(kind, categories)
    try {
      const plot = scene.geometry.plot
      const band = (option.series as Array<{ name: string; renderItem?: (params: unknown, api: { coord(values: unknown[]): number[] }) => { shape: { points: number[][] } } }>).find((series) => series.name.startsWith('__interval-band:'))!
      const polygon = band.renderItem!({ dataIndex: 0, coordSys: { x: plot.x, y: plot.y, width: plot.width, height: plot.height } }, { coord: (values) => instance.convertToPixel({ gridIndex: 0 }, values as number[]) as number[] })
      expect(polygon.shape.points[0][0]).toBeCloseTo(plot.x + 20)
      expect(polygon.shape.points.every((point) => point.every(Number.isFinite))).toBe(true)
      expect(instance.renderToSVGString()).not.toContain('NaN')
    } finally { instance.dispose() }
  }
})

it.each([['line', 'line'], ['line', 'area'], ['bar', 'line']] as const)('keeps dual %s/%s layers on the same X scale', (left, right) => {
  const fixture = lineAreaFixtures[0]
  const settings = dualAxisSettings(fixture.config)
  const config = { ...fixture.config, kind: 'dual-axis' as const, yFields: ['first', 'second'], dualAxis: { ...settings, left: { ...settings.left, type: left }, right: { ...settings.right, type: right } } }
  const scene = resolveNativeScene(getChartPlugin('dual-axis').compile(fixture.table, config))
  if (scene.plot.kind !== 'dual-axis') throw new Error('Expected dual axes')
  const insets = scene.plot.layers.map((layer) => layer.plot.categoryAxis.pointInset)
  expect(insets[0]).toBe(insets[1])
  expect(Boolean(insets[0])).toBe(left !== 'bar')
  const option = renderScene(scene) as { xAxis: { type: string }; series: Array<{ id?: string; data: Array<{ value: unknown }> }> }
  expect(option.xAxis.type).toBe(left !== 'bar' ? 'value' : 'category')
  if (left === 'line' && right === 'line') {
    for (const layer of scene.plot.layers) {
      if (layer.plot.kind !== 'line') throw new Error('Expected a line layer')
      const series = option.series.find((series) => series.id === layer.plot.series[0].id)!
      expect(series.data[0].value).toEqual([0, layer.plot.series[0].points[0].value])
    }
  }
})
