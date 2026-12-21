import { expect, it } from 'vitest'
import { selectPointLabels } from './smartLabels'
import { prepareChartData } from './chartData'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { compileNativeLineScene } from '../features/chart-types/line/compiler'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'
import { resolveNativeCartesianScene } from '../features/chart-types/bar/layout'
import { renderScene } from '../features/chart-renderer/echarts/renderScene'
import type { ChartConfig } from './types'

const config = () => ({ ...createDefaultChartConfig(), kind: 'line' as const, xField: 'x', yFields: ['a', 'b'], showValues: true })
it('reserves endpoint labels inside the plot while keeping the axes and grid fixed', () => {
  const table = { name: 'data', columns: ['x', 'a'], rows: [{ x: 'A', a: 11.11 }, { x: 'B', a: 25.25 }, { x: 'C', a: 9.99 }] }
  const source = { ...config(), yFields: ['a'], numberDecimals: 2 as const }
  const all = resolveNativeCartesianScene(compileNativeLineScene(table, { ...source, valueLabelMode: 'all' }))
  const ends = resolveNativeCartesianScene(compileNativeLineScene(table, { ...source, valueLabelMode: 'ends' }))
  expect(ends.geometry.plot).toEqual(all.geometry.plot)
  expect(ends.plot.categoryAxis.pointInset).toBeGreaterThan(all.plot.categoryAxis.pointInset!)
  expect(Object.keys(ends.geometry.reservations).some((key) => key.startsWith('point-values:') || key.startsWith('axis-line:'))).toBe(false)
})
it.each(['category', 'date'] as const)('reserves endpoint space independently for %s axes', (axisType) => {
  const table = { name: 'data', columns: ['x', 'a'], rows: [11, 25, 99].map((a, index) => ({ x: axisType === 'date' ? new Date(2021 + index, 0, 1) : String(index), a })) }
  const source = { ...config(), yFields: ['a'], valueLabelMode: 'ends' as const, numberSuffix: ' длинная единица' }
  const axis = (ends: 'first' | 'last' | 'both') => resolveNativeCartesianScene(compileNativeLineScene(table, { ...source, valueLabelEnds: ends })).plot.categoryAxis
  const first = axis('first'), last = axis('last'), both = axis('both')
  expect(first.pointInsetStart!).toBeGreaterThan(first.pointInsetEnd!)
  expect(last.pointInsetEnd!).toBeGreaterThan(last.pointInsetStart!)
  expect(both.pointInsetStart!).toBeGreaterThan(last.pointInsetStart!)
  expect(both.pointInsetEnd!).toBeGreaterThan(first.pointInsetEnd!)
})
it('uses lateral labels only in endpoint mode, after leading and trailing gaps', () => {
  const table = { name: 'data', columns: ['x', 'a'], rows: [null, 10, 20, 5, null].map((a, x) => ({ x, a })) }
  const source = { ...config(), yFields: ['a'] }
  const ends = compileNativeLineScene(table, { ...source, valueLabelMode: 'ends' })
  expect(ends.plot.series[0].points.filter((point) => point.label.visible).map((point) => point.label.position)).toEqual(['left', 'right'])
  expect(compileNativeLineScene(table, { ...source, valueLabelMode: 'all' }).plot.series[0].points.every((point) => point.label.position === 'auto')).toBe(true)
})
it('selects endpoints, the peak and the trough within the requested budget', () => {
  expect([...selectPointLabels([0, 5, 10, 7, -8, 3, 4, 6], { ...config(), valueLabelCount: 4, valueLabelEnds: 'last' }, 'a')].sort((a, b) => a - b)).toEqual([0, 2, 4, 7])
  expect([...selectPointLabels([0, 10, 0], { ...config(), valueLabelCount: 1 }, 'a')]).toEqual([1])
  expect([...selectPointLabels([null, 1, null, 2, null], { ...config(), valueLabelMode: 'ends', valueLabelEnds: 'last' }, 'a')]).toEqual([3])
  expect(selectPointLabels([null, null], config(), 'a').size).toBe(0)
})
it('shows extra markers only where labels are drawn and keeps explicit point markers independent', () => {
  const table = { name: 'data', columns: ['x', 'a'], rows: Array.from({ length: 30 }, (_, x) => ({ x, a: 12345 })) }
  const points = (patch: Partial<ChartConfig> = {}) => {
    const scene = compileNativeLineScene(table, { ...config(), yFields: ['a'], canvasWidth: 400, valueLabelMode: 'all', ...patch })
    const option = renderScene(scene) as { series: Array<{ name: string; data: Array<{ symbolSize: number; label: { show: boolean } }> }> }
    return option.series.find((series) => series.name === 'a')!.data
  }
  const dense = points()
  expect(dense.filter((point) => point.label.show).length).toBeLessThan(table.rows.length)
  expect(dense.filter((point) => point.label.show).length).toBeGreaterThan(0)
  expect(dense.map((point) => point.symbolSize > 0)).toEqual(dense.map((point) => point.label.show))
  expect(points({ showValueLabelMarkers: false }).every((point) => point.symbolSize === 0)).toBe(true)
  expect(points({ showValueLabelMarkers: false, seriesStyles: { a: { showMarker: true } } }).every((point) => point.symbolSize > 0)).toBe(true)
  const ends = points({ valueLabelMode: 'ends', elementStyles: { [legacyPointElementKey('a', 0)]: { showMarker: false } } })
  expect(ends.filter((point) => point.symbolSize > 0)).toHaveLength(1)
  expect(ends.at(-1)?.symbolSize).toBeGreaterThan(0)
})
it('lets a manual label override automatic selection and series exclusions', () => {
  const table = { name: 'data', columns: ['x', 'a', 'b'], rows: [0, 1, 2, 3].map((x) => ({ x, a: x, b: x * 2 })) }
  const key = legacyPointElementKey('a', 1)
  const scene = compileNativeLineScene(table, { ...config(), seriesStyles: { a: { valueLabelMode: 'none' } }, elementStyles: { [key]: { showLabel: true } } })
  expect(scene.plot.series[0].points.map((point) => point.label.visible)).toEqual([false, true, false, false])
})
it('keeps per-series gap, zero and connection policies distinct, including cached data', () => {
  const table = { name: 'data', columns: ['x', 'a', 'b'], rows: [{ x: 0, a: 1, b: 2 }, { x: 1, a: null, b: null }, { x: 2, a: 3, b: 4 }] }
  const shared = { ...config(), missingMode: 'zero' as const, seriesStyles: { a: { missingMode: 'gap' as const }, b: { missingMode: 'connect' as const } } }
  expect(prepareChartData(table, shared).series.map((series) => series.data)).toEqual([[1, null, 3], [2, null, 4]])
  expect(compileNativeLineScene(table, shared).plot.series.map((series) => series.missing)).toEqual(['gap', 'connect'])
  expect(prepareChartData(table, { ...shared, seriesStyles: {} }).series[0].data).toEqual([1, 0, 3])
  expect(prepareChartData(table, { ...shared, valueMode: 'percent' }).series[0].data[1]).toBeNull()
})

it('inherits and overrides value label settings for individual series', () => {
  const table = { name: 'data', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 1, b: 2 }, { x: 'B', a: 3, b: 4 }, { x: 'C', a: 5, b: 6 }] }
  const source = { ...config(), valueLabelMode: 'ends' as const, valueLabelEnds: 'first' as const, valueLabelColorBySeries: true, seriesStyles: { a: { color: '#123456', valueLabelEnds: 'last' as const, valueText: { size: 24 } }, b: { color: '#654321' } } }
  const scene = compileNativeLineScene(table, source)
  const [a, b] = scene.plot.series
  expect(a.points.filter((point) => point.label.visible).map((point) => point.value)).toEqual([5])
  expect(b.points.filter((point) => point.label.visible).map((point) => point.value)).toEqual([2])
  expect(a.points[0].label.style).toMatchObject({ size: 24, color: '#123456', weight: source.valueText.weight })
  expect(b.points[0].label.style).toMatchObject({ size: source.valueText.size, color: '#654321' })
})
