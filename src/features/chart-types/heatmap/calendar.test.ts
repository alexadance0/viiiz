import { expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { compileNativeHeatmapScene } from './compiler'
import { resolveNativeHeatmapScene } from './layout'
import { resolveCalendarLayout } from './calendar'

const plugin = getChartPlugin('calendar-heatmap')
const config = {
  ...createDefaultChartConfig(), ...plugin.defaultConfig,
  kind: 'calendar-heatmap' as const, xField: 'date', yField: 'value', yFields: ['value'],
  heatmapMissingColor: '#cccccc', showXAxisLabels: true, showYAxisLabels: true,
}

it('aggregates observations by day and lays out square Monday-first weeks across leap day', () => {
  const table: DataTable = {
    name: 'Daily observations', columns: ['date', 'value'],
    rows: [
      { date: '2024-03-04', value: 0 },
      { date: '2024-02-29T08:00:00', value: 4 },
      { date: new Date(2024, 1, 29, 17), value: 8 },
      { date: '2024-02-30', value: 100 },
    ],
  }
  expect(plugin.validate(table, config).ok).toBe(true)
  expect(plugin.validate(table, { ...config, xField: 'value' }).ok).toBe(false)
  const scene = resolveNativeHeatmapScene(compileNativeHeatmapScene(table, { ...config, calendarSquareCells: true }))
  const cells = scene.plot.rows[0].cells
  expect(cells).toHaveLength(366)
  expect(cells[59]).toMatchObject({ value: 6, displayCategory: expect.stringContaining('29 февраля') })
  expect(cells[60]).toMatchObject({ value: null, color: '#cccccc' })
  expect(cells[63].value).toBe(0)
  const thursday = scene.geometry.heatmap.cells[cells[59].id]
  const monday = scene.geometry.heatmap.cells[cells[63].id]
  expect(thursday.width).toBeGreaterThan(0)
  expect(thursday.width).toBe(thursday.height)
  expect(monday.x - thursday.x).toBeCloseTo(thursday.width)
  expect(thursday.y - monday.y).toBeCloseTo(thursday.height * 3)
})

it.each(['weeks', 'month-days', 'month-years'] as const)('fits %s inside the plot and only reserves space for a visible color scale', (calendarHeatmapLayout) => {
  const table: DataTable = { name: 'Temperatures', columns: ['date', 'value'], rows: [
    { date: '2022-01-01', value: -10 },
    { date: '2023-01-01', value: 15 },
    { date: '2024-01-01', value: 40 },
  ] }
  const resolve = (heatmapShowScale: boolean, heatmapScalePosition: 'right' | 'bottom') => resolveNativeHeatmapScene(compileNativeHeatmapScene(table, {
    ...config, canvasWidth: 1100, canvasHeight: 870, calendarHeatmapLayout, heatmapScalePosition, heatmapShowScale,
  }))
  const withRightScale = resolve(true, 'right')
  const hidden = resolve(false, 'right')
  expect(hidden.geometry.heatmap.scale).toBeUndefined()
  expect(hidden.geometry.reservations['guide:color-scale']).toBeUndefined()
  expect(hidden.geometry.plot).toEqual(resolve(false, 'bottom').geometry.plot)
  expect(hidden.geometry.plot.width).toBeGreaterThan(withRightScale.geometry.plot.width)
  expect(hidden.geometry.plot.height).toBeGreaterThan(resolve(true, 'bottom').geometry.plot.height)
  const { plot, heatmap, canvas } = withRightScale.geometry
  const cells = Object.values(heatmap.cells)
  expect(Math.max(...cells.map((cell) => cell.x + cell.width))).toBeLessThanOrEqual(plot.x + plot.width + .001)
  expect(Math.max(...cells.map((cell) => cell.y + cell.height))).toBeCloseTo(plot.y + plot.height)
  const bar = heatmap.scale!.bar
  expect(bar.x).toBeGreaterThan(plot.x + plot.width)
  expect(bar.x + bar.width).toBeLessThan(canvas.width)
  if (calendarHeatmapLayout !== 'month-years') {
    const labels = heatmap.calendarLabels!
    expect(labels.find((label) => label.text === '2022')!.y).toBeLessThan(labels.find((label) => label.text === 'янв')!.y)
  }
})

it('lays out months and days in separate year grids with a common color domain', () => {
  const table: DataTable = {
    name: 'Daily observations', columns: ['date', 'value'], rows: [
      { date: '2023-02-28', value: 4 },
      { date: '2023-02-28', value: 6 },
      { date: '2024-02-28', value: 8 },
      { date: '29 февраля 2024', value: 0 },
      { date: '2024-02-30', value: 100 },
      { date: '2024-03-29', value: 10 },
    ],
  }
  const scene = resolveNativeHeatmapScene(compileNativeHeatmapScene(table, { ...config, calendarHeatmapLayout: 'month-days' }))
  const cells = scene.plot.rows[0].cells
  expect(cells).toHaveLength(365 + 366)
  const cell = (label: string) => cells.find(({ displayCategory }) => displayCategory.startsWith(label))!
  expect(cell('28 февраля 2023').value).toBe(5)
  expect(cell('28 февраля 2024').value).toBe(8)
  expect(cell('29 февраля 2024').value).toBe(0)
  expect(cell('1 февраля 2024').value).toBeNull()
  expect(cell('29 февраля 2023')).toBeUndefined()
  expect(cell('30 февраля')).toBeUndefined()
  const bounds = (label: string) => scene.geometry.heatmap.cells[cell(label).id]
  const feb = bounds('29 февраля 2024'), mar = bounds('29 марта 2024')
  expect(feb.y).toBe(mar.y)
  expect(mar.x - feb.x).toBeCloseTo(feb.width)
  expect(bounds('28 февраля 2023').x).toBe(bounds('28 февраля 2024').x)
  expect(bounds('28 февраля 2023').y).toBeLessThan(bounds('28 февраля 2024').y)
  expect(scene.geometry.heatmap.calendarLabels?.filter(({ id }) => id.startsWith('calendar-matrix-year:')).map(({ text }) => text)).toEqual(['2023', '2024'])
  expect(scene.guides).toMatchObject([{ kind: 'color-scale', minimum: 0, maximum: 10 }])
})

it('groups monthly periods and dated observations in the same cell with newest years first', () => {
  const table: DataTable = {
    name: 'Monthly observations', columns: ['date', 'value'], rows: [
      { date: '2022-02', value: 8 },
      { date: '2024-02', value: 4 },
      { date: new Date(2024, 1, 22), value: 6 },
      { date: '2024-Q1', value: 100 },
    ],
  }
  const monthly = { ...config, calendarHeatmapLayout: 'month-years' as const, aggregation: 'sum' as const }
  const monthlyTable = { ...table, rows: table.rows.slice(0, 2) }
  expect(plugin.validate(monthlyTable, monthly).ok).toBe(true)
  expect(resolveCalendarLayout(monthlyTable, 'date', 'value')).toBe('month-years')
  expect(resolveCalendarLayout(table, 'date', 'value', 'month-days')).toBe('month-days')
  const scene = resolveNativeHeatmapScene(compileNativeHeatmapScene(table, monthly))
  const cells = scene.plot.rows[0].cells
  expect(cells).toHaveLength(24)
  const current = cells[13], older = cells[1]
  expect(current).toMatchObject({ value: 10, displayCategory: expect.stringContaining('февраль 2024') })
  expect(older.value).toBe(8)
  expect(cells[12].value).toBeNull()
  const currentBounds = scene.geometry.heatmap.cells[current.id]
  const olderBounds = scene.geometry.heatmap.cells[older.id]
  expect(currentBounds.x).toBe(olderBounds.x)
  expect(currentBounds.y).toBeLessThan(olderBounds.y)
  expect(scene.geometry.heatmap.calendarLabels?.filter(({ id }) => id.startsWith('calendar-matrix-row:')).map(({ text }) => text)).toEqual(['2024', '2022'])
})
