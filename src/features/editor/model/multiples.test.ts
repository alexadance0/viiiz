import { init, type EChartsOption } from 'echarts'
import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { createPanelConfig, multiplesTrackSizes, resolveMultiplesColumnWidths, resizeMultiplesTracks, resizeMultiples, resolveMultiplesPanels, resolveMultiplesRowHeights, sharedCategoryRows, sharedHeatmapScale, sharedLegendItems, type Multiples } from './multiples'
import type { ChartConfig, DataTable } from '../../../core/types'
import { getChartPlugin } from '../../../core/chartRegistry'
import { renderScene, resolveNativeScene } from '../../chart-renderer/echarts/renderScene'
import { dualAxisSettings } from '../../chart-types/dual-axis/config'
import { copyMultiplesAppearance } from './multiplesAppearance'

describe('multiples composition', () => {
  it('allocates proportional tracks and falls back to equal sizes for invalid saved weights', () => {
    expect(multiplesTrackSizes([2, 1], 2, 900)).toEqual([600, 300])
    for (const weights of [undefined, [], [1], [1, 0], [NaN, 2], [1, -1]]) expect(multiplesTrackSizes(weights, 2, 900)).toEqual([450, 450])
  })

  it('moves only the neighbouring tracks, clamps small panels and preserves total size', () => {
    const sizes = [300, 300, 200]
    expect(resizeMultiplesTracks(sizes, 0, 200)).toEqual([500, 100, 200])
    expect(resizeMultiplesTracks(sizes, 0, 10000)).toEqual([504, 96, 200])
    expect(resizeMultiplesTracks(sizes, 0, -10000)).toEqual([96, 504, 200])
    expect(resizeMultiplesTracks([30, 30], 0, 100)).toEqual([30, 30])
    expect(resizeMultiplesTracks(sizes, 2, 20)).toBe(sizes)
    expect(sizes).toEqual([300, 300, 200])
  })

  it('preserves proportions on an unchanged axis when changing the grid', () => {
    const source: Multiples = { columns: 2, rows: 2, gap: 20, panels: [null, null, null, null], columnWeights: [2, 1], rowWeights: [3, 1] }
    expect(resizeMultiples(source, 2, 3)).toMatchObject({ columnWeights: [2, 1], rowWeights: undefined })
    expect(resizeMultiples(source, 3, 2)).toMatchObject({ columnWeights: undefined, rowWeights: [3, 1] })
  })
  it('closes gaps when a smaller grid would leave a chart outside its bounds', () => {
    const config = createDefaultChartConfig()
    const first = { id: 'first', config }, second = { id: 'second', config }
    const grid = { columns: 1, rows: 3, gap: 24, panels: [null, first, second] }
    expect(resizeMultiples(grid, 1, 2)).toMatchObject({ rows: 2, panels: [first, second] })
    expect(resizeMultiples(grid, 1, 1)).toMatchObject({ rows: 2, panels: [first, second] })
    expect(resizeMultiples({ ...grid, panels: [null, first, null] }, 1, 2).panels).toEqual([null, first])
    expect(resizeMultiples(grid, 2, 3).panels).toEqual([null, first, second, null, null, null])
    expect(resizeMultiples({ ...grid, rows: 2 }, 1, 2).panels).toEqual([null, first, second])
    const tallGrid = { ...grid, rows: 7, panels: [null, null, null, null, null, first, second] }
    expect(resizeMultiples(tallGrid, 1, 7)).toEqual(tallGrid)
  })

  it('creates an independent compact chart from the existing configuration', () => {
    const original = createDefaultChartConfig()
    original.seriesStyles = { revenue: { color: '#1677a6' } }
    original.multiples = { columns: 1, rows: 1, gap: 24, panels: [] }
    const panel = createPanelConfig(original, 'Выручка')
    panel.seriesStyles.revenue.color = '#000000'
    expect(original.seriesStyles.revenue.color).toBe('#1677a6')
    expect(panel.multiples).toBeUndefined()
    expect(panel.title).toBe('Выручка')
    expect(panel.showSource).toBe(false)
    expect(panel.yFields).toEqual(original.yFields)
  })
})

