import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { autoColorBoundary, colorCategories, colorCategoriesWithPalette, createColorEncoding, defaultColorThresholds, intervalPalette, MAX_COLOR_INTERVALS, segmentColorStops, updateColorThresholds } from './colorEncoding'
import { getChartPlugin } from './chartRegistry'
import { renderScene } from '../features/chart-renderer/echarts/renderScene'
import type { ChartConfig, DataTable } from './types'

const table: DataTable = { name: 'colors', columns: ['country', 'value', 'group', 'ratio'], rows: [
  { country: 'US', value: 20, group: 'High', ratio: 0 }, { country: 'FR', value: 30, group: 'Low', ratio: 2 }, { country: 'JP', value: 40, group: 'High', ratio: null },
] }
const config: ChartConfig = { ...createDefaultChartConfig(), xField: 'country', yField: 'value', yFields: ['value'], showLegend: true, colorEncoding: { mode: 'categories', field: 'group', categories: [{ value: 'Low', label: 'Низкая', color: '#168a72' }, { value: 'High', label: 'Высокая', color: '#1923e3' }], missingPattern: 'diagonal' } }

describe('data color encoding', () => {
  it.each(['line', 'bar', 'scatter', 'connected-scatter'] as const)('applies the numeric color domain to %s', (kind) => {
    const data: DataTable = { name: 'metrics', columns: ['x', 'value', 'metric'], rows: [
      { x: 1, value: 30, metric: -4 }, { x: 2, value: 20, metric: 10 },
      { x: 3, value: 10, metric: 1000 }, { x: 4, value: 15, metric: 10000 },
    ] }
    const geometry = { ...config, kind, xField: 'x', xAxisMax: '3', aggregation: 'none' as const }
    const scale = { mode: 'log' as const, min: 1, max: 10000 }
    const colorEncoding = {
      mode: 'bins' as const, field: 'metric', thresholds: [10, 1000], numericScale: scale,
      lineTransition: 'hard' as const, binColors: ['#000000', '#888888', '#ffffff'],
    }
    const plugin = getChartPlugin(kind)
    const scene = plugin.compile(data, { ...geometry, colorEncoding })
    const guide = scene.guides.find((entry) => entry.kind === 'color-scale')
    expect(guide).toMatchObject({ minimum: 1, maximum: 10000, segments: [
      { fromOffset: 0, toOffset: .25 }, { fromOffset: .25, toOffset: .75 }, { fromOffset: .75, toOffset: 1 },
    ] })
    const auto = { ...colorEncoding, numericScale: { mode: 'symlog' as const } }
    expect(plugin.compile(data, { ...geometry, colorEncoding: auto }).guides.find((entry) => entry.kind === 'color-scale'))
      .toMatchObject({ minimum: -4, maximum: 1000 })
  })

  it('samples a logarithmic connector smoothly in both directions at the same data values', () => {
    const scale = { mode: 'log' as const, hard: false, missingColor: '#bbb', anchors: [{ value: 1, color: '#000000' }, { value: 1e8, color: '#ffffff' }] }
    const ascending = segmentColorStops(1, 1e8, scale)
    const descending = segmentColorStops(1e8, 1, scale)
    expect(ascending[1]).toMatchObject({ color: '#202020' })
    expect(ascending[1].value).toBeCloseTo(9 / (1e8 - 1), 12)
    expect(descending.map(({ color }) => color)).toEqual(ascending.map(({ color }) => color).reverse())
    expect(segmentColorStops(1, 1e8, scale, Math.log10)[1]).toMatchObject({ value: .125, color: '#202020' })
  })
  it('spreads numerical interval colors across the palette without cycling', () => {
    const colors = intervalPalette(['#1923e3', '#ffffff'], 13)
    expect(new Set(colors).size).toBe(13)
    expect(colors[0]).toBe('#1923e3')
    expect(colors.at(-1)).toBe('#ffffff')
  })
  it('uses upper interval colors exactly on hard line thresholds and retains discrete legend segments', () => {
    const encoding = createColorEncoding(table, { ...config, colorEncoding: {
      mode: 'bins', field: 'ratio', thresholds: [0], binColors: ['#1923e3', '#168a72'], lineTransition: 'hard',
    } }, 'line')
    expect(encoding.resolve([], -.001).color).toBe('#1923e3')
    expect(encoding.resolve([], 0).color).toBe('#168a72')
    expect(encoding.anchors).toEqual([{ value: 0, color: '#1923e3' }, { value: 0, color: '#168a72' }])
    expect(encoding.legend()).toMatchObject({ segments: [{ from: -1, to: 0, color: '#1923e3' }, { from: 0, to: 1, color: '#168a72' }] })
  })
  it('interpolates colors for bars while still aggregating the selected color metric', () => {
    const colorEncoding = {
      mode: 'bins' as const, field: 'ratio', thresholds: [0], binColors: ['#000000', '#ffffff'],
    }
    const bars = { ...config, aggregation: 'average' as const, colorEncoding }
    const rows = [{ ratio: -1 }, { ratio: 1 }]
    expect(createColorEncoding(table, bars, 'bar').resolve(rows, -1).color).toBe('#ffffff')
    const smooth = createColorEncoding(table, { ...bars, colorEncoding: { ...colorEncoding, barTransition: 'smooth' } }, 'bar')
    expect(smooth.resolve(rows, -1).color).toBe('#808080')
    expect(smooth.legend()).toMatchObject({ kind: 'color-scale', stops: [
      { offset: .25, color: '#000000' }, { offset: .75, color: '#ffffff' },
    ] })
  })
  it('calculates the requested number of intervals, even for constant or nearly equal values', () => {
    expect(defaultColorThresholds(table, 'value', 5)).toEqual([24, 28, 32, 36])
    for (const values of [[75], [75, 75.000001], [75, 75 + Number.EPSILON * 64], []]) {
      const source = { ...table, rows: values.map((value) => ({ value })) }
      const bounds = defaultColorThresholds(source, 'value', MAX_COLOR_INTERVALS)
      expect(bounds).toHaveLength(MAX_COLOR_INTERVALS - 1)
      expect(bounds.every((value, index) => Number.isFinite(value) && (index === 0 || value > bounds[index - 1]))).toBe(true)
    }
  })
  it('rounds automatic boundaries and respects manually adjusted neighbors', () => {
    const source = { ...table, rows: [{ value: 12.684 }, { value: 48.531 }] }
    const defaults = defaultColorThresholds(source, 'value', 4)
    expect(defaults).toEqual([22.5, 30, 40])
    expect(autoColorBoundary([22.5, 33, 40], defaults, 1)).toBe(30)
    expect(autoColorBoundary([4, 6, 10], defaults, 1)).toBe(7)
    expect(autoColorBoundary([60, 65, 70], defaults, 2)).toBe(75)
  })
  it('keeps colors tied to category values across sorting and filtering, with an explicit legend order', () => {
    expect(colorCategories(table, config).map((item) => item.value)).toEqual(['Low', 'High'])
    const full = createColorEncoding(table, config), filtered = createColorEncoding({ ...table, rows: table.rows.toReversed().filter((row) => row.group === 'High') }, config)
    expect(full.resolve([table.rows[0]], 20).color).toBe(filtered.resolve([table.rows[0]], 20).color)
    full.resolve([table.rows[1]], 30)
    const legend = full.legend()
    if (legend.kind !== 'categorical-legend') throw new Error('Legend expected')
    expect(legend.items.map((item) => item.label)).toEqual(['Низкая', 'Высокая'])
  })

  it('updates automatic colors and keeps custom colors by category value', () => {
    const source: ChartConfig = { ...config, palette: ['#004411', '#004422', '#004433'], colorEncoding: {
      mode: 'categories', field: 'group', categories: [
        { value: 'Low', color: '#004411', customColor: true },
        { value: 'High', color: '#004422' },
        { value: 'Absent', color: '#ffbb00', label: 'Скрытая категория' },
      ],
    } }
    const palette = ['#ccaa11', '#ccaa22']
    const categories = colorCategoriesWithPalette(source, palette)!
    expect(categories).toEqual([
      { value: 'Low', color: '#004411', customColor: true },
      { value: 'High', color: '#ccaa22', customColor: false },
      { value: 'Absent', color: '#ffbb00', customColor: true, label: 'Скрытая категория' },
    ])
    const changed = { ...source, palette, colorEncoding: { ...source.colorEncoding!, categories } }
    expect(colorCategories({ ...table, rows: [{ group: 'Absent' }, ...table.rows.toReversed()] }, changed).map(({ color }) => color))
      .toEqual(['#004411', '#ccaa22', '#ffbb00'])
  })

  it('keeps the color order and moves custom labels only with identical bounds', () => {
    const encoding = {
      mode: 'bins' as const, thresholds: [0, 10, 20],
      binColors: ['#111111', '#222222', '#333333', '#444444'],
      binLabels: ['Отрицательные', 'Низкие', 'Средние', 'Высокие'],
    }
    const next = updateColorThresholds(encoding, encoding.thresholds, [-10, 0, 10, 20, 30])
    expect(next.binLabels).toEqual(['', '', 'Низкие', 'Средние', '', ''])
    const trimmed = updateColorThresholds(encoding, encoding.thresholds, [0, 20])
    expect(trimmed.binLabels).toEqual(['Отрицательные', '', 'Высокие'])
    const palette = ['#ccaa11', '#ccaa22']
    const changed = createColorEncoding(table, { ...config, palette, colorEncoding: { ...encoding, ...next } })
    expect(changed.bins.slice(0, 4).map(({ color }) => color)).toEqual(encoding.binColors)
    expect(changed.bins[2]).toMatchObject({ color: '#333333', label: 'Низкие' })
  })

  it('uses explicit numeric intervals with inclusive lower bounds, keeps zero and separates missing values', () => {
    const bins = createColorEncoding(table, { ...config, colorEncoding: { mode: 'bins', field: 'ratio', thresholds: [0, 2], binColors: ['#1923e3', '#168a72', '#e56b45'], missingPattern: 'diagonal' } })
    expect(bins.bins.map((bin) => bin.label)).toEqual(['Менее 0', 'От 0 до 2', '2 и более'])
    expect(bins.resolve([table.rows[0]], 20)).toMatchObject({ color: '#168a72', missing: false })
    expect(bins.resolve([table.rows[1]], 30)).toMatchObject({ color: '#e56b45', missing: false })
    expect(bins.resolve([table.rows[2]], 40)).toMatchObject({ missing: true, pattern: 'diagonal' })
    expect(bins.resolve([{ country: 'DE', value: 60, ratio: -1 }], 60).color).toBe('#1923e3')
    const scale = bins.legend()
    if (scale.kind !== 'color-scale') throw new Error('Discrete color scale expected')
    expect(scale.segments).toEqual([{ from: -1, to: 0, color: '#1923e3' }, { from: 0, to: 2, color: '#168a72' }, { from: 2, to: 4, color: '#e56b45' }])
    expect(scale.ticks?.map((tick) => tick.value)).toEqual([-1, 0, 2])
    expect(scale.missing).toMatchObject({ label: 'Нет данных', pattern: 'diagonal' })
  })

  it.each(['categories', 'bins'] as const)('hides missing values only from the %s map legend', (mode) => {
    const colorEncoding = mode === 'categories'
      ? { ...config.colorEncoding!, mode, field: 'group', missingColor: '#dedede', missingPattern: 'diagonal' as const }
      : { mode, field: 'ratio', thresholds: [0, 2], missingColor: '#dedede', missingPattern: 'diagonal' as const }
    const appearance: ChartConfig = { ...config, kind: 'map-world', colorEncoding }
    const original = getChartPlugin('map-world').compile(table, appearance)
    const hidden = getChartPlugin('map-world').compile(table, { ...appearance, colorEncoding: { ...colorEncoding, showMissingInLegend: false } })
    if (original.plot.kind !== 'map' || hidden.plot.kind !== 'map') throw new Error('Map expected')
    expect(hidden.plot.regions.map(({ regionId, color, colorPattern, colorLabel }) => ({ regionId, color, colorPattern, colorLabel })))
      .toEqual(original.plot.regions.map(({ regionId, color, colorPattern, colorLabel }) => ({ regionId, color, colorPattern, colorLabel })))
    const hasMissing = (guide: typeof original.guides[number]) => guide.kind === 'color-scale' ? Boolean(guide.missing) : guide.kind === 'categorical-legend' && guide.items.some(({ id }) => id === 'color:missing')
    expect(hasMissing(original.guides[0])).toBe(true)
    expect(hasMissing(hidden.guides[0])).toBe(false)
    const other = createColorEncoding(table, { ...appearance, colorEncoding: { ...colorEncoding, showMissingInLegend: false } }, 'bar')
    other.resolve([], null)
    expect(hasMissing(other.legend())).toBe(true)
  })

  it('reports conflicting categories instead of taking the first aggregated row', () => {
    expect(createColorEncoding(table, config).resolve([table.rows[0], table.rows[1]], 50)).toMatchObject({ conflict: true, label: 'Несколько категорий', pattern: 'diagonal' })
  })

  it.each(['bar', 'horizontal-bar', 'stacked-bar', 'normalized-stacked-bar'] as const)('colors %s marks without altering their numerical data', (kind) => {
    const plain = getChartPlugin(kind).compile(table, { ...config, kind, colorEncoding: undefined })
    const colored = getChartPlugin(kind).compile(table, { ...config, kind })
    if (plain.plot.kind !== 'bar' || colored.plot.kind !== 'bar') throw new Error('Bar expected')
    expect(colored.plot.series[0].marks.map((mark) => mark.value)).toEqual(plain.plot.series[0].marks.map((mark) => mark.value))
    expect(colored.plot.series[0].marks.map((mark) => mark.style.color)).toEqual(['#1923e3', '#168a72', '#1923e3'])
    const option = renderScene(colored) as { graphic: Array<{ id: string }> }
    expect(option.graphic.some((item) => item.id.startsWith('color-legend:'))).toBe(true)
  })

  it.each(['map-world', 'tilemap-world'] as const)('interpolates the selected regional metric on %s', (kind) => {
    const source: ChartConfig = { ...config, kind, colorEncoding: {
      mode: 'bins', field: 'ratio', thresholds: [0], binColors: ['#000000', '#ffffff'], missingPattern: 'diagonal',
    } }
    const region = (mapTransition: 'smooth' | 'hard') => {
      const scene = getChartPlugin(kind).compile(table, { ...source, colorEncoding: { ...source.colorEncoding!, mapTransition } })
      if (scene.plot.kind !== 'map') throw new Error('Map expected')
      return scene.plot.regions
    }
    expect(region('hard').find((item) => item.regionId === 'US')?.color).toBe('#ffffff')
    const smooth = region('smooth')
    expect(smooth.find((item) => item.regionId === 'US')?.color).toBe('#808080')
    expect(smooth.find((item) => item.regionId === 'JP')?.colorPattern).toBe('diagonal')
  })

  it('supports categorical maps without numeric measures and applies colors to aliases of one territory', () => {
    const textOnly: DataTable = { name: 'map', columns: ['country', 'group'], rows: [{ country: 'US', group: 'High' }, { country: 'France', group: 'Low' }] }
    const source = { ...config, kind: 'map-world' as const, yField: '', yFields: [] }
    expect(getChartPlugin('map-world').validate(textOnly, source).ok).toBe(true)
    const scene = getChartPlugin('map-world').compile(textOnly, source)
    if (scene.plot.kind !== 'map') throw new Error('Map expected')
    expect(scene.plot.regions.find((region) => region.regionId === 'US')).toMatchObject({ color: '#1923e3', value: null })
    expect(scene.plot.regions.find((region) => region.regionId === 'FR')).toMatchObject({ color: '#168a72', value: null })
    expect(scene.plot.regions.find((region) => region.regionId === 'JP')).toMatchObject({ colorPattern: 'diagonal', colorLabel: 'Нет данных' })
  })
})
