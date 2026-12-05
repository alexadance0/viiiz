import { describe, expect, it } from 'vitest'
import { getChartPlugin } from './chartRegistry'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { resolveNativeScene, renderScene } from '../features/chart-renderer/echarts/renderScene'
import type { ChartKind, DataTable } from './types'
import { NATIVE_DISTRIBUTION_KINDS } from '../features/chart-types/distribution/compiler'

const table: DataTable = { name: 'range audit', columns: ['date', 'a', 'b', 'c'], rows: [1000, 10, 20, 2000].map((value, index) => ({ date: new Date(2020 + index, 0, 1), a: value, b: value / 2, c: value * 1.5 })) }
const kinds: ChartKind[] = ['line', 'spline', 'step-line', 'area', 'stacked-area', 'normalized-stacked-area', 'bar', 'stacked-bar', 'normalized-stacked-bar', 'horizontal-bar', 'horizontal-stacked-bar', 'horizontal-normalized-stacked-bar', 'lollipop', 'horizontal-lollipop', 'dumbbell', 'dot-plot', 'arrow-plot', 'slope', 'waterfall', 'range-line', 'step-range-line', 'confidence-line', 'scatter', 'bubble', 'connected-scatter']

describe('date range across Cartesian chart families', () => {
  it.each(kinds)('%s excludes outside values from its automatic value scale', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2021-01-01', xAxisMax: '2022-01-01', yAxisMin: null, yAxisMax: null, missingMode: 'connect' as const, rangeLowerField: 'b', rangeUpperField: 'a', intervalGroups: [{ main: 'a', lower: 'b', upper: 'c' }], dumbbellStartField: 'a', dumbbellEndField: 'b', scatterSizeField: 'b' }
    const scene = resolveNativeScene(getChartPlugin(kind).compile(table, config))
    const plot = scene.plot
    const max = plot.kind === 'xy' ? plot.yScale.maximum : 'valueDomain' in plot ? plot.valueDomain.max : undefined
    expect(max).toBeDefined()
    expect(max!).toBeLessThanOrEqual(200)
    if (plot.kind === 'interval') expect(plot.groups).toHaveLength(1)
    expect(() => renderScene(scene)).not.toThrow()
  })
  it.each(['bar', 'stacked-bar', 'lollipop', 'dumbbell', 'heatmap'] as const)('%s retains a time axis when the chosen period has no observations', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2024-01-01', xAxisMax: '2025-01-01', dumbbellStartField: 'a', dumbbellEndField: 'b' }
    const option = renderScene(getChartPlugin(kind).compile(table, config)) as { xAxis: { type: string }; yAxis: { type: string } }
    expect([option.xAxis.type, option.yAxis.type]).toContain('time')
  })
  it.each(['line', 'bar', 'lollipop', 'scatter'] as const)('%s keeps a forward date scale when only a future minimum is set', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2024-01-01', xAxisMax: '' }
    const option = renderScene(getChartPlugin(kind).compile(table, config)) as { xAxis: { type: string; min: number; max: number }; yAxis: { type: string; min: number; max: number } }
    const axis = option.xAxis.type === 'time' ? option.xAxis : option.yAxis
    expect(axis.type).toBe('time')
    expect(axis.max).toBeGreaterThan(axis.min)
  })
  it.each(['line', 'bar', 'lollipop', 'scatter'] as const)('%s keeps a forward date scale when only a past maximum is set', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '', xAxisMax: '2018-01-01' }
    const option = renderScene(getChartPlugin(kind).compile(table, config)) as { xAxis: { type: string; min: number; max: number }; yAxis: { type: string; min: number; max: number } }
    const axis = option.xAxis.type === 'time' ? option.xAxis : option.yAxis
    expect(axis.type).toBe('time')
    expect(axis.max).toBeGreaterThan(axis.min)
  })
  it.each(['line', 'area', 'stacked-area', 'normalized-stacked-area', 'normalized-stacked-bar', 'scatter', 'bubble'] as const)('%s retains a usable automatic value scale for an empty date range', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2024-01-01', xAxisMax: '2025-01-01', scatterSizeField: 'b' }
    const plot = resolveNativeScene(getChartPlugin(kind).compile(table, config)).plot
    const bounds = plot.kind === 'xy' ? { min: plot.yScale.minimum, max: plot.yScale.maximum } : 'valueDomain' in plot ? plot.valueDomain : undefined
    expect(bounds).toBeDefined()
    expect(bounds!.max!).toBeGreaterThan(bounds!.min!)
  })
  it.each(['line', 'spline', 'step-line', 'area', 'stacked-area', 'bar', 'stacked-bar', 'lollipop', 'dumbbell', 'dot-plot', 'arrow-plot', 'slope', 'waterfall', 'range-line', 'step-range-line', 'confidence-line', 'scatter', 'bubble', 'connected-scatter'] as const)('%s respects manual value-axis bounds alongside the date range', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2021-01-01', xAxisMax: '2022-01-01', yAxisMin: -25, yAxisMax: 100, yAxisStep: 25, rangeLowerField: 'b', rangeUpperField: 'a', intervalGroups: [{ main: 'a', lower: 'b', upper: 'c' }], dumbbellStartField: 'a', dumbbellEndField: 'b', scatterSizeField: 'b' }
    const plot = resolveNativeScene(getChartPlugin(kind).compile(table, config)).plot
    const bounds = plot.kind === 'xy' ? { min: plot.yScale.minimum, max: plot.yScale.maximum } : 'valueDomain' in plot ? plot.valueDomain : undefined
    expect(bounds).toMatchObject({ min: -25, max: 100 })
  })
  it.each(NATIVE_DISTRIBUTION_KINDS)('%s respects its manual value-axis bounds', (kind) => {
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a'], distributionOrientation: 'vertical' as const, yAxisMin: -25, yAxisMax: 100, yAxisStep: 25 }
    const scene = resolveNativeScene(getChartPlugin(kind).compile(table, config))
    if (scene.plot.kind !== 'distribution') throw new Error('Expected distribution')
    expect(scene.plot.valueDomain).toMatchObject({ min: -25, max: 100 })
    expect(() => renderScene(scene)).not.toThrow()
  })
  it.each(['line', 'spline', 'step-line', 'area', 'stacked-area', 'bar', 'stacked-bar', 'lollipop', 'dumbbell', 'dot-plot', 'arrow-plot', 'slope', 'waterfall', 'scatter', 'bubble', 'connected-scatter'] as const)('%s uses the selected numeric X range for automatic Y', (kind) => {
    const numericTable = { ...table, rows: table.rows.map((row) => ({ ...row, date: (row.date as Date).getFullYear() })) }
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'date', yField: 'a', yFields: ['a', 'b'], xAxisMin: '2021', xAxisMax: '2022', yAxisMin: null, yAxisMax: null, dumbbellStartField: 'a', dumbbellEndField: 'b', scatterSizeField: 'b' }
    const plot = resolveNativeScene(getChartPlugin(kind).compile(numericTable, config)).plot
    const max = plot.kind === 'xy' ? plot.yScale.maximum : 'valueDomain' in plot ? plot.valueDomain.max : undefined
    expect(max).toBeDefined()
    expect(max!).toBeLessThanOrEqual(200)
  })
})
