import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import { parseProject, serializeProject, validateProject, type EditorProject } from './project'

it('opens a project with the removed point-summary mode as faded columns', () => {
  const project = fixture()
  expect(validateProject({ ...project, config: { ...project.config, waterfallTotalStyle: 'point' } }).config.waterfallTotalStyle).toBe('faded')
})
it('preserves the waterfall connector controls and validates their limits', () => {
  const project = fixture()
  Object.assign(project.config, { waterfallStartColor: '#1923e3', waterfallConnectorWidth: 3, waterfallConnectorType: 'dotted', waterfallConnectorOpacity: .4, waterfallShowConnectors: false })
  expect(parseProject(serializeProject(project)).config).toMatchObject(project.config)
  for (const patch of [{ waterfallConnectorWidth: 0 }, { waterfallConnectorOpacity: 2 }, { waterfallConnectorType: 'invalid' }]) expect(() => validateProject({ ...project, config: { ...project.config, ...patch } })).toThrow()
})

function fixture(): EditorProject {
  const table = { name: 'Исследование', columns: ['date', 'value'], rows: [{ date: new Date('2025-04-02T00:00:00Z'), value: 42 }], rawRows: [{ date: '02.04.2025', value: '42' }], dateRules: { date: { format: 'DD.MM.YYYY', twoDigitYearPivot: 50, invalid: 'keep' as const } }, imputedCells: { value: { 0: { method: 'linear' as const, generatedPeriod: false } } } }
  return { format: 'viiiz-project', version: 1, updatedAt: '2026-10-09T12:00:00Z', table, types: { date: 'date', value: 'number' }, config: { ...createDefaultChartConfig(), xField: 'date', yField: 'value', yFields: ['value'], xAxisLabelRotate: 45 }, step: 'design', multiplesMode: false }
}