const table: DataTable = { name: 'Comparison', columns: ['category', 'a', 'b'], rows: [{ category: 'Длинная категория', a: 30, b: 20 }, { category: 'Другая категория', a: 10, b: 35 }] }
const panel = (field: string, patch: Partial<ChartConfig> = {}) => ({ ...createPanelConfig(createDefaultChartConfig(), field), kind: 'horizontal-bar' as const, xField: 'category', yField: field, yFields: [field], ...patch })
const grid = (configs: ChartConfig[], patch: Partial<Multiples> = {}): Multiples => ({ columns: configs.length, rows: 1, gap: 20, panels: configs.map((config, index) => ({ id: String(index), config })), ...patch })

it('shares categorical legend entries and aligns panel edges while retaining saved panel settings', () => {
  const first = panel('a', { canvasMarginLeft: 22, showLegend: true, seriesStyles: { a: { legendLabel: 'Доля', color: '#446688' } } })
  const second = panel('a', { seriesStyles: { a: { legendLabel: 'Доля', color: '#228866' } } })
  const hidden = panel('b', { seriesStyles: { b: { showLegendItem: false } } })
  const source = grid([first, first, second, hidden], { sharedLegend: true })
  expect(sharedLegendItems(table, source)).toMatchObject([{ label: 'Доля', color: '#446688', marker: 'square' }, { label: 'Доля', color: '#228866', marker: 'square' }])
  expect(resolveMultiplesPanels(table, source, 300, 300)[0]).toMatchObject({ canvasMarginLeft: 0, showLegend: false })
  const independent = { ...source, sharedLegend: false, usePanelMargins: true }
  expect(sharedLegendItems(table, independent)).toEqual([])
  expect(resolveMultiplesPanels(table, independent, 300, 300)[0]).toMatchObject({ canvasMarginLeft: 22, showLegend: true })
})

it('shares the color domain across heatmaps and keeps local scales for different units or after disabling the legend', () => {
  const first = panel('a', { kind: 'heatmap', heatmapScaleMode: 'sequential', heatmapScaleMin: 0, heatmapScaleMax: 31, heatmapShowScale: true, numberSuffix: ' °C' })
  const second = panel('b', { kind: 'heatmap', heatmapLowColor: '#ffffff', heatmapShowScale: true, numberSuffix: ' °C' })
  const source = grid([first, second], { sharedLegend: true, sharedLegendPosition: 'bottom', sharedHeatmapAppearance: { heatmapHighColor: '#aa2222' } })
  expect(sharedHeatmapScale(table, source)?.guide).toMatchObject({
    minimum: 10, maximum: 35, position: 'bottom', colors: [first.heatmapLowColor, '#aa2222'],
  })
  expect(resolveMultiplesPanels(table, source, 300, 300)).toMatchObject([
    { heatmapShowScale: false, heatmapScaleMin: 10, heatmapScaleMax: 35, heatmapLowColor: first.heatmapLowColor, heatmapHighColor: '#aa2222' },
    { heatmapShowScale: false, heatmapScaleMin: 10, heatmapScaleMax: 35, heatmapLowColor: first.heatmapLowColor, heatmapHighColor: '#aa2222' },
  ])
  expect(resolveMultiplesPanels(table, { ...source, sharedLegend: false }, 300, 300)[0]).toMatchObject({ heatmapShowScale: true, heatmapScaleMax: 31 })
  const mixed = grid([first, { ...second, numberSuffix: '%' }], { sharedLegend: true })
  expect(sharedHeatmapScale(table, mixed)).toBeUndefined()
  expect(resolveMultiplesPanels(table, mixed, 300, 300).map((config) => config?.heatmapShowScale)).toEqual([true, true])
})

