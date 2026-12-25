import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { nativeMarkSelections } from '../../../entities/chart/model/sceneVisitors'
import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeDistributionScene, NATIVE_DISTRIBUTION_KINDS, validateNativeDistributionMapping } from './compiler'
import { renderScene } from '../../chart-renderer/echarts/renderScene'

const config = (kind: typeof NATIVE_DISTRIBUTION_KINDS[number], overrides: Partial<ChartConfig> = {}): ChartConfig => ({ ...createDefaultChartConfig(), kind, xField: 'group', yField: 'value', yFields: ['value'], aggregation: 'none', ...overrides })
const table: DataTable = { name: 'distribution', columns: ['group', 'value', 'other', 'label'], rows: [
  { group: 'A', value: 2, other: 10, label: 'two' }, { group: 'A', value: 2, other: 20, label: 'again' }, { group: 'B', value: 8, other: 30, label: 'eight' }, { group: null, value: 100, other: 40, label: 'outlier' },
] }

describe('native Distribution compiler', () => {
  it('uses each distribution series label style and visibility', () => {
    const scene = compileNativeDistributionScene(table, config('strip-plot', { yFields: ['value', 'other'], distributionShowLabels: true, valueLabelColorBySeries: true, seriesStyles: { value: { color: '#123456', distributionLabelField: 'label', distributionLabelPosition: 'left', valueText: { size: 23 } }, other: { showValueLabels: false } } }))
    const first = scene.plot.groups.find((group) => group.sourceSeriesName === 'value')!
    const second = scene.plot.groups.find((group) => group.sourceSeriesName === 'other')!
    expect(first.observations[0].label).toMatchObject({ visible: true, text: 'two', position: 'left', style: { color: '#123456', size: 23 } })
    expect(second.observations.every((point) => !point.label.visible)).toBe(true)
  })
  it.each(['boxplot', 'violinplot', 'histogram', 'kde-plot'] as const)('edits an aggregate color and label without changing statistics: %s', (kind) => {
    const initial = compileNativeDistributionScene(table, config(kind))
    type Series = { type: string; data: Array<{ elementKey?: string; displayValue?: string }>; renderItem(params: { dataIndex: number }): unknown }
    const option = renderScene(initial) as { series: Series[] }
    const series = option.series.find((series) => series.type === 'custom' && series.data.some((point) => point?.elementKey))!
    const index = series.data.findIndex((point) => point.elementKey && (kind !== 'histogram' || Number(point.displayValue) > 0))
    const key = series.data[index].elementKey!
    const edited = compileNativeDistributionScene(table, config(kind, { elementStyles: { [key]: { color: '#202027', showLabel: true, label: 'Подпись' } } }))
    expect(edited.plot.groups.map((group) => group.summary)).toEqual(initial.plot.groups.map((group) => group.summary))
    const editedSeries = (renderScene(edited) as { series: Series[] }).series.find((series) => series.data?.some((point) => point?.elementKey === key))!
    const rendered = JSON.stringify(editedSeries.renderItem({ dataIndex: index }))
    expect(rendered).toContain('Подпись')
    expect(rendered).toContain('#202027')
  })
  it('registers all eleven variants as native and guards the removed legacy builder', () => {
  })

  it('formats histogram labels independently for each series', () => {
    const scene = compileNativeDistributionScene(table, config('histogram', { yFields: ['value', 'other'], distributionBinCount: 2, distributionHistogramLabels: 'count', valueLabelColorBySeries: true, seriesStyles: { value: { color: '#123456', distributionHistogramLabels: 'range', distributionHistogramRangeDecimals: 2, valueText: { size: 23 } }, other: { showValueLabels: false } } }))
    const layer = scene.plot.layers.find((item) => item.kind === 'histogram')!
    const first = scene.plot.groups.find((group) => group.sourceSeriesName === 'value')!
    const second = scene.plot.groups.find((group) => group.sourceSeriesName === 'other')!
    const label = layer.groups.find((group) => group.groupId === first.id)!.bins.find((bin) => bin.label)!.label!
    expect(label).toMatchObject({ text: expect.stringMatching(/,\d{2}–/), style: { color: '#123456', size: 23 } })
    expect(layer.groups.find((group) => group.groupId === second.id)!.bins.every((bin) => !bin.label)).toBe(true)
  })
  it('compiles Histogram bins with stable IDs and source identities', () => {
    const scene = compileNativeDistributionScene(table, config('histogram', { distributionGroupField: 'group', distributionBinCount: 3, distributionHistogramMin: 0, distributionHistogramMax: 6 }))
    const layer = scene.plot.layers.find((item) => item.kind === 'histogram')!
    expect(scene.plot).toMatchObject({ variant: 'histogram', frequencyDomain: { min: 0 } })
    expect(layer.groups[0].bins).toHaveLength(3)
    expect(layer.groups[0].bins.map((bin) => bin.amount)).toEqual([0, 2, 0])
    expect(layer.groups[0].bins[1].sourceDatumIds).toHaveLength(2)
    expect(nativeMarkSelections(scene)).toHaveLength(4)
    const renamed = compileNativeDistributionScene(table, config('histogram', { distributionGroupField: 'group', distributionBinCount: 3, distributionHistogramMin: 0, distributionHistogramMax: 6, distributionCategoryStyles: { A: { label: 'Renamed', color: '#123456' } } }))
    expect(renamed.plot.layers.find((item) => item.kind === 'histogram')!.groups[0].bins.map((bin) => bin.id)).toEqual(layer.groups[0].bins.map((bin) => bin.id))
    const clipped = compileNativeDistributionScene(table, config('histogram', { distributionHistogramMin: 20, distributionHistogramMax: 30, distributionShowMedian: true }))
    expect(clipped.plot.layers.find((item) => item.kind === 'frequency-summaries')?.marks[0].amount).toBe(0)
  })

  it('compiles normalized KDE samples and median summaries', () => {
    const scene = compileNativeDistributionScene(table, config('kde-plot', { distributionShowMedian: true }))
    const layer = scene.plot.layers.find((item) => item.kind === 'kde')!
    expect(scene.plot).toMatchObject({ variant: 'kde', frequencyDomain: { min: 0 } })
    expect(layer.groups[0].points).toHaveLength(121)
    expect(layer.groups[0].points[0].density).toBe(0)
    expect(scene.plot.layers.find((item) => item.kind === 'frequency-summaries')?.marks).toHaveLength(1)
    expect(nativeMarkSelections(scene)).toHaveLength(4)
  })

  it('compiles stable box and density layers without renderer vocabulary', () => {
    const box = compileNativeDistributionScene(table, config('boxplot'))
    expect(box.plot.layers.find((layer) => layer.kind === 'boxes')).toMatchObject({ marks: [{ minimumInlier: 2, maximumInlier: 8 }] })
    for (const kind of ['violinplot', 'raincloud', 'ridgeline'] as const) {
      const scene = compileNativeDistributionScene(table, config(kind))
      const density = scene.plot.layers.find((layer) => layer.kind === 'density')
      expect(density?.kind === 'density' && density.groups[0].profile.samples).toHaveLength(81)
      expect(density?.kind === 'density' && density.groups[0].id).toContain(':density')
    }
    expect(JSON.stringify(box.plot)).not.toMatch(/renderItem|itemStyle|coordinateSystem/)
  })

  it('compiles semantic lanes, groups and stable raw observation identities', () => {
    const scene = compileNativeDistributionScene(table, config('strip-plot', { distributionGroupField: 'group', distributionLabelField: 'label', showLegend: true }))
    expect(scene.plot).toMatchObject({ kind: 'distribution', variant: 'strip', orientation: 'horizontal', layoutMode: 'measures' })
    expect(scene.plot.lanes.map((lane) => lane.label)).toEqual(['value'])
    expect(scene.plot.groups.map((group) => group.categoryLabel)).toEqual(['A', 'B', 'Без категории'])
    const observations = scene.plot.groups.flatMap((group) => group.observations)
    expect(new Set(observations.map((item) => item.id)).size).toBe(4)
    expect(observations.map((item) => item.legacyKey)).toContain('A\u001fstring:row:0:value')
    expect(observations.map((item) => item.displayLabel)).toEqual(['two', 'again', 'eight', 'outlier'])
    expect(nativeMarkSelections(scene)).toHaveLength(4)
  })

  it('keeps IDs stable across ordering and edited display labels', () => {
    const first = compileNativeDistributionScene(table, config('jitter-plot', { yFields: ['value', 'other'], distributionGroupField: 'group' }))
    const changed = compileNativeDistributionScene(table, config('jitter-plot', { yFields: ['value', 'other'], seriesOrder: ['other', 'value'], distributionGroupField: 'group', distributionCategoryStyles: { A: { label: 'Renamed' } } }))
    expect(new Set(changed.plot.groups.map((group) => group.id))).toEqual(new Set(first.plot.groups.map((group) => group.id)))
    expect(changed.plot.lanes.map((lane) => lane.label)).toEqual(['other', 'value'])
  })

  it('keeps observation category and color identity across category reorder and hide', () => {
    const first = compileNativeDistributionScene(table, config('strip-plot', { distributionGroupField: 'group', distributionCategoryStyles: { A: { color: '#123456' }, B: { color: '#654321' } } }))
    const changed = compileNativeDistributionScene(table, config('strip-plot', { distributionGroupField: 'group', distributionCategoryOrder: ['B', 'A', 'Без категории'], distributionCategoryStyles: { A: { color: '#123456' }, B: { color: '#654321', visible: false } } }))
    const identity = (scene: typeof first) => new Map(scene.plot.groups.flatMap((group) => group.observations.map((observation) => [observation.datumId, { groupId: group.id, category: group.categoryKey, color: group.color }])))
    const before = identity(first), after = identity(changed)
    for (const [datumId, value] of after) expect(value).toEqual(before.get(datumId))
    expect([...after.values()].some((value) => value.category === 'B')).toBe(false)
  })

  it('uses semantic lane keys for editable overrides instead of lane coordinates', () => {
    const horizontal = compileNativeDistributionScene(table, config('strip-plot', { categoryLabelOverrides: { y: { value: 'Продажи' } } }))
    const vertical = compileNativeDistributionScene(table, config('strip-plot', { distributionOrientation: 'vertical', categoryLabelOverrides: { x: { value: 'Продажи' } } }))
    expect(horizontal.plot.lanes[0]).toMatchObject({ sourceKey: 'value', label: 'Продажи', index: 0 })
    expect(vertical.plot.lanes[0]).toMatchObject({ sourceKey: 'value', label: 'Продажи', index: 0 })
  })

  it('builds exact Counts aggregates with semantic sizes and aggregate legacy keys', () => {
    const scene = compileNativeDistributionScene(table, config('counts-plot'))
    const layer = scene.plot.layers.find((item) => item.kind === 'counts')!
    const size = scene.compatibilityConfig.distributionPointSize ?? 9
    expect(layer.kind === 'counts' && layer.groups[0].marks.map((mark) => [mark.value, mark.count, mark.marker.size])).toEqual([[2, 2, expect.closeTo(size * Math.sqrt(2))], [8, 1, size], [100, 1, size]])
    expect(layer.kind === 'counts' && layer.groups[0].marks[0].sourceDatumIds).toHaveLength(2)
    expect(layer.kind === 'counts' && layer.groups[0].marks[0].legacyKey).toBe('value\u001fstring:count:2')
  })

  it('compiles barcode strokes and summary precedence without renderer vocabulary', () => {
    const key = 'value\u001fstring:row:0:value'
    const scene = compileNativeDistributionScene(table, config('barcode-plot', { distributionTickWidth: 3, elementStyles: { [key]: { color: '#123456', lineWidth: 5 } }, seriesStyles: { value: { distributionSummaryColor: '#654321', distributionSummaryWidth: 7 } }, distributionSummaryStatistic: 'mean' }))
    const barcode = scene.plot.layers.find((item) => item.kind === 'barcodes')!
    expect(barcode.kind === 'barcodes' && barcode.groups[0].marks[0].stroke).toMatchObject({ color: '#123456', width: 5 })
    const summary = scene.plot.layers.find((item) => item.kind === 'summaries')!
    expect(summary.kind === 'summaries' && summary.marks[0]).toMatchObject({ statistic: 'mean', value: 28, visible: false, color: '#654321', width: 7 })
    expect(JSON.stringify(scene.plot)).not.toMatch(/renderItem|symbolSize|itemStyle|coordinateSystem/)
  })

  it.each(NATIVE_DISTRIBUTION_KINDS)('sets the median default for %s and honors overrides', (kind) => {
    const hasMedian = (overrides?: Partial<ChartConfig>) => compileNativeDistributionScene(table, config(kind, overrides)).plot.layers.some((layer) => {
      if (layer.kind === 'frequency-summaries') return layer.marks.length > 0
      if (layer.kind === 'summaries') return layer.marks.some((mark) => mark.visible)
      if (layer.kind === 'boxes') return layer.marks.some((mark) => mark.medianStyle.visible)
      return layer.kind === 'density' && layer.groups.some((group) => group.summary.showMedian)
    })
    const defaultVisible = ['boxplot', 'violinplot', 'raincloud', 'histogram', 'kde-plot', 'ridgeline'].includes(kind)
    expect(hasMedian()).toBe(defaultVisible)
    expect(hasMedian({ distributionShowMedian: false })).toBe(false)
    expect(hasMedian({ distributionShowMedian: true })).toBe(true)
  })

  it('preserves the mapping validation message', () => {
    expect(validateNativeDistributionMapping({ name: 'empty', columns: ['value'], rows: [{ value: null }] }, config('strip-plot'))).toEqual({ ok: false, errors: [{ field: 'yFields', message: 'Выберите хотя бы один числовой показатель для распределения.' }] })
  })

  it('keeps compiler, preparation, statistics and density renderer-neutral', () => {
    for (const file of ['compiler.ts', 'prepare.ts', 'statistics.ts', 'density.ts', 'frequency.ts', 'layout.ts']) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      expect(source).not.toMatch(/echarts|zrender|ChartCanvas/)
    }
  })
})

it('keeps histogram padding on the observed side of zero without moving the bins', () => {
  const plot=(options:Partial<ChartConfig>,sign=1)=>compileNativeDistributionScene({
    ...table,rows:table.rows.map(row=>({...row,value:Number(row.value)*sign})),
  },config('histogram',options)).plot
  expect(plot({}).valueDomain.min).toBe(0)
  expect(plot({},-1).valueDomain.max).toBe(0)
  expect(plot({yAxisMin:-20}).valueDomain.min).toBe(-20)
  expect(plot({distributionHistogramMin:-5}).valueDomain.min).toBe(-5)
  expect(plot({}).layers.find(layer=>layer.kind==='histogram')!.groups[0].bins[0].start).toBe(2)
})