describe('project files', () => {
  it('round-trips the absolute Marimekko kind, group width measure and total labels', () => {
    const project = fixture()
    const config = { kind: 'marimekko-absolute' as const, marimekkoWidthField: 'value', showStackTotals: true }
    Object.assign(project.config, config)
    expect(parseProject(serializeProject(project)).config).toMatchObject(config)
  })

  it('round-trips smart labels, row edits, per-series missing policies and waterfall settings', () => {
    const project = fixture()
    project.table.cellEdits = { date: { 0: { value: new Date('2024-01-01'), raw: '01.01.2024' } }, value: { 0: { value: null, raw: null } } }
    project.table.headerEdits = { value: 'Исходное название' }
    Object.assign(project.config, { valueLabelMode: 'auto', valueLabelCount: 4, valueLabelEnds: 'last', showStackTotals: true, waterfallInput: 'totals', waterfallGroupField: 'group', waterfallSubtotals: true, waterfallFocusChanges: true, waterfallTotalStyle: 'faded', seriesStyles: { value: { missingMode: 'connect', valueLabelMode: 'ends', repeatInPanels: true, distributionHistogramLabels: 'range', distributionHistogramRangeDecimals: 2, valueText: { size: 23 } } } })
    const restored = parseProject(serializeProject(project))
    expect(restored.table.cellEdits).toEqual(project.table.cellEdits)
    expect(restored.table.headerEdits).toEqual(project.table.headerEdits)
    expect(restored.config).toMatchObject(project.config)
    for (const patch of [{ valueLabelCount: 0 }, { valueLabelCount: 51 }, { valueLabelMode: 'invalid' }, { waterfallInput: 'invalid' }, { seriesStyles: { value: { missingMode: 'invalid' } } }]) expect(() => validateProject({ ...project, config: { ...project.config, ...patch } })).toThrow()
  })
  it('round-trips original blank header cells and a table with only its header left', () => {
    const project = fixture()
    project.table = { ...project.table, headerRow: { date: null, value: 'Сумма' }, rows: [], rawRows: [] }
    expect(parseProject(serializeProject(project)).table).toEqual(project.table)
  })
  it('persists annotation reference frames and rejects unusable plot dimensions', () => {
    const project = fixture()
    project.config.annotationLayout = { width: 800, height: 600, plot: { x: 40, y: 100, width: 700, height: 400 } }
    expect(parseProject(serializeProject(project)).config.annotationLayout).toEqual(project.config.annotationLayout)
    project.config.annotationLayout.plot.width = 0
    expect(() => validateProject(project)).toThrow()
  })

  it('round-trips grid proportions and rejects nonpositive weights', () => {
    const project = fixture()
    project.multiplesMode = true
    project.config.multiples = { columns: 2, rows: 2, gap: 20, columnWeights: [2, 1], rowWeights: [1, 3], panels: [null, null, null, null] }
    expect(parseProject(serializeProject(project)).config.multiples).toEqual(project.config.multiples)
    for (const invalid of [[0, 1], [-1, 1], [Infinity, 1]]) {
      project.config.multiples.columnWeights = invalid
      expect(() => validateProject(project)).toThrow()
    }
  })

  it('moves a saved composition label placement to its supported charts', () => {
    const project = fixture()
    const panel = { ...project.config, valueAxisLabelPlacement: 'outside' as const }
    project.multiplesMode = true
    project.config.multiples = {
      columns: 3, rows: 1, gap: 20, valueAxisLabelsAboveGrid: true,
      panels: [
        { id: 'line', config: { ...panel, kind: 'line' } },
        { id: 'dual', config: { ...panel, kind: 'dual-axis' } },
        { id: 'bar', config: { ...panel, kind: 'horizontal-bar' } },
      ],
    }
    const grid = parseProject(serializeProject(project)).config.multiples!
    expect(grid).not.toHaveProperty('valueAxisLabelsAboveGrid')
    expect(grid.panels.map((item) => item?.config.valueAxisLabelPlacement)).toEqual(['above-grid', 'above-grid', 'outside'])
    expect(grid.panels[1]?.config.dualAxis).toMatchObject({
      left: { axis: { valueAxisLabelPlacement: 'above-grid' } },
      right: { axis: { valueAxisLabelPlacement: 'above-grid' } },
    })
  })

  it('round-trips project names separately from source data and rejects blank names', () => {
    const project = { ...fixture(), name: 'Мой первый график' }
    const result = parseProject(serializeProject(project))
    expect(result.name).toBe('Мой первый график')
    expect(result.table.name).toBe('Исследование')
    expect(() => validateProject({ ...project, name: '   ' })).toThrow()
  })
  it('round-trips dates, raw data, preprocessing metadata and chart settings', () => {
    const project = fixture()
    expect(parseProject(serializeProject(project))).toEqual(project)
    expect(parseProject(serializeProject(project)).table.rows[0].date).toBeInstanceOf(Date)
  })

  it('round-trips manually assigned category colors', () => {
    const project = fixture()
    const colorEncoding = { mode: 'categories' as const, showMissingInLegend: false, categories: [
      { value: 'A', color: '#123456', customColor: true },
      { value: 'B', color: '#654321', customColor: false },
    ] }
    project.config.colorEncoding = colorEncoding
    expect(parseProject(serializeProject(project)).config.colorEncoding).toEqual(colorEncoding)
  })

  it('preserves panels, annotations, custom fonts and optional appearance', () => {
    const project = fixture()
    project.config.annotations = [{ id: 'note', x: .4, y: .2, width: .3, fontFamily: 'Onest', fontSize: 20, backgroundColor: '#fff', borderColor: '#000', textAlign: 'left', fragments: [{ id: 'text', text: 'Пик роста', color: '#000', bold: true, italic: false }], html: '<b>Пик роста</b>' }]
    project.config.customFonts = [{ name: 'Мой шрифт', dataUrl: 'data:font/woff2;base64,AA==' }]
    project.config.directLabelPositions = { revenue: { x: 20, y: 30 } }
    project.config.canvasTextOverrides = { '["x-axis-labels","tick","50"]': { text: 'Порог', style: { weight: 700, italic: true } } }
    project.config.colorEncoding = { mode: 'bins', field: 'value', thresholds: [10], binColors: ['#000', '#fff'], lineTransition: 'hard', barTransition: 'smooth', mapTransition: 'smooth', scatterTransition: 'smooth', mapScale: { mode: 'log', min: null, max: 100, count: 2 } }
    project.config.colorScaleLengthPercent = 55
    project.config.colorScaleThickness = 20
    project.config.multiples = { rows: 1, columns: 2, gap: 24, sharedValueScale: true, sharedHeatmapAppearance: { colorScaleLengthPercent: 65, colorScaleThickness: 18 }, panels: [{ id: 'a', config: { ...createDefaultChartConfig(), kind: 'line', xField: 'date', yField: 'value', yFields: ['value'] } }, null] }
    project.multiplesMode = true
    expect(parseProject(serializeProject(project))).toEqual(project)
    const { mapScale, ...encoding } = project.config.colorEncoding
    project.config.colorEncoding = { ...encoding, numericScale: mapScale }
    expect(parseProject(serializeProject(project))).toEqual(project)
  })

  it('rejects malformed project data rather than partially loading it', () => {
    for (const patch of [{ version: 2 }, { format: 'csv' }, { types: {} }, { table: { ...fixture().table, columns: ['date', 'date'] } }, { config: { ...fixture().config, annotations: [{ id: 'broken' }] } }, { config: { ...fixture().config, kind: 'unknown' } }, { config: { ...fixture().config, titleText: null } }]) {
      expect(() => validateProject({ ...fixture(), ...patch })).toThrow()
    }
    expect(() => parseProject('not json')).toThrow('Не удалось прочитать')
    expect(() => parseProject(serializeProject(fixture()).replace('2025-04-02T00:00:00.000Z', 'not-a-date'))).toThrow()
  })

  it('rejects unsafe keys and non-finite values', () => {
    expect(() => validateProject(JSON.parse('{"__proto__":{"polluted":true}}'))).toThrow('Недопустимое поле')
    const project = fixture()
    project.table.rows[0].value = Infinity
    expect(() => serializeProject(project)).toThrow('Некорректное число')
  })

  it('preserves ordinary columns named constructor and prototype', () => {
    const project = fixture()
    project.table = { name: 'Столбцы', columns: ['constructor', 'prototype'], rows: [{ constructor: 'category', prototype: 10 }] }
    project.types = { constructor: 'text' as const, prototype: 'number' as const }
    expect(parseProject(serializeProject(project)).table).toEqual(project.table)
    expect(() => validateProject({ ...project, types: { prototype: 'number' } })).toThrow()
  })

  it('restores missing optional settings with defaults without losing new settings', () => {
    const project = fixture()
    delete project.config.scatterOpacity
    const restored = validateProject(project)
    expect(restored.config.scatterOpacity).toBe(createDefaultChartConfig().scatterOpacity)
    expect(restored.config.xAxisLabelRotate).toBe(45)
  })
})