it('shares the range and unit with a manually added calendar for the same measure', () => {
  const observations: DataTable = { name: 'Temperature', columns: ['date', 'year', 'a', 'b'], rows: [
    { date: '2023-01-01', year: '2023', a: -5, b: 15 },
    { date: '2024-01-01', year: '2024', a: 12, b: 8 },
  ] }
  const manual = panel('a', { kind: 'calendar-heatmap', xField: 'date', calendarHeatmapLayout: 'month-days', numberFactor: 1000, facetFilters: [{ field: 'year', key: 'string:2023' }] })
  const existing = panel('a', { kind: 'calendar-heatmap', xField: 'date', numberSuffix: ' °C', heatmapScaleMode: 'sequential', facetFilters: [{ field: 'year', key: 'string:2024' }] })
  const composition = grid([manual, existing], { sharedLegend: true })
  const scale = sharedHeatmapScale(observations, composition)
  expect(scale?.guide).toMatchObject({ minimum: -5, maximum: 12, ticks: [{ label: '-5 °C' }, { label: '3,5 °C' }, { label: '12 °C' }] })
  const resolved = resolveMultiplesPanels(observations, composition, 400, 450)
  expect(resolved).toMatchObject([
    { heatmapShowScale: false, heatmapScaleMin: -5, heatmapScaleMax: 12, numberSuffix: ' °C', calendarHeatmapLayout: 'month-days' },
    { heatmapShowScale: false, heatmapScaleMin: -5, heatmapScaleMax: 12, numberSuffix: ' °C' },
  ])
  expect(manual.numberSuffix).toBe('')
  expect(sharedHeatmapScale(observations, grid([existing, { ...manual, xField: '' }], { sharedLegend: true }))).toBeDefined()
  for (const incompatible of [
    { ...manual, yField: 'b', yFields: ['b'] },
    { ...manual, numberOperation: 'divide' as const },
    { ...manual, numberSuffix: ' °F' },
  ]) {
    expect(sharedHeatmapScale(observations, grid([incompatible, existing], { sharedLegend: true }))).toBeUndefined()
  }
})

it('uses one waffle cell size and top edge across different totals, gaps, headings and track sizes', () => {
  const counts: DataTable = { ...table, rows: [{ category: 'A', a: 50, b: 90 }, { category: 'B', a: 27, b: 45 }] }
  const first = panel('a', { kind: 'waffle', waffleCellValue: 1, waffleGap: 2, showValues: false })
  const second = panel('b', { kind: 'waffle', waffleCellValue: 1, waffleGap: 6, title: 'Длинный заголовок '.repeat(3), showValues: false })
  const composition = grid([first, second], { equalCategorySpacing: true })
  const bounds = (config: ChartConfig) => {
    const option = getChartPlugin('waffle').buildOption(counts, config)
    return (option.nativeSelectionHits as Array<{ rect: { x: number; y: number; width: number; height: number } }>).map(({ rect }) => rect)
  }
  const [beforeFirst, beforeSecond] = resolveMultiplesPanels(counts, { ...composition, equalCategorySpacing: false }, [320, 270], 260)
  expect(bounds(beforeFirst!)[0].width).not.toBeCloseTo(bounds(beforeSecond!)[0].width)
  const [afterFirst, afterSecond] = resolveMultiplesPanels(counts, composition, [320, 270], 260)
  const [a, b] = [bounds(afterFirst!), bounds(afterSecond!)]
  expect([a.length, b.length]).toEqual([77, 135])
  expect(a[0].width).toBeCloseTo(b[0].width)
  expect(a[0].height).toBeCloseTo(b[0].height)
  expect(a[0].y).toBeCloseTo(b[0].y)
  expect(a[1].x - a[0].x).toBeCloseTo(b[1].x - b[0].x)
  expect(Math.max(...b.map(({ y, height }) => y + height))).toBeLessThanOrEqual(260)
  expect(first.waffleCellLayout).toBeUndefined()
  expect(resizeMultiples(composition, 7, 1).columns).toBe(7)
})

