import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { inheritPanelSeriesColors, panelReferenceConfig, syncRepeatedPanelItems } from './repeatedPanelItems'
import { chartTableForConfig } from '../../../core/chartData'
import { compileNativeLineScene } from '../../chart-types/line/compiler'
import { compileNativeBarScene } from '../../chart-types/bar/compiler'
import type { ChartAnnotation, ChartConfig } from '../../../core/types'
import { createDataSource } from '../../../core/dataSources'
import { getChartPlugin } from '../../../core/chartRegistry'
import { parseProject, serializeProject } from '../../projects/project'

const table = { name: 'data', columns: ['x', 'value', 'region'], rows: [{ x: 'a', value: 10, region: 'A' }, { x: 'b', value: 20, region: 'A' }, { x: 'a', value: 70, region: 'B' }, { x: 'b', value: 80, region: 'B' }] }
const config = (region: string): ChartConfig => ({ ...createDefaultChartConfig(), kind: 'line', xField: 'x', yField: 'value', yFields: ['value'], facetFilters: [{ field: 'region', key: `string:${region}` }] })
const annotation: ChartAnnotation = { id: 'shared', x: 100, y: 100, width: 160, fontSize: 18, fontFamily: 'Wix Madefor Text', backgroundColor: 'transparent', borderColor: 'transparent', textAlign: 'left', fragments: [{ id: 'text', text: 'Общее пояснение', bold: false, italic: false, color: '#202027' }], repeatInPanels: true }
it('keeps the reference source facet when the target facet uses the same measure', () => {
  const source = { ...config('A'), seriesStyles: { value: { repeatInPanels: true, color: '#1923e3' } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: source }, { id: 'B', config: config('B') }] }
  const target = panelReferenceConfig(grid, 1, table)
  const scene = compileNativeLineScene(chartTableForConfig(table, target), target)
  expect(scene.plot.series.map((series) => series.points.map((point) => point.value))).toEqual([[70, 80], [10, 20]])
  const bar = compileNativeBarScene(chartTableForConfig(table, target), { ...target, kind: 'bar' })
  expect(bar.plot.referenceLines?.[0].values).toEqual([10, 20])
  expect(bar.plot.series).toHaveLength(1)
})
it('updates, removes and inherits linked annotations without duplicating local objects', () => {
  let grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: config('A') }, { id: 'B', config: config('B') }] }
  grid = syncRepeatedPanelItems(table, grid, 0, { ...grid.panels[0].config, annotations: [annotation] }) as typeof grid
  expect(grid.panels[1].config.annotations[0].id).toBe('shared')
  const changed = { ...grid.panels[1].config, annotations: grid.panels[1].config.annotations.map((item) => ({ ...item, fragments: [{ ...item.fragments[0], text: 'Обновлено' }] })) }
  grid = syncRepeatedPanelItems(table, grid, 1, changed) as typeof grid
  expect(grid.panels[0].config.annotations[0].fragments[0].text).toBe('Обновлено')
  const extended = { ...grid, columns: 3, panels: [...grid.panels, { id: 'C', config: config('C') }] }
  expect(panelReferenceConfig(extended, 2, table).annotations[0].fragments[0].text).toBe('Обновлено')
  grid = syncRepeatedPanelItems(table, grid, 0, { ...grid.panels[0].config, annotations: [] }) as typeof grid
  expect(grid.panels[1].config.annotations).toHaveLength(0)
})
it('preserves the source palette color of a series created from a grouping column', () => {
  const source = { ...config('A'), facetFilters: [], seriesField: 'region', palette: ['#1923e3', '#168a72'], seriesStyles: { B: { repeatInPanels: true } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: source }, { id: 'B', config: config('B') }] }
  expect(panelReferenceConfig(grid, 1, table).panelReferenceLines?.[0].style.color).toBe(source.palette[1])
})
it('keeps source interpolation and gap handling when a reference appears in another chart type', () => {
  const source = { ...config('A'), kind: 'step-line' as const, stepPosition: 'start' as const, missingMode: 'connect' as const, seriesStyles: { value: { repeatInPanels: true } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: source }, { id: 'B', config: config('B') }] }
  const target = panelReferenceConfig(grid, 1, table)
  const line = compileNativeLineScene(chartTableForConfig(table, target), target).plot.series.at(-1)!
  expect(line).toMatchObject({ reference: true, interpolation: 'step-start', missing: 'connect' })
  const bar = compileNativeBarScene(chartTableForConfig(table, target), { ...target, kind: 'bar' })
  expect(bar.plot.referenceLines?.[0]).toMatchObject({ interpolation: 'step-start', missing: 'connect' })
})
it('repeats ranges and their attached explanations, and unlinks them together', () => {
  const source = { ...config('A'), annotations: [annotation], decorations: [{ id: 'range', type: 'area' as const, x: 200, y: 150, width: 100, height: 150, color: '#202027', opacity: .12, lineWidth: 1, lineType: 'solid' as const, repeatInPanels: true }, { id: 'leader', type: 'arrow' as const, x: 100, y: 100, width: 20, height: 20, color: '#202027', opacity: 1, lineWidth: 1, lineType: 'solid' as const, startAnchor: { annotationId: annotation.id, side: 'auto' as const } }] }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: config('A') }, { id: 'B', config: config('B') }] }
  const linked = syncRepeatedPanelItems(table, grid, 0, source)
  expect(linked.panels[1]!.config.decorations?.map((item) => item.id)).toEqual(['range', 'leader'])
  const unlinked = syncRepeatedPanelItems(table, linked, 0, { ...linked.panels[0]!.config, annotations: [{ ...annotation, repeatInPanels: false }] })
  expect(unlinked.panels[1]!.config.annotations).toHaveLength(0)
  expect(unlinked.panels[1]!.config.decorations?.map((item) => item.id)).toEqual(['range'])
  expect(unlinked.panels[0]!.config.annotations).toHaveLength(1)
})

