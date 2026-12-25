import { expect, it } from 'vitest'
import { createChartFile, type ChartInput } from './chart'
import { parseProject } from '../features/projects/project'
import { compileNativeLineScene } from '../features/chart-types/line/compiler'
import { applyChanges } from './edit'

const series = (x: (number|string)[], overrides: Partial<ChartInput> = {}): ChartInput => ({
  kind: 'line', title: 'Показатель', xLabel: 'Период', yLabel: 'Доля', rows: x.map((x, i) => ({ x, y: i + 1 })), ...overrides,
})
const project = (input: ChartInput) => parseProject(createChartFile(input))

it.each([
  [['январь 2024','февраль 2024'], 'monthly', 1],
  [['2024-01','2024-04'], 'monthly', 3],
  [['2024 Q1','II квартал 2024'], 'quarterly', 3],
  [['2024-W01','2024-W02'], 'weekly', 0],
  [['28.02.2024','29.02.2024'], 'daily', 1],
  [['2024-02-28','2024-02-29'], 'daily', 1],
  [['12/31/2023','01/02/2024'], 'daily', 0],
] as const)('recognizes %j and preserves raw values', (dates, frequency, month) => {
  const { table, types } = project(series([...dates]))
  expect(types.Период).toBe('date')
  expect(table.timeProfiles?.Период.frequency).toBe(frequency)
  expect((table.rows[1].Период as Date).getMonth()).toBe(month)
  expect(table.rawRows?.map(r => r.Период)).toEqual(dates)
})

it('uses a continuous calendar for sparse years, even after an edit', () => {
  const input = series([2000, '2001', 2002, 2010, 2024])
  const file = createChartFile(applyChanges(input, { title: 'Новый график' }))
  expect(file).toContain('2000-01-01T00:00:00"')
  const { table, config } = parseProject(file)
  const scene = compileNativeLineScene(table, config)
  expect(scene.plot.dateAxis?.frequency).toBe('annual')
  expect(scene.plot.dateAxis).toMatchObject({ step: { unit: 'year' } })
  expect(scene.plot.dateAxis?.ticks.length).toBeLessThan(14)
  expect(scene.plot.categories).toHaveLength(5)
  expect(config.seriesStyles.Доля.showMarker).toBe(true)
})
it('requires clarification instead of guessing ambiguous, invalid or mixed dates', () => {
  expect(() => project(series(['03/04/2025','04/05/2025']))).toThrow('ambiguous')
  expect(() => project(series(['2024-02-30','2024-03-01']))).toThrow('invalid')
  expect(project(series([2000, 2001], { xFormat: 'text' })).types.Период).toBe('text')
  expect(project(series(['0012','0013'], { xLabel: 'Код' })).table.rows[0].Код).toBe('0012')
  expect(project(series([2020,2021], { xLabel: 'Цена' })).types.Цена).toBe('number')
})
it('reads localized percentages, currency, negatives and spaces without rescaling numeric series', () => {
  const numbers = (ys: string[]) => project(series([], { rows: ys.map((y,i) => ({ x: 2020+i, y })) }))
  const p = numbers(['12,5%', '−3.25 %'])
  expect(p.table.rows.map(row => row.Доля)).toEqual([12.5,-3.25])
  expect(p.config.numberSuffix).toBe('%')
  const r = numbers(['1 250 000 ₽','900,5 ₽'])
  expect(r.table.rows.map(row => row.Доля)).toEqual([1250000,900.5])
  expect(r.config.numberSuffix).toBe(' ₽')
  expect(() => numbers(['1%2'])).toThrow('misplaced unit')
  expect(() => numbers(['1,234'])).toThrow()
  expect(() => numbers(['1 €','2 ₽'])).toThrow()
})
it('keeps dense lines clean, respects manual controls and makes short bars readable', () => {
  const dense = series(Array.from({ length: 28 }, (_,i) => 1995+i))
  expect(project(dense).config.seriesStyles.Доля.showMarker).toBe(false)
  const manual = project({ ...dense, settings: { seriesStyles: { Доля: { showMarker: true, lineWidth: 6 } }, gridColor: '#222222' } })
  expect(manual.config).toMatchObject({ seriesStyles: { Доля: { showMarker: true, lineWidth: 6 } }, gridColor: '#222222' })
  expect(project(series(['А','Б'], { kind: 'bar' })).config).toMatchObject({ yAxisMin: 0, showValues: true })
  const pair = { kind: 'line' as const, title: 'Ряды', xLabel: 'Дата', yLabels: ['А','Б'], rows: [{ x: '2023-01', values:[1,3] }, { x:'2023-02',values:[1,5] }] }
  expect(project(pair).config).toMatchObject({ showDirectLabels: true, showLegend: false })
  expect(project({ ...pair, settings: { showLegend: true } }).config.showDirectLabels).toBeFalsy()
})

it('uses native endpoint labels and separates units from values', () => {
  const {config} = project(series([2020,2021,2022], {ySuffix:' млн', settings:{valueLabelEnds:'last'}}))
  expect(config).toMatchObject({showValues:true,valueLabelMode:'ends',valueLabelEnds:'last',
    valueLabelColorBySeries:true,yAxisAffixScope:'last',valueLabelAffixesLinked:false,valueLabelSuffix:''})
  const bar = project(series(['А','Б'], {kind:'horizontal-bar',ySuffix:'%'})).config
  expect(bar.barValueLabelAbsorption).toBe(true)
  expect(bar.valueLabelAffixesLinked).not.toBe(false)
  const custom = project(series(['А','Б'], {kind:'bar',ySuffix:' млн',
    settings:{barValueLabelAbsorption:false,valueLabelAffixesLinked:true,yAxisAffixScope:'all'}}))
  expect(custom.config).toMatchObject({barValueLabelAbsorption:false,valueLabelAffixesLinked:true,yAxisAffixScope:'all'})
})