describe('shared multiples axes', () => {
  it('aligns independent plots by their own row and column with unequal headings and axis labels', () => {
    const line = (patch: Partial<ChartConfig>) => panel('a', { kind: 'line', ...patch })
    const configs = [line({ title: 'Длинный заголовок '.repeat(4) }), line({ title: 'Б' }), line({ title: 'В', numberSuffix: ' единиц измерения' }), line({ title: 'Г' })]
    const source = grid(configs, { columns: 2, rows: 2, alignPlots: true })
    const resolved = resolveMultiplesPanels(table, source, [270, 250], [340, 320])
    const plots = resolved.map((config) => resolveNativeScene(getChartPlugin(config!.kind).compile(table, config!)).geometry.plot)
    expect(plots[0].y).toBeCloseTo(plots[1].y)
    expect(plots[0].height).toBeCloseTo(plots[1].height)
    expect(plots[0].x).toBeCloseTo(plots[2].x)
    expect(plots[0].width).toBeCloseTo(plots[2].width)
    expect(plots[0].x).toBeGreaterThan(plots[1].x)
    expect(plots[0].y).toBeGreaterThan(plots[2].y)
  })

  it('shows shared values on the left and matching categories at the bottom together', () => {
    const configs = [panel('a', { kind: 'line' }), panel('b', { kind: 'line' }), panel('a', { kind: 'line' }), panel('b', { kind: 'line' })]
    const source = grid(configs, { columns: 2, rows: 2, sharedValueScale: true, sharedXScale: true, sharedScaleLabels: 'outer' })
    const resolved = resolveMultiplesPanels(table, source, 300, 350)
    expect(resolved.map((config) => config!.showXAxisLabels ?? true)).toEqual([false, false, true, true])
    expect(resolved.map((config) => config!.showYAxisLabels ?? true)).toEqual([true, false, true, false])
  })
  it('uses each panel width and each row height with proportional shared scales', () => {
    const source = grid([panel('a'), panel('b'), panel('a'), panel('b')], { columns: 2, rows: 2, sharedValueScale: true, rowWeights: [1, 2] })
    const heights = resolveMultiplesRowHeights(table, source, [600, 300], 900)
    expect(heights).toEqual([300, 600])
    const configs = resolveMultiplesPanels(table, source, [600, 300], heights)
    expect(configs.map((config) => [config!.canvasWidth, config!.canvasHeight])).toEqual([[600, 300], [300, 300], [600, 600], [300, 600]])
    expect(new Set(configs.map((config) => config!.yAxisMax)).size).toBe(1)
  })
  it('gives two- and four-category rows the same category spacing, allowing for headings and shared scales', () => {
    const categories: DataTable = { name: 'Groups', columns: ['sex', 'age', 'value'], rows: Array.from({ length: 4 }, (_, index) => ({ sex: index % 2 ? 'Женщины' : 'Мужчины', age: `${index + 1} возрастная группа`, value: 10 + index })) }
    const source = grid([panel('value', { xField: 'sex', aggregation: 'average' }), panel('value', { xField: 'age', title: 'Длинный заголовок, который переносится на несколько строк' })], { columns: 1, rows: 2, equalCategorySpacing: true, sharedValueScale: true, sharedScaleLabels: 'bottom' })
    const heights = resolveMultiplesRowHeights(categories, source, 220, 700)
    expect(heights[1]).toBeGreaterThan(heights[0])
    expect(heights.reduce((sum, height) => sum + height, 0)).toBeCloseTo(700)
    const configs = resolveMultiplesPanels(categories, source, 220, heights)
    const plots = configs.map((config) => resolveNativeScene(getChartPlugin(config!.kind).compile(categories, config!)).geometry.plot)
    expect(Math.abs(plots[0].height / 2 - plots[1].height / 4)).toBeLessThan(1)
    expect(plots[0].width).toBe(plots[1].width)
    expect(configs[0]!.showYAxisLabels).toBe(false)
    expect(configs[0]!.yAxisMax).toBe(configs[1]!.yAxisMax)
    expect(source.panels[0]!.config.canvasHeight).not.toBe(configs[0]!.canvasHeight)
    expect(resolveMultiplesRowHeights(categories, { ...source, equalCategorySpacing: false }, 220, 700)).toEqual([350, 350])
    expect(resolveMultiplesRowHeights(categories, source, 220, 20)).toEqual([10, 10])
  })

  it('uses the largest category count in a row and preserves ordinary heights for unrelated charts and empty rows', () => {
    const source = grid([panel('a'), panel('b'), panel('a', { kind: 'line' })], { columns: 2, rows: 3, equalCategorySpacing: true })
    source.panels.push(null, null, null)
    const heights = resolveMultiplesRowHeights(table, source, 300, 900)
    expect(heights).toEqual([300, 300, 300])
    expect(resolveMultiplesPanels(table, source, 300, heights)[2]!.canvasHeight).toBe(300)
  })

  it('keeps value labels at the left occupied panel of each compatible row and keeps the shared plot width and saved settings', () => {
    const configs = [panel('a', { kind: 'line' }), panel('b', { kind: 'line' }), panel('a', { kind: 'line' }), panel('b', { kind: 'line' })]
    const source = grid(configs, { columns: 2, rows: 2, sharedValueScale: true, sharedScaleLabels: 'left' })
    const resolved = resolveMultiplesPanels(table, source, 300, 350)
    expect(resolved.map((config) => config!.showYAxisLabels ?? true)).toEqual([true, false, true, false])
    const plots = resolved.map((config) => resolveNativeScene(getChartPlugin(config!.kind).compile(table, config!)).geometry.plot)
    expect(plots[0].x).toBeGreaterThan(0)
    expect(plots[1].x).toBe(0)
    expect(plots[3].x).toBe(0)
    expect(plots.every((plot) => plot.width === plots[0].width && plot.height === plots[0].height)).toBe(true)
    expect(source.panels.every((item) => item!.config.showYAxisLabels !== false)).toBe(true)
    expect(resolveMultiplesPanels(table, { ...source, sharedScaleLabels: 'all' }, 300, 350).every((config) => config!.showYAxisLabels !== false)).toBe(true)
    source.panels[0] = null
    expect(resolveMultiplesPanels(table, source, 300, 350)[1]!.showYAxisLabels ?? true).toBe(true)
    const incompatible = { ...source, panels: [...source.panels] }
    incompatible.panels[3] = { id: 'different-unit', config: { ...configs[3], numberSuffix: ' ₽' } }
    expect(resolveMultiplesPanels(table, incompatible, 300, 350)[3]!.showYAxisLabels ?? true).toBe(true)
  })

  it('aligns plot widths across columns when only the first column has value labels', () => {
    const source = grid(['a', 'b', 'a', 'b'].map((field) => panel(field, { kind: 'line' })), { columns: 4, rows: 1, alignPlots: true, sharedValueScale: true, sharedScaleLabels: 'left' })
    const widths = resolveMultiplesColumnWidths(table, source, 1200, 350)
    expect(widths[0]).toBeGreaterThan(widths[1])
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1200)
    expect(resolveMultiplesColumnWidths(table, { ...source, columnWeights: [2, 1, 1, 1] }, 1200, 350)).toEqual([480, 240, 240, 240])
    expect(resolveMultiplesColumnWidths(table, { ...source, panels: [source.panels[0], null, null, null] }, 1200, 350)).toEqual([300, 300, 300, 300])
    const resolved = resolveMultiplesPanels(table, source, widths, 350)
    const plots = resolved.map((config) => resolveNativeScene(getChartPlugin(config!.kind).compile(table, config!)).geometry.plot)
    expect(resolved.map((config) => config!.showYAxisLabels ?? true)).toEqual([true, false, false, false])
    expect(plots[0].x).toBeGreaterThan(plots[1].x)
    expect(plots.every((plot) => plot.width === plots[0].width && plot.height === plots[0].height)).toBe(true)
    expect(plots.slice(1).every((plot, index) => Math.round(widths[index + 1]) - plot.x - plot.width < 20)).toBe(true)
  })

  it('keeps horizontal value and shared X labels at the lowest compatible occupied panel in each column', () => {
    const source = grid([panel('a'), panel('b'), panel('a'), panel('b')], { columns: 2, rows: 2, sharedValueScale: true, sharedScaleLabels: 'bottom' })
    expect(resolveMultiplesPanels(table, source, 300, 350).map((config) => config!.showYAxisLabels ?? true)).toEqual([false, false, true, true])
    source.panels[3] = null
    expect(resolveMultiplesPanels(table, source, 300, 350).map((config) => config ? config.showYAxisLabels ?? true : null)).toEqual([false, true, true, null])
    const xy = grid([panel('a', { kind: 'scatter', xField: 'a' }), panel('b', { kind: 'scatter', xField: 'a' })], { columns: 1, rows: 2, sharedXScale: true, sharedScaleLabels: 'bottom' })
    expect(resolveMultiplesPanels(table, xy, 300, 350).map((config) => config!.showXAxisLabels ?? true)).toEqual([false, true])
    expect(resolveMultiplesPanels(table, { ...xy, sharedXScale: false }, 300, 350).map((config) => config!.showXAxisLabels ?? true)).toEqual([true, true])
  })

  it('uses compiled stacked totals and preserves independent settings when turned off', () => {
    const source = grid([panel('a', { kind: 'horizontal-stacked-bar', yFields: ['a', 'b'], yAxisMax: 12 }), panel('b')], { sharedValueScale: true })
    const configs = resolveMultiplesPanels(table, source, 300, 350)
    expect(configs[0]!.yAxisMax).toBeGreaterThanOrEqual(50)
    expect(configs[0]!.yAxisMax).toBe(configs[1]!.yAxisMax)
    expect(configs[0]!.yAxisMin).toBe(0)
    expect(source.panels[0]!.config.yAxisMax).toBe(12)
    expect(resolveMultiplesPanels(table, { ...source, sharedValueScale: false }, 300, 350)[0]!.yAxisMax).toBe(12)
  })

  it('shares category order and actual plot dimensions with unequal headings and labels', () => {
    const source = grid([panel('a', { yAxisPosition: 'right', barCategorySort: 'value-desc' }), panel('b', { yAxisPosition: 'right', barCategorySort: 'value-desc', title: 'Длинный заголовок, который занимает несколько строк' })], { sharedCategoryLabels: true, sharedValueScale: true, valueMax: 40, valueStep: 10 })
    const configs = resolveMultiplesPanels(table, source, 200, 400)
    const scenes = configs.map((config) => resolveNativeScene(getChartPlugin(config!.kind).compile(table, config!)))
    expect(configs[0]!.categoryOrder).toEqual(configs[1]!.categoryOrder)
    expect(configs[1]!.showXAxisLabels).toBe(false)
    expect(scenes[0].geometry.plot).toEqual(scenes[1].geometry.plot)
    expect(scenes[0].geometry.plot.x).toBe(0)
    expect(configs[0]!.yAxisMax).toBe(40)
    expect(configs[0]!.yAxisStep).toBe(10)
    expect(sharedCategoryRows(table, grid([panel('a'), panel('b', { kind: 'scatter' })], { sharedCategoryLabels: true }))).toEqual([])
  })

  it('shares continuous X ranges and keeps incompatible units separate', () => {
    const source = grid([panel('a', { kind: 'scatter', xField: 'a', numberSuffix: ' ₽' }), panel('b', { kind: 'scatter', xField: 'b', numberSuffix: ' %' })], { sharedXScale: true, sharedValueScale: true })
    const configs = resolveMultiplesPanels(table, source, 350, 350)
    expect(configs[0]!.xAxisMin).toBe(configs[1]!.xAxisMin)
    expect(configs[0]!.xAxisMax).toBe(configs[1]!.xAxisMax)
    expect(configs[0]!.yAxisMax).not.toBe(configs[1]!.yAxisMax)
  })

  it('shares a date range across locally cropped line charts', () => {
    const dates: DataTable = { ...table, columns: ['date', 'a'], rows: Array.from({ length: 4 }, (_, month) => ({ date: new Date(2025, month, 1), a: month * 10 })) }
    const source = grid([panel('a', { kind: 'line', xField: 'date', xAxisMax: '2025-02-01' }), panel('a', { kind: 'line', xField: 'date', xAxisMin: '2025-03-01' })], { sharedXScale: true })
    const configs = resolveMultiplesPanels(dates, source, 300, 350)
    expect(configs[0]!.xAxisMin).toBe('2025-01-01')
    expect(configs[1]!.xAxisMax).toBe('2025-04-01')
  })
})