it('keeps source, matching local series and repeated line colors linked', () => {
  const source = { ...config('A'), seriesStyles: { value: { repeatInPanels: true, color: '#1923e3' } } }
  const target = { ...config('B'), seriesStyles: { value: { color: '#36a476' } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: source }, { id: 'B', config: target }] }
  const changed = syncRepeatedPanelItems(table, grid, 0, { ...source, seriesStyles: { value: { ...source.seriesStyles.value, color: '#db5a5a' } } })
  const resolved = panelReferenceConfig(changed, 1, table)
  const scene = compileNativeLineScene(chartTableForConfig(table, resolved), resolved)
  expect(scene.plot.series.map((series) => series.color)).toEqual(['#db5a5a', '#db5a5a'])
})

it('links same-name series colors in either direction without enabling repetition or changing other styling', () => {
  const first = { ...config('A'), seriesStyles: { value: { lineWidth: 5 } } }
  const second = { ...config('B'), seriesStyles: { value: { lineType: 'dotted' as const } } }
  const grid = { columns: 3, rows: 1, gap: 24, panels: [{ id: 'A', config: first }, { id: 'B', config: second }, null] }
  const changed = syncRepeatedPanelItems(table, grid, 1, { ...second, seriesStyles: { value: { ...second.seriesStyles.value, color: '#db5a5a' } } })
  expect(changed.panels[0]!.config.seriesStyles.value).toEqual({ lineWidth: 5, color: '#db5a5a' })
  expect(changed.panels[1]!.config.seriesStyles.value).toEqual({ lineType: 'dotted', color: '#db5a5a' })
  expect(changed.panels[2]).toBeNull()
  const back = syncRepeatedPanelItems(table, changed, 0, { ...changed.panels[0]!.config, seriesStyles: { value: { lineWidth: 5, color: '#36a476' } } })
  expect(back.panels[1]!.config.seriesStyles.value).toEqual({ lineType: 'dotted', color: '#36a476' })
  expect(back.panels[0]!.config.seriesStyles.value.repeatInPanels).toBeUndefined()
})

