import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { nativeMarkSelections } from '../../../entities/chart/model/sceneVisitors'
import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeXYScene, validateNativeXYMapping } from './compiler'
import { inferBubbleSizeField, inferScatterLabelField } from './inference'
import { resolveNativeXYScene } from './layout'

const config = (kind: 'scatter' | 'bubble' | 'connected-scatter', overrides: Partial<ChartConfig> = {}): ChartConfig => ({ ...createDefaultChartConfig(), kind, xField: 'x', yField: 'y', yFields: ['y'], aggregation: 'none', ...overrides })
const table: DataTable = { name: 'xy', columns: ['x', 'y', 'size', 'other', 'label', 'group'], rows: [
  { x: 1, y: 2, size: 0, other: 10, label: 'A', group: null },
  { x: 1, y: 4, size: -25, other: 20, label: 'B', group: 1 },
  { x: 3, y: 7, size: 100, other: 30, label: 'C', group: '1' },
] }

describe('native XY compiler', () => {
  it.each(['scatter', 'bubble', 'connected-scatter'] as const)('encodes a separate numeric field per point in %s', (kind) => {
    const data = { ...table, rows: table.rows.map((row, index) => ({ ...row, other: index === 2 ? null : index === 1 ? 30 : 20 })) }
    const colorEncoding = { mode: 'bins' as const, field: 'other', thresholds: [20], binColors: ['#000000', '#ffffff'] }
    const options = config(kind, { scatterSizeField: 'size', colorEncoding, showLegend: true, numberSuffix: '%' })
    const hard = compileNativeXYScene(data, options)
    const smooth = compileNativeXYScene(data, { ...options, colorEncoding: { ...colorEncoding, scatterTransition: 'smooth' } })
    expect(hard.plot.series[0].points[0].marker.fill).toBe('#ffffff')
    expect(smooth.plot.series[0].points[0].marker.fill).toBe('#808080')
    expect(smooth.plot.series[0].points[0].displayColorValue).toBe('20')
    expect(smooth.guides.find((guide) => guide.kind === 'color-scale')).toMatchObject({ ticks: expect.arrayContaining([expect.objectContaining({ label: '20' })]) })
    expect(smooth.plot.series[0].points[2].marker.fill).toBe('#e8e7eb')
    expect(smooth.plot.series[0].points.map(({ x, y, sizeValue }) => [x, y, sizeValue]))
      .toEqual(hard.plot.series[0].points.map(({ x, y, sizeValue }) => [x, y, sizeValue]))
    expect(resolveNativeXYScene(smooth).geometry.reservations['guide:color-scale']).toBeDefined()
    const clipped = compileNativeXYScene(data, { ...options, xAxisMax: '2' })
    expect(clipped.guides.find((guide) => guide.kind === 'color-scale')).not.toHaveProperty('missing')
  })
  it.each(['scatter', 'bubble'] as const)('scales %s Y from points inside the manual X range', (kind) => {
    const data: DataTable = { name: 'range', columns: ['x', 'y'], rows: [{ x: 0, y: 1000 }, { x: 1, y: 10 }, { x: 2, y: 20 }, { x: 3, y: 2000 }] }
    const scene = compileNativeXYScene(data, config(kind, { xAxisMin: '1', xAxisMax: '2' }))
    expect(scene.plot.yScale.minimum).toBeLessThanOrEqual(10)
    expect(scene.plot.yScale.maximum).toBeLessThan(100)
    expect(scene.plot.series[0].points).toHaveLength(4)
  })
  it('applies label overrides to each scatter series', () => {
    const scene = compileNativeXYScene(table, config('scatter', { yFields: ['y', 'other'], scatterShowLabels: true, valueLabelColorBySeries: true, seriesStyles: { y: { color: '#123456', scatterLabelField: 'group', scatterLabelPosition: 'left', valueText: { size: 23 } }, other: { showValueLabels: false } } }))
    const [first, second] = scene.plot.series
    expect(first.points[1].label).toMatchObject({ visible: true, text: '1', position: 'left', style: { color: '#123456', size: 23 } })
    expect(second.points.every((point) => !point.label.visible)).toBe(true)
  })
  it('lets explicit point and series fills override the hollow default', () => {
    const initial = compileNativeXYScene(table, config('scatter', { scatterHollow: true }))
    expect(initial.plot.series[0].points[0].marker.fill).toBe('transparent')
    const key = initial.plot.series[0].points[0].legacyKey
    const scene = compileNativeXYScene(table, config('scatter', { scatterHollow: true, seriesStyles: { y: { markerFill: '#202027' } }, elementStyles: { [key]: { markerFill: '#ffffff' } } }))
    expect(scene.plot.series[0].points[0].marker.fill).toBe('#ffffff')
    expect(scene.plot.series[0].points[2].marker.fill).toBe('#202027')
  })
  it('compiles continuous axes and unique row identities while retaining ambiguous legacy keys', () => {
    const scene = compileNativeXYScene(table, config('scatter', { scatterShowLabels: true }))
    expect(scene.plot).toMatchObject({ kind: 'xy', variant: 'scatter', xScale: { type: 'linear' }, yScale: { type: 'linear' } })
    const points = scene.plot.series[0].points
    expect(new Set(points.map((point) => point.id)).size).toBe(3)
    expect(points[0].legacyKey).toBe(points[1].legacyKey)
    expect(points.map((point) => point.label.text)).toEqual(['A', 'B', 'C'])
    expect(points.every((point) => point.label.position === 'auto')).toBe(true)
    expect(compileNativeXYScene(table, config('scatter', { scatterLabelPosition: undefined })).plot.series[0].points[0].label.position).toBe('auto')
    expect(compileNativeXYScene(table, config('scatter', { scatterLabelPosition: 'left' })).plot.series[0].points[0].label.position).toBe('left')
    expect(nativeMarkSelections(scene)).toHaveLength(3)
  })

  it('preserves string grouping, color precedence, size encoding and guide coexistence', () => {
    const scene = compileNativeXYScene(table, config('bubble', { scatterSizeField: 'size', scatterColorField: 'group', scatterSizeMin: 42, scatterSizeMax: 6, showLegend: true, seriesStyles: { 'Без категории': { color: '#36a476' }, '1': { color: '#1677a6' } } }))
    expect(scene.plot.series.map((series) => series.name)).toEqual(['Без категории', '1'])
    expect(scene.plot.series.map((series) => series.points.length)).toEqual([1, 2])
    expect(scene.plot.sizeEncoding).toMatchObject({ scale: 'sqrt-absolute', range: { minimumDiameter: 6, maximumDiameter: 42 } })
    expect(scene.plot.series.flatMap((series) => series.points).map((point) => point.marker.size).sort((a, b) => a - b)).toEqual([6, 24, 42])
    expect(scene.guides.map((guide) => guide.kind)).toEqual(['categorical-legend', 'size-scale'])
    expect(scene.plot.series.every((series) => !series.name.startsWith('__'))).toBe(true)
  })

  it('uses the manual series order for marks and the legend', () => {
    const scene = compileNativeXYScene(table, config('scatter', { yFields: ['y', 'other'], seriesOrder: ['other', 'y'], showLegend: true }))
    expect(scene.plot.series.map((series) => series.name)).toEqual(['other', 'y'])
    expect(scene.guides.find((guide) => guide.kind === 'categorical-legend')?.items.map((item) => item.label)).toEqual(['other', 'y'])
  })

  it('compiles trends, references, diagonal and clipped quadrants as derived layers', () => {
    const scene = compileNativeXYScene(table, config('scatter', { scatterTrendline: true, scatterTrendBand: true, scatterXReference: 2, scatterYReference: 4, scatterQuadrants: true, scatterDiagonal: true, showZeroLine: true }))
    expect(scene.plot.analyticalLayers.filter((layer) => layer.kind === 'trend')[0]).toMatchObject({ samples: expect.arrayContaining([expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) })]), confidenceBand: { samples: expect.any(Array) } })
    expect(scene.plot.analyticalLayers.filter((layer) => layer.kind === 'reference').map((layer) => layer.axis)).toEqual(['x', 'y', 'y', 'diagonal'])
    const quadrants = scene.plot.analyticalLayers.find((layer) => layer.kind === 'quadrants')
    expect(quadrants?.kind === 'quadrants' && quadrants.regions).toHaveLength(4)
  })

  it('fits exponential data in log-Y space and excludes nonpositive values from the trend and band', () => {
    const data: DataTable = { name: 'exponential', columns: ['x', 'y'], rows: [{ x: 0, y: 0 }, { x: 1, y: 10 }, { x: 2, y: 100 }, { x: 3, y: 1000 }, { x: 4, y: -10 }] }
    const scene = compileNativeXYScene(data, config('scatter', { yAxisScaleType: 'log', scatterTrendline: true, scatterTrendBand: true }))
    const trend = scene.plot.analyticalLayers.find((layer) => layer.kind === 'trend')!
    expect(trend.regression.slope).toBeCloseTo(1)
    expect(trend.confidenceBand?.fillOpacity).toBe(.12)
    for (const sample of trend.samples) expect(Math.log10(sample.y)).toBeCloseTo(sample.x)
    for (const sample of trend.confidenceBand!.samples) {
      expect(sample.lower).toBeGreaterThan(0)
      expect(Math.log10(sample.lower)).toBeCloseTo(sample.x)
      expect(Math.log10(sample.upper)).toBeCloseTo(sample.x)
    }
    const insufficient = compileNativeXYScene({ ...data, rows: data.rows.filter(({ y }) => Number(y) <= 10) }, config('scatter', { yAxisScaleType: 'log', scatterTrendline: true }))
    expect(insufficient.plot.analyticalLayers.some((layer) => layer.kind === 'trend')).toBe(false)
  })

  it('supports time X without a nonsensical equality diagonal and resolves guide pixels inside plot', () => {
    const dated: DataTable = { name: 'dated', columns: ['date', 'y', 'size'], rows: [{ date: new Date(2025, 0, 1), y: 1, size: 10 }, { date: new Date(2025, 1, 1), y: 2, size: 20 }] }
    const scene = compileNativeXYScene(dated, { ...config('bubble', { xField: 'date', scatterSizeField: 'size', scatterDiagonal: true }), xAxisMin: '2025-01-15' })
    expect(scene.plot.xScale).toMatchObject({ type: 'time', minimum: new Date(2025, 0, 15).getTime() })
    expect(scene.plot.analyticalLayers.some((layer) => layer.kind === 'reference' && layer.axis === 'diagonal')).toBe(false)
    const resolved = resolveNativeXYScene(scene), guide = resolved.geometry.guides['size-scale']
    expect(guide.x).toBeGreaterThanOrEqual(resolved.geometry.plot.x)
    expect(guide.y).toBeGreaterThanOrEqual(resolved.geometry.plot.y)
  })

  it.each(['scatter', 'bubble'] as const)('anchors %s Y labels to the common edge without narrowing the plot for X labels', (kind) => {
    const left = resolveNativeXYScene(compileNativeXYScene(table, config(kind, { scatterSizeField: kind === 'bubble' ? 'size' : '', yAxisPosition: 'left' })))
    const leftRail = left.geometry.reservations['axis:y']
    expect(left.geometry.reservations['axis:x-edge-left']).toBeUndefined()
    expect(left.geometry.reservations['axis:x-edge-right']).toBeUndefined()
    expect(left.geometry.plot.x).toBe(left.geometry.content.x + leftRail.width)
    expect(leftRail.width).toBe(left.plot.yAxis.labels.size + left.plot.yAxis.labels.gap)
    expect(Math.abs(left.geometry.plot.x + left.geometry.plot.width - left.geometry.content.x - left.geometry.content.width)).toBeLessThanOrEqual(1)

    const right = resolveNativeXYScene(compileNativeXYScene(table, config(kind, { scatterSizeField: kind === 'bubble' ? 'size' : '', yAxisPosition: 'right' })))
    const rightRail = right.geometry.reservations['axis:y']
    expect(right.geometry.plot.x).toBe(right.geometry.content.x)
    expect(right.geometry.plot.x + right.geometry.plot.width + rightRail.width).toBe(right.geometry.content.x + right.geometry.content.width)
  })

  it('centralizes label and bubble-field inference and preserves validation messages', () => {
    expect(inferScatterLabelField(table, 'x', ['y'], 'size', 'group')).toBe('label')
    expect(inferBubbleSizeField(table, 'x', ['y'], 'size')).toBe('size')
    expect(inferBubbleSizeField(table, 'x', ['y'], 'y')).toBe('size')
    expect(validateNativeXYMapping(table, config('bubble'))).toMatchObject({ ok: false, errors: [{ field: 'scatterSizeField', message: 'Выберите числовую колонку для размера пузырька.' }] })
  })
})
