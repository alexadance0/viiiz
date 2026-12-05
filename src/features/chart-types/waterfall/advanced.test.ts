import { expect, it } from 'vitest'
import { compileNativeWaterfallScene } from './compiler'
import { resolveNativeWaterfallScene } from './layout'
import { renderWaterfallScene } from '../../chart-renderer/echarts/renderWaterfallScene'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'

const table = { name: 'bridge', columns: ['x', 'value', 'group'], rows: [{ x: 'Начало', value: 1000, group: 'База' }, { x: 'Продажи', value: 1030, group: 'Операции' }, { x: 'Расходы', value: 1010, group: 'Операции' }] }
const config = { ...createDefaultChartConfig(), kind: 'waterfall' as const, xField: 'x', yField: 'value', yFields: ['value'], showValues: true, waterfallInput: 'totals' as const }
it('separates the start color and value from signed changes and edits summary labels', () => {
  const original = compileNativeWaterfallScene(table, config)
  const total = original.plot.categories.at(-1)!
  const scene = compileNativeWaterfallScene(table, { ...config, waterfallSignMode: 'custom', waterfallPositivePrefix: 'рост ', waterfallNegativePrefix: 'спад ', waterfallStartColor: '#168a72', categoryLabelOverrides: { x: { [total.coordinate]: 'Всего' } } })
  expect(scene.plot.marks[0]).toMatchObject({ style: { color: '#168a72' }, label: { text: '1 000' } })
  expect(scene.plot.marks[1].label.text).toContain('рост ')
  expect(scene.plot.categories.at(-1)?.label).toBe('Всего')
  expect(scene.plot.marks.at(-1)?.displayCategory).toBe('Всего')
  const resolved = resolveNativeWaterfallScene(scene)
  const marks = scene.plot.marks.map((mark) => resolved.waterfallGeometry.marks[mark.id].rect)
  const connector = Object.values(resolved.waterfallGeometry.connectors)[0]
  expect(connector.x1).toBeCloseTo(marks[0].x + marks[0].width)
  expect(connector.x2).toBeCloseTo(marks[1].x)
})
it('derives changes from cumulative input without altering the source table', () => {
  const scene = compileNativeWaterfallScene(table, config)
  expect(scene.plot.marks.map((mark) => mark.value)).toEqual([1000, 30, -20, 1010])
  expect(table.rows[1].value).toBe(1030)
})
it('inserts stable subtotals after contiguous groups without double counting', () => {
  const scene = compileNativeWaterfallScene(table, { ...config, waterfallSubtotals: true, waterfallGroupField: 'group' })
  expect(scene.plot.marks.map((mark) => [mark.displayCategory, mark.end])).toEqual([['Начало', 1000], ['Итог: База', 1000], ['Продажи', 1030], ['Расходы', 1010], ['Итог: Операции', 1010], ['Итого', 1010]])
  expect(new Set(scene.plot.categories.map((category) => category.coordinate)).size).toBe(scene.plot.categories.length)
})
it('focuses on changes and renders summary columns entirely inside the plot', () => {
  const source = compileNativeWaterfallScene(table, { ...config, waterfallFocusChanges: true })
  expect(source.plot.valueDomain.min).toBeGreaterThan(0)
  const scene = resolveNativeWaterfallScene(source)
  const rendered = renderWaterfallScene(scene) as { series: Array<{ renderItem(params: { dataIndex: number }): { children: Array<{ type: string }> } }> }
  expect(rendered.series[0].renderItem({ dataIndex: 0 }).children[0].type).toBe('rect')
  for (const mark of Object.values(scene.waterfallGeometry.marks)) {
    expect(mark.rect.y).toBeGreaterThanOrEqual(scene.geometry.plot.y)
    expect(mark.rect.y + mark.rect.height).toBeLessThanOrEqual(scene.geometry.plot.y + scene.geometry.plot.height + 1)
  }
})