it('links palette changes and resets while retaining custom colors across panels', () => {
  const grouped = { ...config('A'), facetFilters: [], seriesField: 'region', palette: ['#1923e3', '#36a476'], seriesStyles: {} }
  const target = { ...grouped, seriesStyles: { B: { lineWidth: 4, color: '#db5a5a' }, other: { color: '#e4a52c' } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'A', config: grouped }, { id: 'B', config: target }] }
  const changed = syncRepeatedPanelItems(table, grid, 0, { ...grouped, palette: ['#db5a5a', '#1923e3'] })
  expect(changed.panels[1]!.config.seriesStyles).toMatchObject({ A: { color: '#db5a5a' }, B: { color: '#db5a5a', lineWidth: 4 }, other: { color: '#e4a52c' } })
  const nextPalette = syncRepeatedPanelItems(table, changed, 0, { ...changed.panels[0]!.config, palette: ['#08639d', '#16b7ae'] })
  expect(nextPalette.panels[1]!.config.seriesStyles).toMatchObject({ A: { color: '#08639d', linkedPaletteColor: true }, B: { color: '#db5a5a', lineWidth: 4 } })
  const reset = syncRepeatedPanelItems(table, changed, 1, { ...changed.panels[1]!.config, seriesStyles: { ...changed.panels[1]!.config.seriesStyles, B: { lineWidth: 4 } } })
  expect(reset.panels[0]!.config.seriesStyles.B).toMatchObject({ color: '#36a476', linkedPaletteColor: true })
})

it('new panels inherit matching colors by name across palettes and preserve their own other settings', () => {
  const source = { ...config('A'), yFields: ['value', 'other'], seriesOrder: ['other', 'value'], seriesStyles: { value: { color: '#db5a5a', lineWidth: 8, repeatInPanels: true } }, palette: ['#1923e3', '#36a476'] }
  const data = { ...table, columns: [...table.columns, 'other', 'new'], rows: table.rows.map((row) => ({ ...row, other: 30, new: 40 })) }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'first', config: source }, null] }
  const next = { ...config('B'), kind: 'bar' as const, yFields: ['value', 'new', 'other'], seriesStyles: { value: { lineWidth: 2 }, new: { color: '#e4a52c' } } }
  const inherited = inheritPanelSeriesColors(data, grid, next)
  expect(inherited.seriesStyles).toMatchObject({ value: { color: '#db5a5a', lineWidth: 2 }, other: { color: '#1923e3' }, new: { color: '#e4a52c' } })
  expect(inherited.seriesStyles.value.repeatInPanels).toBeUndefined()
  expect(next.seriesStyles.value).toEqual({ lineWidth: 2 })
  expect(source.seriesStyles.value.lineWidth).toBe(8)
})

it('inherits grouped series names and prefers a saved row color over an earlier palette fallback', () => {
  const source = { ...config('A'), facetFilters: [], seriesField: 'region', seriesOrder: ['B', 'A'], palette: ['#1923e3', '#36a476'], seriesStyles: {} }
  const explicit = { ...source, seriesStyles: { A: { color: '#db5a5a' } } }
  const grid = { columns: 3, rows: 1, gap: 24, panels: [{ id: 'first', config: source }, { id: 'second', config: explicit }, null] }
  const next = { ...source, seriesOrder: ['A', 'B'] }
  expect(inheritPanelSeriesColors(table, grid, next).seriesStyles).toMatchObject({ A: { color: '#db5a5a' }, B: { color: '#1923e3' } })
})

it('leaves a first panel and panels without matching rows unchanged', () => {
  const next = config('A')
  expect(inheritPanelSeriesColors(table, { columns: 1, rows: 1, gap: 24, panels: [null] }, next)).toBe(next)
  const data = { ...table, columns: [...table.columns, 'other'], rows: table.rows.map((row) => ({ ...row, other: 30 })) }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'other', config: { ...config('B'), yField: 'other', yFields: ['other'] } }, null] }
  expect(inheritPanelSeriesColors(data, grid, next)).toBe(next)
})

