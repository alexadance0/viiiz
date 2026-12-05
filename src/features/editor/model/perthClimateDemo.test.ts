import { describe, expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import { createPerthClimateDemoConfig, perthClimateDemoTable } from './perthClimateDemo'
import data from './data/perthClimate.json'
import { parseProject, serializeProject } from '../../projects/project'

describe('official Perth climate example', () => {
  it('retains twelve published monthly means, their precision and distinct observation periods', () => {
    expect(perthClimateDemoTable.rows).toHaveLength(12)
    expect(perthClimateDemoTable.rows[0]).toEqual({ Месяц: 'Янв.', Осадки: 15.9, 'Средний максимум': 31.4, 'Средний минимум': 18.2 })
    expect(perthClimateDemoTable.rows[6]).toEqual({ Месяц: 'Июль', Осадки: 144.3, 'Средний максимум': 18.5, 'Средний минимум': 8.1 })
    expect(perthClimateDemoTable.rows.map((row) => row.Осадки)).toEqual(data.months.map((month) => month.rainfall))
    expect(new Set(perthClimateDemoTable.rows.map((row) => row.Месяц)).size).toBe(12)
    expect(data.temperaturePeriod).toEqual({ from: 1994, to: 2026, availableYears: 32 })
    expect(data.rainfallPeriod).toEqual({ from: 1993, to: 2026, availableYears: 30 })
  })
  it('places rainfall and both temperature series on their own scales and round-trips the project', () => {
    const config = createPerthClimateDemoConfig(), plugin = getChartPlugin('dual-axis')
    expect(plugin.validate(perthClimateDemoTable, config).ok).toBe(true)
    const scene = plugin.compile(perthClimateDemoTable, config)
    if (scene.plot.kind !== 'dual-axis') throw new Error('Expected dual axes')
    expect(scene.plot.layers[0].plot.series.map((series) => series.name)).toEqual(['Осадки'])
    expect(scene.plot.layers[1].plot.series.map((series) => series.name)).toEqual(['Средний максимум', 'Средний минимум'])
    expect(scene.plot.layers.every((layer) => layer.compatibilityConfig.showYTicks && !layer.compatibilityConfig.showHorizontalGrid)).toBe(true)
    const project = { format: 'viiiz-project' as const, version: 1 as const, updatedAt: new Date().toISOString(), table: perthClimateDemoTable, types: { Месяц: 'text' as const, Осадки: 'number' as const, 'Средний максимум': 'number' as const, 'Средний минимум': 'number' as const }, config, step: 'chart' as const, multiplesMode: false }
    expect(parseProject(serializeProject(project)).table.rows).toEqual(perthClimateDemoTable.rows)
  })
})
