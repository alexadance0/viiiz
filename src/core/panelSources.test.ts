import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { createDataSource, panelSourceColumns, panelSourceIds, selectPanelSources } from './dataSources'
import { prepareChartData } from './chartData'
import { parseProject, serializeProject } from '../features/projects/project'

const primary = { name: 'first.csv', columns: ['day', 'value'], rows: [{ day: 'A', value: 1 }, { day: 'B', value: 2 }] }
const extra = createDataSource({ name: 'second.csv', columns: ['period', 'other'], rows: [{ period: 'C', other: 30 }] }, { period: 'text', other: 'number' }, primary, 'second')
const table = { ...primary, sources: [extra] }
const config = { ...createDefaultChartConfig(), kind: 'line' as const, xField: 'day', yField: 'value', yFields: ['value'] }

it('automatically uses a lone source and infers only the used sources in older panels', () => {
  expect(panelSourceIds(primary, { ...config, dataSourceIds: [] })).toEqual(['primary'])
  expect(panelSourceIds(table, config)).toEqual(['primary'])
  expect(panelSourceIds(table, { ...config, yField: extra.fields.other, yFields: [extra.fields.other] })).toEqual(['primary', 'second'])
  expect(panelSourceIds(table, { ...config, dataSourceIds: [] })).toEqual([])
})

it('starts a new multi-source panel empty, and selecting sources never changes another panel or imports metrics', () => {
  const empty = selectPanelSources(table, config, [])
  expect(empty).toMatchObject({ dataSourceIds: [], xField: '', yField: '', yFields: [], seriesField: '' })
  expect(panelSourceColumns(table, empty)).toEqual([])
  const connected = selectPanelSources(table, empty, ['second'])
  expect(connected).toMatchObject({ dataSourceIds: ['second'], xField: extra.fields.period, yFields: [] })
  expect(panelSourceColumns(table, connected)).toEqual(Object.values(extra.fields))
  expect(config.yFields).toEqual(['value'])
})

it('disconnects all roles belonging to a source and retains the selected remaining source and observations', () => {
  const both = { ...config, yFields: ['value', extra.fields.other], seriesMappings: { [extra.fields.other]: { xField: 'period' } }, rangeLowerField: 'value', rangeUpperField: extra.fields.other, preferredDataSelection: { xField: 'day', yFields: ['value'], seriesField: '' } }
  const onlyExtra = selectPanelSources(table, both, ['second'])
  expect(onlyExtra.yFields).toEqual([extra.fields.other])
  expect(onlyExtra.rangeLowerField).toBe('')
  expect(onlyExtra.preferredDataSelection).toBeUndefined()
  expect(prepareChartData(table, onlyExtra).series[0].data).toEqual([30])
  const project = parseProject(serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table, types: { day: 'text', value: 'number' }, config: { ...config, multiples: { columns: 2, rows: 1, gap: 24, panels: [{ id: 'one', config }, { id: 'two', config: onlyExtra }] } }, step: 'design', multiplesMode: true }))
  expect(project.config.multiples!.panels[1]!.config.dataSourceIds).toEqual(['second'])
})
