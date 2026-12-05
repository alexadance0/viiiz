import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeDistributionScene, type NativeDistributionKind } from './compiler'
import { resolveNativeDistributionScene } from './layout'

const table: DataTable = { name: 'layout', columns: ['group', 'value'], rows: [1, 1, 1, 1, 2, 2].map((value, index) => ({ group: index % 2 ? 'B' : 'A', value })) }
const config = (kind: NativeDistributionKind, overrides: Partial<ChartConfig> = {}): ChartConfig => ({ ...createDefaultChartConfig(), kind, xField: 'group', yField: 'value', yFields: ['value'], aggregation: 'none', canvasWidth: 640, canvasHeight: 420, ...overrides })

describe('native Distribution layout', () => {
  it('maps semantic orientation once and resolves deterministic jitter pixels', () => {
    const horizontal = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('jitter-plot', { distributionGroupField: 'group', distributionOrientation: 'horizontal' })))
    const again = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('jitter-plot', { distributionGroupField: 'group', distributionOrientation: 'horizontal' })))
    expect(horizontal.distributionGeometry.marks.map((mark) => [mark.x, mark.y])).toEqual(again.distributionGeometry.marks.map((mark) => [mark.x, mark.y]))
    const vertical = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('jitter-plot', { distributionGroupField: 'group', distributionOrientation: 'vertical' })))
    expect(horizontal.distributionGeometry.marks[0].valuePixel).toBe(horizontal.distributionGeometry.marks[0].x)
    expect(vertical.distributionGeometry.marks[0].valuePixel).toBe(vertical.distributionGeometry.marks[0].y)
  })

  it('places the first horizontal lane at the same top-side coordinate for native points and resolved shapes', () => {
    const measures: DataTable = { name: 'lanes', columns: ['first', 'second'], rows: [{ first: 1, second: 2 }] }
    const scene = resolveNativeDistributionScene(compileNativeDistributionScene(measures, { ...config('raincloud'), yField: 'first', yFields: ['first', 'second'], distributionOrientation: 'horizontal' }))
    const first = scene.distributionGeometry.marks.find((mark) => mark.groupId === scene.plot.groups[0].id)!
    const second = scene.distributionGeometry.marks.find((mark) => mark.groupId === scene.plot.groups[1].id)!
    expect(first.laneCenterPixel).toBeLessThan(second.laneCenterPixel)
    expect(first.laneCoordinate).toBeCloseTo(scene.plot.groups[0].subgroupIndex + first.crossOffsetPixel / scene.distributionGeometry.laneBand)
  })

  it('packs all groups sharing a lane as one beeswarm cloud', () => {
    const scene = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('beeswarm', { distributionGroupField: 'group', distributionPointSize: 10 })))
    const sameValue = scene.distributionGeometry.marks.filter((mark) => mark.mark.value === 1)
    expect(new Set(sameValue.map((mark) => mark.crossOffsetPixel)).size).toBe(sameValue.length)
    expect(Math.max(...sameValue.map((mark) => Math.abs(mark.crossOffsetPixel)))).toBeLessThanOrEqual(scene.distributionGeometry.laneBand * scene.plot.widthRatio / 2)
  })

  it('resolves semantic lane grid and compact/full lane bounds for every grid combination', () => {
    for (const distributionOrientation of ['horizontal', 'vertical'] as const) for (const showHorizontalGrid of [false, true]) for (const showVerticalGrid of [false, true]) {
      const scene = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('strip-plot', { distributionOrientation, showHorizontalGrid, showVerticalGrid })))
      const laneVisible = distributionOrientation === 'horizontal' ? showHorizontalGrid : showVerticalGrid
      expect(scene.distributionGeometry.laneGrid).toHaveLength(laneVisible ? 1 : 0)
      expect(scene.plot.laneDomain).toEqual(showHorizontalGrid && showVerticalGrid ? { min: -1, max: 1, interval: 1 } : { min: -1, max: 1, interval: .5 })
    }
  })

  it('measures long lane labels and resolves barcode and summary endpoints before rendering', () => {
    const short = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('barcode-plot', { distributionShowMedian: true })))
    const longTable: DataTable = { name: 'long', columns: ['A very long semantic lane label'], rows: [{ 'A very long semantic lane label': 1 }] }
    const long = resolveNativeDistributionScene(compileNativeDistributionScene(longTable, { ...config('barcode-plot'), yField: longTable.columns[0], yFields: longTable.columns }))
    expect(long.geometry.plot.x).toBeGreaterThan(short.geometry.plot.x)
    expect(short.distributionGeometry.marks.every((mark) => mark.line)).toBe(true)
    expect(short.distributionGeometry.summaries).toHaveLength(1)
  })

  it('resolves box, half-side, raincloud and ridge geometry in both orientations', () => {
    for (const distributionOrientation of ['horizontal', 'vertical'] as const) {
      const box = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('boxplot', { distributionOrientation })))
      expect(box.distributionGeometry.boxShapes[0].box.width).toBeGreaterThan(0)
      expect(box.distributionGeometry.boxShapes[0].box.height).toBeGreaterThan(0)
      const first = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('violinplot', { distributionOrientation, distributionViolinMode: 'half', distributionViolinHalfSide: 'first' })))
      const second = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('violinplot', { distributionOrientation, distributionViolinMode: 'half', distributionViolinHalfSide: 'second' })))
      const firstShape = first.distributionGeometry.densityShapes[0], secondShape = second.distributionGeometry.densityShapes[0]
      const center = distributionOrientation === 'horizontal' ? firstShape.baseline?.y1 ?? first.distributionGeometry.marks[0]?.laneCenterPixel : firstShape.baseline?.x1 ?? first.distributionGeometry.marks[0]?.laneCenterPixel
      const full = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('violinplot', { distributionOrientation })))
      const fullShape = full.distributionGeometry.densityShapes[0]
      expect(fullShape.outline).toEqual(fullShape.polygon)
      expect(firstShape.polygon).not.toEqual(secondShape.polygon)
      expect(center).toBeDefined()
      const rain = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('raincloud', { distributionOrientation })))
      expect(rain.distributionGeometry.densitySummaries).toHaveLength(1)
      const separate = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('raincloud', { distributionOrientation, distributionRaincloudPointMode: 'separate' })))
      expect(Math.abs(separate.distributionGeometry.marks[0].crossOffsetPixel)).toBeGreaterThan(Math.abs(rain.distributionGeometry.marks[0].crossOffsetPixel))
      const ridge = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('ridgeline', { distributionOrientation, showHorizontalGrid: true, showVerticalGrid: true })))
      const baseline = ridge.distributionGeometry.densityShapes[0].baseline!
      const lane = ridge.distributionGeometry.laneLabels[0]
      expect(distributionOrientation === 'horizontal' ? baseline.y1 : baseline.x1).toBeCloseTo(lane.coordinate, 6)
      const extent = ridge.plot.layers.find((layer) => layer.kind === 'density')!.groups[0].widthRatio
      const padding = distributionOrientation === 'horizontal' ? -ridge.plot.laneDomain.min : ridge.plot.laneDomain.max - ridge.plot.lanes.length + 1
      expect(padding).toBeCloseTo(extent)
      const grid = ridge.distributionGeometry.laneGrid[0]
      expect(distributionOrientation === 'horizontal' ? grid.y1 : grid.x1).toBeCloseTo(lane.coordinate, 6)
    }
  })

  it('resolves Histogram and KDE geometry on continuous axes in both orientations', () => {
    for (const distributionOrientation of ['horizontal', 'vertical'] as const) {
      const histogram = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('histogram', { distributionOrientation, distributionBinCount: 4, distributionShowMedian: true })))
      expect(histogram.distributionGeometry.frequencyBins).toHaveLength(4)
      expect(histogram.distributionGeometry.frequencyBins.every((bin) => bin.rect.width >= 0 && bin.rect.height >= 0)).toBe(true)
      expect(histogram.distributionGeometry.frequencySummaries).toHaveLength(1)
      const kde = resolveNativeDistributionScene(compileNativeDistributionScene(table, config('kde-plot', { distributionOrientation })))
      expect(kde.distributionGeometry.frequencyCurves[0].points).toHaveLength(121)
      expect(kde.distributionGeometry.frequencyCurves[0].polygon).toHaveLength(123)
      expect(kde.geometry.axes).toHaveProperty('frequency')
    }
  })
})