it('repeats a calculated series across different sources and period fields without changing its stroke or losing observations', () => {
  const date = (day: number) => new Date(2025, 0, day)
  const primary = { name: 'first.csv', columns: ['date', 'calculated'], rows: [{ date: date(1), calculated: 20 }, { date: date(2), calculated: null }, { date: date(4), calculated: 80 }] }
  const other = createDataSource({ name: 'second.csv', columns: ['period', 'value'], rows: [{ period: date(1), value: 100 }, { period: date(3), value: 300 }, { period: date(4), value: 400 }] }, { period: 'date', value: 'number' }, primary, 'other')
  const data = { ...primary, sources: [other] }
  const first = { ...config('A'), facetFilters: [], xField: 'date', yField: 'calculated', yFields: ['calculated'], dataSourceIds: ['primary'], seriesStyles: { calculated: { repeatInPanels: true, color: '#123456' } } }
  const second = { ...config('B'), facetFilters: [], xField: other.fields.period, yField: other.fields.value, yFields: [other.fields.value], dataSourceIds: ['other'] }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'first', config: first }, { id: 'second', config: second }] }
  const resolved = panelReferenceConfig(grid, 1, data)
  expect(resolved.panelReferenceLines).toHaveLength(1)
  const original = compileNativeLineScene(chartTableForConfig(data, first), first).plot.series[0]
  const scene = compileNativeLineScene(chartTableForConfig(data, resolved), resolved)
  const reference = scene.plot.series.find((series) => series.reference)!
  expect(reference.stroke).toEqual(original.stroke)
  expect(scene.plot.categories.map((category) => category.value)).toEqual([date(1), date(2), date(3), date(4)])
  expect(reference.points.map((point) => point.value)).toEqual([20, null, null, 80])
  expect(reference.points.map((point) => point.absent)).toEqual([false, false, true, false])
  expect(scene.plot.series[0].points.map((point) => point.value)).toEqual([100, null, 300, 400])
  const bar = getChartPlugin('bar').compile(data, { ...resolved, kind: 'bar' })
  expect(bar.plot.kind === 'bar' && bar.plot.referenceLines?.[0]).toMatchObject({ type: 'solid', width: 3, values: [20, null, null, 80] })
  const changed = { ...grid, panels: [{ ...grid.panels[0], config: { ...first, seriesStyles: { calculated: { repeatInPanels: true, lineType: 'dotted' as const, lineWidth: 5, showMarker: true } } } }, grid.panels[1]] }
  expect(panelReferenceConfig(changed, 1, data).panelReferenceLines?.[0].style).toMatchObject({ lineType: 'dotted', lineWidth: 5, showMarker: true })
  expect(data.sources[0].table.rows).toHaveLength(3)
})

it('keeps calendar dates aligned between Excel and CSV panels, and rejects incompatible category types', () => {
  const primary = { name: 'Excel.xlsx', columns: ['date', 'value'], normalizations: { date: { kind: 'date' as const, format: 'Дата Excel/ISO', confidence: 100, converted: 1, ambiguous: 0 } }, rows: [{ date: new Date('2025-01-01T00:00:00Z'), value: 10 }] }
  const source = createDataSource({ name: 'CSV.csv', columns: ['period', 'other'], rows: [{ period: new Date(2025, 0, 1), other: 20 }] }, { period: 'date', other: 'number' }, primary, 'csv')
  const data = { ...primary, sources: [source] }
  const first = { ...config('A'), facetFilters: [], xField: 'date', seriesStyles: { value: { repeatInPanels: true } } }
  const second = { ...config('B'), facetFilters: [], xField: source.fields.period, yField: source.fields.other, yFields: [source.fields.other] }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'one', config: first }, { id: 'two', config: second }] }
  const resolved = panelReferenceConfig(grid, 1, data)
  const scene = compileNativeLineScene(chartTableForConfig(data, resolved), resolved)
  expect(scene.plot.categories).toHaveLength(1)
  expect(scene.plot.series.find((series) => series.reference)?.points[0].value).toBe(10)
  const different = { ...grid, panels: [grid.panels[0], { ...grid.panels[1], config: { ...second, xField: source.fields.other } }] }
  expect(panelReferenceConfig(different, 1, data).panelReferenceLines).toBeUndefined()
})