it('round-trips independent sources, their corrections, selected rows and per-panel bindings', async () => {
  const { createDataSource } = await import('../../core/dataSources')
  const project = fixture()
  const source = createDataSource({ name: 'План · Лист 2', columns: ['month', 'value'], rows: [{ month: new Date(2025, 0, 1), value: 42 }], rawRows: [{ month: '2025-01-01', value: '40' }], cellEdits: { value: { 0: { value: 40, raw: '40' } } } }, { month: 'date', value: 'number' }, project.table, 'plan')
  project.table = { ...project.table, sources: [{ ...source, selection: { rows: [0], columns: [] } }] }
  project.config.sourceMappings = { plan: { xField: 'month', aggregation: 'sum' } }
  project.config.yFields = [...project.config.yFields, source.fields.value]
  const restored = parseProject(serializeProject(project))
  expect(restored.table.sources).toEqual(project.table.sources)
  expect(restored.config.sourceMappings).toEqual(project.config.sourceMappings)
  expect(restored.table.sources![0].table.rows[0].month).toBeInstanceOf(Date)
  const duplicate = { ...project, table: { ...project.table, sources: [source, source] } }
  expect(() => validateProject(duplicate)).toThrow()
  const collision = { ...source, fields: { ...source.fields, value: project.table.columns[0] } }
  expect(() => validateProject({ ...project, table: { ...project.table, sources: [collision] } })).toThrow()
})

it('repairs automatic year recognition and updates saved panel filters while honoring explicit text columns', async () => {
  const { createDataSource } = await import('../../core/dataSources')
  const project = fixture()
  const table = { name: 'Annual', columns: ['Time period', 'Year', 'value'], rows: [2000, 2001, 2003].map((year) => ({ 'Time period': String(year), Year: String(year), value: 42 })), textColumns: ['Year'] }
  const types = { 'Time period': 'text', Year: 'text', value: 'number' } as const
  const additional = createDataSource(table, types, table, 'plan')
  const panel = { ...project.config, xField: additional.fields['Time period'], facetFilters: [{ field: additional.fields['Time period'], key: 'string:2001' }] }
  const restored = validateProject({
    ...project, table: { ...table, sources: [additional] }, types, config: {
      ...project.config, multiples: { columns: 1, rows: 1, gap: 12, panels: [{ id: 'plan', config: panel }] },
    },
  })
  expect(restored.types['Time period']).toBe('date')
  expect(restored.table.rows[2]['Time period']).toEqual(new Date(2003, 0, 1))
  expect(restored.table.sources?.[0].types['Time period']).toBe('date')
  expect(restored.table.rows[0].Year).toBe('2000')
  expect(restored.types.Year).toBe('text')
  expect(restored.config.multiples?.panels[0]?.config.facetFilters?.[0].key).toBe(`date:${new Date(2001, 0, 1).toISOString()}`)
})
