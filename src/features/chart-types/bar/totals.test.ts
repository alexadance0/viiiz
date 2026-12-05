import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { compileNativeBarScene } from './compiler'
import { resolveNativeCartesianScene } from './layout'
import { renderNativeBarScene } from '../../chart-renderer/echarts/renderBarScene'
const table = { name: 'data', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 10, b: 20 }, { x: 'B', a: -10, b: 30 }] }
it('never renders stack totals on ordinary columns even if the setting was saved previously', () => {
  expect(compileNativeBarScene(table, { ...createDefaultChartConfig(), kind: 'bar', xField: 'x', yFields: ['a', 'b'], showStackTotals: true }).plot.totals).toEqual([])
})
it('centers stacked labels and calculates separate positive and negative totals', () => {
  const config = { ...createDefaultChartConfig(), kind: 'stacked-bar' as const, xField: 'x', yFields: ['a', 'b'], showValues: true, showStackTotals: true }
  const scene = compileNativeBarScene(table, config)
  expect(scene.plot.series[0].marks[0].label.position).toBe('inside-center')
  expect(scene.plot.totals?.map((total) => total.value)).toEqual([30, 30, -10])
  const resolved = resolveNativeCartesianScene(scene)
  expect(resolved.geometry.reservations['stack-totals:1']).toBeUndefined()
  const option = renderNativeBarScene(resolved as Parameters<typeof renderNativeBarScene>[0]) as { series: Array<{ id?: string; data: number[][] }> }
  expect(option.series.find((item) => item.id?.startsWith('stack-totals:'))?.data).toEqual([[0, 30], [1, 30], [1, -10]])
})
it.each(['normalized-stacked-bar', 'horizontal-normalized-stacked-bar'] as const)('ignores saved stack totals on %s', (kind) => {
  const scene = compileNativeBarScene(table, { ...createDefaultChartConfig(), kind, xField: 'x', yFields: ['a', 'b'], showStackTotals: true })
  expect(scene.plot.totals).toEqual([])
})