it('copies selected appearance to chosen panels and preserves their data and titles', () => {
  const source = panel('a', { kind: 'line', title: 'Образец', gridColor: '#123456', numberDecimals: 3, seriesStyles: { a: { color: '#aa1133' } } })
  const target = panel('b', { kind: 'line', title: 'Получатель', numberDecimals: 1, xAxisMin: '2020', seriesStyles: { b: { legendLabel: 'Своё название' } } })
  const original = grid([source, target, target])
  const result = copyMultiplesAppearance(table, original, '0', ['1'], ['colors', 'grid'])
  expect(result.panels[1]!.config).toMatchObject({
    title: 'Получатель', yFields: ['b'], xAxisMin: '2020', numberDecimals: 1, gridColor: '#123456',
    seriesStyles: { b: { color: '#aa1133', legendLabel: 'Своё название' } },
  })
  expect(result.panels[0]).toBe(original.panels[0])
  expect(result.panels[2]).toBe(original.panels[2])
  expect(original.panels[1]!.config.seriesStyles.b.color).toBeUndefined()
})

it('copies mark sizes to compatible charts and matches differently named series by position', () => {
  const source = panel('a', { kind: 'line', seriesStyles: { a: { lineWidth: 6, lineType: 'dashed', markerSize: 13, color: '#993333' } } })
  const target = panel('b', { kind: 'spline', seriesStyles: { b: { lineWidth: 2, color: '#336699', legendLabel: 'Бета' } } })
  const bar = panel('a', { kind: 'bar', barWidth: 42, barSeriesGap: 12, barBorderRadius: 8, seriesStyles: { a: { barWidth: 72 } } })
  const otherBar = panel('b', { kind: 'stacked-bar', barWidth: 64 })
  const original = grid([source, target, bar, otherBar])
  const lines = copyMultiplesAppearance(table, original, '0', ['1', '2'], ['marks'])
  expect(lines.panels[1]!.config).toMatchObject({ kind: 'spline', yField: 'b', seriesStyles: { b: { lineWidth: 6, lineType: 'dashed', markerSize: 13, color: '#336699', legendLabel: 'Бета' } } })
  expect(lines.panels[2]).toBe(original.panels[2])
  const bars = copyMultiplesAppearance(table, original, '2', ['3'], ['marks'])
  expect(bars.panels[3]!.config).toMatchObject({ kind: 'stacked-bar', yField: 'b', barWidth: 42, barSeriesGap: 12, barBorderRadius: 8, seriesStyles: { b: { barWidth: 72 } } })
  expect(copyMultiplesAppearance(table, bars, '2', ['3'], ['marks'])).toBe(bars)
})