it('edits a reference from any panel by updating its owner, without saving independent copy styles', () => {
  const first = { ...config('A'), seriesStyles: { value: { repeatInPanels: true, color: '#db5a5a' } } }
  const second = { ...config('B'), kind: 'bar' as const, seriesStyles: { value: { lineType: 'dotted' as const } } }
  const third = { ...config('B'), seriesStyles: { value: { lineWidth: 8 } } }
  const grid = { columns: 3, rows: 1, gap: 24, panels: [{ id: 'owner', config: first }, { id: 'bar', config: second }, { id: 'line', config: third }] }
  const view = panelReferenceConfig(grid, 1, table), key = 'reference:owner:value'
  const result = syncRepeatedPanelItems(table, grid, 1, { ...view, seriesStyles: { ...view.seriesStyles, [key]: { ...view.seriesStyles[key], color: '#36a476', lineWidth: 6, lineType: 'dashed', showMarker: true, markerSize: 14 } } })
  expect(result.panels[0]!.config.seriesStyles.value).toMatchObject({ repeatInPanels: true, color: '#36a476', lineWidth: 6, lineType: 'dashed', showMarker: true, markerSize: 14 })
  expect(result.panels[1]!.config.seriesStyles.value).toEqual({ lineType: 'dotted', color: '#36a476' })
  expect(result.panels[2]!.config.seriesStyles.value).toEqual({ lineWidth: 8, color: '#36a476' })
  for (const panel of result.panels) expect(Object.keys(panel!.config.seriesStyles).some((name) => name.startsWith('reference:'))).toBe(false)
  for (const index of [1, 2]) expect(panelReferenceConfig(result, index, table).seriesStyles[key]).toMatchObject({ color: '#36a476', lineWidth: 6, markerSize: 14 })
  const nextView = panelReferenceConfig(result, 2, table)
  const changed = syncRepeatedPanelItems(table, result, 2, { ...nextView, seriesStyles: { ...nextView.seriesStyles, [key]: { ...nextView.seriesStyles[key], lineWidth: 4 } } })
  expect(changed.panels[0]!.config.seriesStyles.value.lineWidth).toBe(4)
  const restored = parseProject(serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table, types: { x: 'text', value: 'number', region: 'text' }, config: { ...first, multiples: changed }, step: 'design', multiplesMode: true }))
  expect(panelReferenceConfig(restored.config.multiples!, 1, restored.table).seriesStyles[key].lineWidth).toBe(4)
  const disabledView = panelReferenceConfig(changed, 1, table)
  const disabled = syncRepeatedPanelItems(table, changed, 1, { ...disabledView, seriesStyles: { ...disabledView.seriesStyles, [key]: { ...disabledView.seriesStyles[key], repeatInPanels: false } } })
  expect(disabled.panels[0]!.config.seriesStyles.value.repeatInPanels).toBe(false)
  expect(panelReferenceConfig(disabled, 2, table).panelReferenceLines).toBeUndefined()
  expect(first.seriesStyles.value.color).toBe('#db5a5a')
})

it('resets linked appearance from a copy while retaining repetition and only persists actual changes', () => {
  const first = { ...config('A'), seriesStyles: { value: { repeatInPanels: true } } }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'owner', config: first }, { id: 'copy', config: config('B') }] }
  const view = panelReferenceConfig(grid, 1, table), key = 'reference:owner:value'
  const changed = syncRepeatedPanelItems(table, grid, 1, { ...view, seriesStyles: { ...view.seriesStyles, [key]: { ...view.seriesStyles[key], color: '#db5a5a' } } })
  expect(changed.panels[0]!.config.seriesStyles.value).toEqual({ repeatInPanels: true, color: '#db5a5a' })
  const nextView = panelReferenceConfig(changed, 1, table), styles = { ...nextView.seriesStyles }
  delete styles[key]
  const reset = syncRepeatedPanelItems(table, changed, 1, { ...nextView, seriesStyles: styles })
  expect(reset.panels[0]!.config.seriesStyles.value.repeatInPanels).toBe(true)
  expect(reset.panels[0]!.config.seriesStyles.value.lineWidth).toBeUndefined()
  expect(reset.panels[0]!.config.seriesStyles.value.color).not.toBe('#db5a5a')
  expect(panelReferenceConfig(reset, 1, table).seriesStyles[key].lineWidth).toBe(3)
})

it('keeps a repeated row unchanged when the destination changes its palette or chart type', () => {
  const data = { ...table, columns: [...table.columns, 'local'], rows: table.rows.map((row) => ({ ...row, local: 100 })) }
  const first = { ...config('A'), seriesStyles: { value: { repeatInPanels: true, color: '#db5a5a', lineWidth: 7 } } }
  const second = { ...config('B'), yField: 'local', yFields: ['local'] }
  const grid = { columns: 2, rows: 1, gap: 24, panels: [{ id: 'owner', config: first }, { id: 'destination', config: second }] }
  const view = panelReferenceConfig(grid, 1, data)
  for (const edited of [{ ...view, kind: 'bar' as const, seriesStyles: {} }, { ...view, palette: ['#36a476'], seriesStyles: {} }]) {
    const next = syncRepeatedPanelItems(data, grid, 1, edited)
    expect(next.panels[0]!.config.seriesStyles.value).toEqual(first.seriesStyles.value)
    expect(panelReferenceConfig(next, 1, data).seriesStyles['reference:owner:value']).toMatchObject(first.seriesStyles.value)
    expect(Object.keys(next.panels[1]!.config.seriesStyles)).not.toContain('reference:owner:value')
  }
})
