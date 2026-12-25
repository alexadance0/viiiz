import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chartElementColor, chartValueLabelSelections, getChartPlugin } from '../../../core/chartRegistry'
import type { ChartConfig, DataTable } from '../../../core/types'
import { lineAreaFixtures } from '../../../test-fixtures/charts/lineArea'
import { seasonalTrendConfig, seasonalTrendTable } from '../../../test-fixtures/charts/specializedTrends'
import { indexedTrendConfig, indexedTrendTable } from '../../../test-fixtures/charts/specializedTrends'
import { resolveNativeCartesianScene } from '../../chart-types/bar/layout'
import { NATIVE_LINE_KINDS } from '../../chart-types/line/compiler'
import { NATIVE_AREA_KINDS } from '../../chart-types/area/compiler'
import { renderScene } from './renderScene'
import { nativeMarkSelections } from '../../../entities/chart/model/sceneVisitors'

function resolve(kind: 'bar' | 'line' | 'area', categories: Array<string | Date>, overrides: Partial<ChartConfig> = {}) {
  const source = lineAreaFixtures[0]
  const table: DataTable = { name: 'axis-alignment', columns: ['period', 'first'], rows: categories.map((period, index) => ({ period, first: index + 1 })) }
  const scene = getChartPlugin(kind).compile(table, { ...source.config, kind, ...overrides })
  return resolveNativeCartesianScene(scene)
}