it('copies chart-specific modes and border styles while retaining target data selections', () => {
  const rankSource = panel('a', { kind: 'bump', bumpMode: 'rank', bumpSmooth: true, bumpShowStartLabels: true })
  const rankTarget = panel('b', { kind: 'bump', bumpMode: 'value', bumpSmooth: false, title: 'Рейтинг Б' })
  const line = panel('b', { kind: 'line' })
  const rankings = grid([rankSource, rankTarget, line])
  const rankCopies = copyMultiplesAppearance(table, rankings, '0', ['1', '2'], ['marks'])
  expect(rankCopies.panels[1]!.config).toMatchObject({
    kind: 'bump', yField: 'b', title: 'Рейтинг Б', bumpMode: 'rank', bumpSmooth: true, bumpShowStartLabels: true,
  })
  expect(rankCopies.panels[2]!.config.bumpSmooth).toBeUndefined()

  const bars = grid([
    panel('a', { barBorderColor: '#202027', barBorderWidth: 3, seriesStyles: { a: { borderColor: '#4568e1', borderWidth: 2 } } }),
    panel('b', { barBorderColor: '#4568e1', barBorderWidth: 0, seriesStyles: { b: { legendLabel: 'Свой ряд' } } }),
  ])
  expect(copyMultiplesAppearance(table, bars, '0', ['1'], ['marks']).panels[1]!.config).toMatchObject({
    yField: 'b', barBorderColor: '#202027', barBorderWidth: 3,
    seriesStyles: { b: { borderColor: '#4568e1', borderWidth: 2, legendLabel: 'Свой ряд' } },
  })
})

