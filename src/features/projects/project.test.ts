import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import { parseProject, serializeProject, validateProject, type EditorProject } from './project'

function fixture(): EditorProject {
  const table = { name: 'Исследование', columns: ['date', 'value'], rows: [{ date: new Date('2025-04-02T00:00:00Z'), value: 42 }], rawRows: [{ date: '02.04.2025', value: '42' }], dateRules: { date: { format: 'DD.MM.YYYY', twoDigitYearPivot: 50, invalid: 'keep' as const } }, imputedCells: { value: { 0: { method: 'linear' as const, generatedPeriod: false } } } }
  return { format: 'viiiz-project', version: 1, updatedAt: '2026-10-09T12:00:00Z', table, types: { date: 'date', value: 'number' }, config: { ...createDefaultChartConfig(), xField: 'date', yField: 'value', yFields: ['value'], xAxisLabelRotate: 45 }, step: 'design', multiplesMode: false }
}

describe('project files', () => {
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

  it('preserves panels, annotations, custom fonts and optional appearance', () => {
    const project = fixture()
    project.config.annotations = [{ id: 'note', x: .4, y: .2, width: .3, fontFamily: 'Onest', fontSize: 20, backgroundColor: '#fff', borderColor: '#000', textAlign: 'left', fragments: [{ id: 'text', text: 'Пик роста', color: '#000', bold: true, italic: false }], html: '<b>Пик роста</b>' }]
    project.config.customFonts = [{ name: 'Мой шрифт', dataUrl: 'data:font/woff2;base64,AA==' }]
    project.config.directLabelPositions = { revenue: { x: 20, y: 30 } }
    project.config.canvasTextOverrides = { '["x-axis-labels","tick","50"]': { text: 'Порог', style: { weight: 700, italic: true } } }
    project.config.colorEncoding = { mode: 'bins', field: 'value', thresholds: [10], binColors: ['#000', '#fff'] }
    project.config.multiples = { rows: 1, columns: 2, gap: 24, sharedValueScale: true, panels: [{ id: 'a', config: { ...createDefaultChartConfig(), kind: 'line', xField: 'date', yField: 'value', yFields: ['value'] } }, null] }
    project.multiplesMode = true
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