describe('native ECharts line and area adapter', () => {
  it('adds the above-grid Y label gap only between labels and plot', () => {
    const settings = { valueAxisLabelPlacement: 'above-grid' as const, showYAxisLabels: true, yAxisPosition: 'left' as const }
    const small = resolve('line', ['A', 'B', 'C'], { ...settings, yAxisLabelGap: 10 })
    const large = resolve('line', ['A', 'B', 'C'], { ...settings, yAxisLabelGap: 50 })
    expect(large.geometry.plot.x - small.geometry.plot.x).toBeCloseTo(40)
    const axis = renderScene(large).yAxis as { axisLabel: { margin: number } }
    expect(axis.axisLabel.margin).toBe(large.plot.valueAxis.labels.size + 50)
  })
  it('keeps label padding with manual dates without showing observations outside the selected period', () => {
    const table: DataTable = { name: 'date range', columns: ['period', 'first'], rows: [1, 11, 21, 31].map((day, index) => ({ period: new Date(2025, 0, day), first: index * 10 })) }
    const config = { ...lineAreaFixtures[0].config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-06', xAxisMax: '2025-01-26', showValues: true, valueLabelMode: 'ends' as const, missingMode: 'connect' as const }
    const scene = resolveNativeCartesianScene(getChartPlugin('line').compile(table, config))
    if (scene.plot.kind !== 'line') throw new Error('Expected a line plot')
    expect(scene.plot.categoryAxis.pointInset).toBeGreaterThan(0)
    const seriesId = scene.plot.series[0].id
    const option = renderScene(scene) as { series: Array<{ id?: string; data: Array<{ value: [number, number | null] }> }> }
    const data = option.series.find((series) => series.id === seriesId)!.data
    expect(data.map((point) => point.value[0])).toEqual([+new Date(2025, 0, 6), +new Date(2025, 0, 11), +new Date(2025, 0, 21), +new Date(2025, 0, 26)])
    expect(data.map((point) => point.value[1])).toEqual([5, 10, 20, 25])
  })
  it('reserves the widest actual endpoint pair after accounting for the point inset', () => {
    const source = lineAreaFixtures[0]
    const table: DataTable = { name: 'pairs', columns: ['period', 'first', 'second'], rows: [{ period: 'A', first: 987654321, second: 1 }, { period: 'B', first: 100, second: 2 }] }
    const config = { ...source.config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first', 'second'], yAxisPosition: 'right' as const, showDirectLabels: true, showValues: true, valueLabelMode: 'ends' as const, valueLabelEnds: 'first' as const, numberDecimals: 0 as const }
    const width = (seriesStyles: ChartConfig['seriesStyles'], sharedXPointInset = 0) => {
      const scene = resolveNativeCartesianScene(getChartPlugin('line').compile(table, { ...config, seriesStyles, sharedXPointInset }))
      return scene.geometry.reservations['guide:direct-series']?.width ?? 0
    }
    const separate = { first: { legendLabel: 'A' }, second: { legendLabel: 'Очень длинное название ряда' } }
    const combined = { first: { legendLabel: 'Очень длинное название ряда' }, second: { legendLabel: 'A' } }
    expect(width(separate)).toBeLessThan(width(combined))
    expect(width(separate, .2)).toBeLessThan(width(separate, 0))
  })
  it('moves a direct label only when a visible lateral endpoint label needs room', () => {
    const source = lineAreaFixtures[0]
    const table: DataTable = { name: 'values', columns: ['period', 'first'], rows: [{ period: 'A', first: 12 }, { period: 'B', first: 12345 }] }
    const config = { ...source.config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first'], showDirectLabels: true, showValues: true, valueLabelMode: 'ends' as const, valueLabelEnds: 'last' as const }
    const distance = (patch: Partial<ChartConfig>) => {
      const option = renderScene(getChartPlugin('line').compile(table, { ...config, ...patch })) as { series: Array<{ name: string; endLabel?: { distance?: number } }> }
      return option.series.find((item) => item.name === 'first')?.endLabel?.distance ?? 0
    }
    expect(distance({ numberSuffix: ' длинная единица' })).toBeGreaterThan(distance({ numberSuffix: '' }))
    expect(distance({ showValues: false, numberSuffix: ' длинная единица' })).toBe(distance({ showValues: false, numberSuffix: '' }))
  })
  it('anchors a direct series label to the last visible observation', () => {
    const table: DataTable = { name: 'date range', columns: ['period', 'first'], rows: [1, 11, 21, 31].map((day, index) => ({ period: new Date(2025, 0, day), first: index + 1 })) }
    const config = { ...lineAreaFixtures[0].config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first'], xAxisMin: '2025-01-06', xAxisMax: '2025-01-26', showDirectLabels: true }
    const option = renderScene(getChartPlugin('line').compile(table, config)) as { series: Array<{ name?: string; data: Array<{ directLegendLabel?: boolean; value: [number, number] }> }> }
    const label = option.series.find((item) => item.name?.startsWith('__point-direct-label:'))
    expect(label?.data[0].value[0]).toBe(+new Date(2025, 0, 21))
  })
  it.each(['bar', 'line', 'area'] as const)('uses only full %s intervals for ticks, grid lines and labels', (kind) => {
    const axisAt = (max: number) => {
      const scene = resolve(kind, ['a', 'b'], { yAxisMin: 0.1, yAxisMax: max, yAxisStep: 0.2 })
      return renderScene(scene).yAxis
    }
    expect(axisAt(0.74)).toMatchObject({
      max: 0.74, interval: 0.2, axisTick: { customValues: [0.1, 0.3, 0.5, 0.7] }, axisLabel: { customValues: [0.1, 0.3, 0.5, 0.7] },
    })
    expect(axisAt(0.7)).toMatchObject({ axisTick: { customValues: null }, axisLabel: { customValues: null } })
  })

  it('preserves aligned numeric-category bounds instead of shrinking them again for labels', () => {
    const source = lineAreaFixtures[0]
    const table: DataTable = { name: 'years', columns: ['period', 'first'], rows: [{ period: 2000, first: 30000 }, { period: 2020, first: 75000 }] }
    const config = { ...source.config, kind: 'line' as const, xField: 'period', yField: 'first', yFields: ['first'], minimumPlotInsets: { top: 100, left: 80, right: 30, bottom: 60 } }
    const option = renderScene(getChartPlugin('line').compile(table, config))
    expect(option.grid).toMatchObject({ containLabel: false, outerBoundsMode: 'none' })
  })
  it.each([['area', [30, 10]], ['stacked-area', [30, 70]]] as const)('anchors %s series names at the center of the visible fill', (kind, expected) => {
    const fixture = lineAreaFixtures[0]
    const table = { name: 'Area label anchors', columns: ['period', 'first', 'second'], rows: [
      { period: 'A', first: 40, second: 15 }, { period: 'B', first: 60, second: 20 },
    ] }
    const option = getChartPlugin(kind).buildOption(table, { ...fixture.config, kind, xField: 'period', yField: 'first', yFields: ['first', 'second'], yAxisPosition: 'left', showDirectLabels: true }) as {
      series: Array<{ name: string; data: Array<{ value: [unknown, number]; label?: { position: string } }> }>
    }
    const anchors = option.series.filter((series) => series.name.startsWith('__point-direct-label:'))
    expect(anchors.map((series) => series.data[0].value[1])).toEqual(expected)
    expect(anchors.every((series) => series.data[0].label?.position === 'right')).toBe(true)
  })

  it('keeps spline tangents natural instead of horizontal at every sample', () => {
    const fixture = lineAreaFixtures[0]
    const option = renderScene(getChartPlugin('spline').compile(fixture.table, { ...fixture.config, kind: 'spline' })) as { series: Array<{ type: string; smooth?: number; smoothMonotone?: string }> }
    for (const series of option.series.filter((item) => item.type === 'line')) {
      expect(series.smooth).toBe(.45)
      expect(series.smoothMonotone).toBeUndefined()
    }
  })
  it.each([...NATIVE_LINE_KINDS, ...NATIVE_AREA_KINDS])('%s never reaches the legacy builder', (kind) => {
    const fixture = lineAreaFixtures[10]
    const table = kind === 'seasonal-line' ? { ...fixture.table, rows: [...fixture.table.rows, ...fixture.table.rows.map((row) => ({ ...row, period: new Date((row.period as Date).getFullYear() + 1, (row.period as Date).getMonth(), 1) }))] } : fixture.table
    const plugin = getChartPlugin(kind), original = plugin.buildOption
    plugin.buildOption = () => { throw new Error('legacy builder reached') }
    try {
      const config = { ...fixture.config, kind, showValues: true, ...(kind === 'indexed-line' ? { indexBaseXValue: `date:${(table.rows[0].period as Date).toISOString()}` } : {}), ...(kind === 'seasonal-line' ? { seasonalAccentYears: ['2026'] } : {}) }
      const scene = plugin.compile(table, config)
      expect(() => renderScene(scene)).not.toThrow()
      const selections = nativeMarkSelections(scene)
      expect(selections).not.toHaveLength(0)
      expect(chartElementColor(table, config, selections[0].legacyKey)).toBeTruthy()
      expect(chartValueLabelSelections(table, config)).not.toHaveLength(0)
    } finally { plugin.buildOption = original }
  })

  it('dispatches from semantic plot kind and preserves authoritative geometry', () => {
    const source = lineAreaFixtures[16]
    const scene = getChartPlugin(source.config.kind).compile(source.table, source.config)
    const resolved = resolveNativeCartesianScene(scene)
    const option = renderScene(resolved) as { grid: Record<string, number | boolean>; xAxis: { boundaryGap: boolean | number[] }; series: Array<{ areaStyle?: unknown }> }
    expect(option.grid).toEqual({ left: resolved.geometry.plot.x, top: resolved.geometry.plot.y, right: resolved.geometry.canvas.width - resolved.geometry.plot.x - resolved.geometry.plot.width, bottom: resolved.geometry.canvas.height - resolved.geometry.plot.y - resolved.geometry.plot.height, containLabel: false, outerBoundsMode: resolved.plot.categories.every((category) => typeof category.value === 'string') ? 'none' : 'auto' })
    expect(option.xAxis).toMatchObject({ type: 'value', boundaryGap: [0, 0] })
    expect(option.series[0].areaStyle).toBeTruthy()
  })

  it('anchors Bar and Line left value-label rails to the same document edge', () => {
    const bar = resolve('bar', ['Alpha', 'Beta', 'Gamma'])
    const line = resolve('line', ['Alpha', 'Beta', 'Gamma'])
    expect(line.geometry.axes.value.x).toBe(bar.geometry.axes.value.x)
    expect(line.geometry.axes.value.x).toBe(line.geometry.content.x)
  })

  it.each([
    ['bottom', 'left'],
    ['top', 'left'],
    ['bottom', 'right'],
  ] as const)('keeps point-axis edge overflow local with X %s and Y %s', (xAxisPosition, yAxisPosition) => {
    const scene = resolve('line', ['A very long first date label', 'Middle', 'A very long final date label'], { xAxisPosition, yAxisPosition })
    expect(scene.geometry.reservations['axis:category-edge-left']).toBeUndefined()
    expect(scene.geometry.reservations['axis:category-edge']).toBeUndefined()
    if (yAxisPosition === 'left') expect(scene.geometry.axes.value.x).toBe(scene.geometry.content.x)
    else expect(scene.geometry.axes.value.x + scene.geometry.axes.value.width).toBe(scene.geometry.content.x + scene.geometry.content.width)
    for (const category of scene.plot.categories) {
      const bounds = scene.geometry.elements[`category-label:${category.id}`]
      expect(bounds.x).toBeGreaterThanOrEqual(scene.geometry.content.x)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(scene.geometry.content.x + scene.geometry.content.width)
    }
  })

  it.each([
    ['short', ['A', 'B', 'C'], {}],
    ['long dates', [new Date(2025, 0, 1), new Date(2025, 1, 1), new Date(2025, 11, 1)], { dateLabelFormat: 'month-context-ru' }],
    ['multiline', ['First\nline', 'Middle', 'Last\nline'], { xAxisLabelOverflow: 'wrap' }],
    ['rotated', ['First category', 'Middle category', 'Last category'], { xAxisLabelRotate: 45 }],
  ] as const)('does not let %s X labels move the Y rail or plot origin', (_name, categories, overrides) => {
    const reference = resolve('line', ['A', 'B', 'C'])
    const scene = resolve('line', [...categories], overrides)
    expect(scene.geometry.axes.value.x).toBe(reference.geometry.axes.value.x)
    expect(scene.geometry.plot.x).toBe(reference.geometry.plot.x)
  })

  it('centers a stacked left guide in its layer without replacing values', () => {
    const fixture = lineAreaFixtures[0]
    const table: DataTable = { name: 'stack', columns: ['period', 'first', 'second'], rows: [{ period: 'Alpha', first: 10, second: 20 }] }
    const config: ChartConfig = { ...fixture.config, kind: 'stacked-area', yFields: ['first', 'second'], showValues: true, showDirectLabels: true, yAxisPosition: 'right' }
    const option = renderScene(getChartPlugin('stacked-area').compile(table, config)) as { series: Array<{ name: string; data: Array<{ value: unknown; label?: { formatter: string } }> }> }
    expect(option.series.find((series) => series.name === 'second')?.data[0].value).toEqual([0, 20])
    expect(option.series.find((series) => series.name.startsWith('__point-direct-label:second'))?.data[0].value).toEqual([0, 20])
  })

  it('uses the same shared edge contract for Area and keeps value labels rail-aligned', () => {
    for (const kind of ['line', 'area'] as const) {
      const scene = resolve(kind, ['Long first category', 'Middle', 'Long last category'])
      const option = renderScene(scene) as { grid: { left: number }; yAxis: { axisLabel: { align: string } } }
      expect(scene.geometry.axes.value.x).toBe(scene.geometry.content.x)
      expect(option.grid.left).toBe(scene.geometry.plot.x)
      expect(option.yAxis.axisLabel.align).toBe('left')
    }
  })

  it('renders Seasonal presentation and direct identification from semantic fields', () => {
    const scene = getChartPlugin('seasonal-line').compile(seasonalTrendTable, { ...seasonalTrendConfig, showLegend: false, showDirectLabels: true })
    const option = renderScene(scene) as { series: Array<{ name: string; z?: number; lineStyle?: { color?: string; opacity?: number }; endLabel?: { formatter?: string } }> }
    expect(option.series.find((series) => series.name === '2023')).toMatchObject({ lineStyle: { color: '#d9d7df', opacity: .45 } })
    expect(option.series.find((series) => series.name === '2024')).toMatchObject({ z: 1001, lineStyle: { color: seasonalTrendConfig.color, opacity: 1 }, endLabel: { formatter: '{name|2024}' } })
    expect(option.series.find((series) => series.name === '2023')).toMatchObject({
      endLabel: { show: false }, emphasis: { endLabel: { show: false } }, select: { endLabel: { show: false } },
    })
  })

  it('renders indexed values consistently in marks, labels, tooltip metadata, and zero line', () => {
    const scene = getChartPlugin('indexed-line').compile(indexedTrendTable, { ...indexedTrendConfig, showValues: true, showZeroLine: true })
    const option = renderScene(scene) as { series: Array<{ name: string; markLine?: unknown; data: Array<{ value?: number | null; displayValue?: string; label?: { formatter?: string } }> }> }
    const series = option.series.find((item) => item.name === 'value')!
    expect(series.data.map((point) => Array.isArray(point.value) ? point.value[1] : point.value)).toEqual([100, 150, null, 50])
    expect(series.data[0]).toMatchObject({ displayValue: '100', label: { formatter: '100' } })
    expect(series.markLine).toBeTruthy()
  })

  it('renders legend labels from the semantic guide without changing series identity', () => {
    const scene = getChartPlugin('indexed-line').compile(indexedTrendTable, { ...indexedTrendConfig, showLegend: true, showDirectLabels: false, seriesStyles: { value: { legendLabel: 'Индекс' } } })
    const option = renderScene(scene) as { legend: { formatter: (name: string) => string }; series: Array<{ name: string }> }
    expect(option.series.some((series) => series.name === 'value')).toBe(true)
    expect(option.legend.formatter('value')).toBe('Индекс')
  })

  it('styles a generic categorical group item without a fake series', () => {
    const scene = getChartPlugin('indexed-line').compile(indexedTrendTable, {
      ...indexedTrendConfig, showLegend: true, showDirectLabels: false,
      canvasTextOverrides: { [JSON.stringify(['legend', 'item', 'legend:group:test'])]: { style: { weight: 700 } } },
    })
    if (scene.plot.kind !== 'line') throw new Error('Expected native line plot')
    const guide = scene.guides.find((item) => item.kind === 'categorical-legend')!
    guide.items = [{ id: 'legend:group:test', label: 'Группа', visible: true, color: '#778899', target: { kind: 'group', seriesIds: [scene.plot.series[0].id] } }]
    const option = renderScene(scene) as { legend: { data: Array<{ name: string }> }; graphic: Array<{ id?: string; children?: Array<{ style?: { fill?: string; text?: string } }> }>; series: Array<{ name: string }> }
    expect(option.legend.data).toEqual([])
    expect(option.graphic).toContainEqual(expect.objectContaining({
      id: 'categorical-legend:legend:group:test',
      children: expect.arrayContaining([
        expect.objectContaining({ style: expect.objectContaining({ stroke: '#778899' }) }),
        expect.objectContaining({ style: expect.objectContaining({ text: 'Группа', fontWeight: 700 }) }),
      ]),
    }))
    expect(option.series.some((series) => series.name === 'Группа' || series.name === 'legend:group:test')).toBe(false)
  })

  it('keeps semantic compilers free from renderer and ECharts imports', () => {
    const line = readFileSync(new URL('../../chart-types/line/compiler.ts', import.meta.url), 'utf8')
    const area = readFileSync(new URL('../../chart-types/area/compiler.ts', import.meta.url), 'utf8')
    expect(`${line}\n${area}`).not.toMatch(/echarts|renderLineAreaScene|buildOption/)
    const renderer = readFileSync(new URL('./renderLineAreaScene.ts', import.meta.url), 'utf8')
    expect(renderer).not.toMatch(/compatibilityConfig\.kind|seasonalAccentYears|seasonal-line/)
    const layout = readFileSync(new URL('../../chart-types/bar/layout.ts', import.meta.url), 'utf8')
    expect(layout).not.toMatch(/seasonalAccentYears|seasonal-line/)
  })

  it('keeps migrated specialized families explicitly native', () => {
  })
})