it.each(['line', 'area', 'range-line', 'confidence-line', 'dual-axis'] as const)('shared X preserves matching insets and endpoint label room for %s', (kind) => {
  const dates: DataTable = { name: 'dates', columns: ['date', 'a', 'b'], rows: [0, 1, 2].map((month) => ({ date: new Date(2025, month, 1), a: 123456 + month, b: 30 + month })) }
  const defaults = dualAxisSettings(createDefaultChartConfig())
  const dualAxis = { ...defaults, left: { ...defaults.left, type: 'line' as const, fields: ['a'] }, right: { ...defaults.right, type: 'line' as const, fields: ['b'] } }
  const source = grid([panel('a', { kind, dualAxis, ...(kind === 'dual-axis' ? { yFields: ['a', 'b'] } : {}), xField: 'date', showValues: true, valueLabelMode: 'ends', rangeLowerField: 'b', rangeUpperField: 'a', intervalGroups: [{ main: 'a', lower: 'b', upper: 'a' }] }), panel('b', { kind, dualAxis, ...(kind === 'dual-axis' ? { yFields: ['a', 'b'] } : {}), xField: 'date', showValues: false, rangeLowerField: 'b', rangeUpperField: 'a', intervalGroups: [{ main: 'a', lower: 'b', upper: 'a' }] })], { sharedXScale: true })
  const configs = resolveMultiplesPanels(dates, source, 500, 350)
  const axes = configs.map((config) => {
    const scene = resolveNativeScene(getChartPlugin(config!.kind).compile(dates, config!))
    if (!('categoryAxis' in scene.plot)) throw new Error('Expected a category axis')
    return { axis: scene.plot.categoryAxis, plot: scene.geometry.plot, scene }
  })
  expect(axes[0].axis.pointInset).toBeGreaterThan(0)
  expect(axes[0].axis.pointInset).toBe(axes[1].axis.pointInset)
  expect(axes[0].axis.pointInset! * axes[0].plot.width).toBeGreaterThanOrEqual(Math.min(20, axes[0].plot.width * .04) - .01)
  expect(axes[0].axis.timeScale!.min).toBe(axes[1].axis.timeScale!.min)
  expect(axes[0].axis.timeScale!.max).toBe(axes[1].axis.timeScale!.max)
  if (kind === 'line') expect(axes[0].axis.pointInset! * axes[0].plot.width).toBeGreaterThan(40)
  for (const { axis, plot, scene } of axes) {
    const chart = init(null, undefined, { renderer: 'svg', ssr: true, width: 500, height: 350 })
    try {
      chart.setOption({ ...renderScene(scene), animation: false } as EChartsOption)
      expect(Number(chart.convertToPixel({ xAxisIndex: 0 }, +dates.rows[0].date!))).toBeCloseTo(plot.x + plot.width * axis.pointInset!, 2)
      expect(Number(chart.convertToPixel({ xAxisIndex: 0 }, +dates.rows[2].date!))).toBeCloseTo(plot.x + plot.width * (1 - axis.pointInset!), 2)
      expect(chart.renderToSVGString()).not.toMatch(/NaN|Infinity/)
    } finally { chart.dispose() }
  }
})

it('rounds shared linear ranges outwards and preserves manual scales', () => {
  const data = { ...table, rows: [{category:'A',a:3,b:9}, {category:'B',a:81,b:42}] }
  const lines = [panel('a', {kind:'line'}), panel('b', {kind:'line'})]
  const auto = resolveMultiplesPanels(data, grid(lines, {sharedValueScale:true}), 420, 270)
  for (const config of auto) expect(config).toMatchObject({yAxisMin:0, yAxisMax:100, yAxisStep:20})
  const manual = resolveMultiplesPanels(data, grid(lines, {sharedValueScale:true, valueMin:1, valueMax:91, valueStep:15}), 420, 270)
  for (const config of manual) expect(config).toMatchObject({yAxisMin:1, yAxisMax:91, yAxisStep:15})
})
