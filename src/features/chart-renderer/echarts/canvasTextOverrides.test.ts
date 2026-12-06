import { expect, it } from 'vitest'
import { auditFixture } from '../../../test-fixtures/chartAudit'
import { getChartPlugin } from '../../../core/chartRegistry'
import { canvasTextKey, canvasTextStyle, type CanvasTextTarget } from '../../editor/model/canvasTextEditing'
import { editableCanvasAxisLabels, canvasAxisCoordinate } from './canvasTextOverrides'
import { renderScene, resolveNativeScene } from './renderScene'

it('renders individual category typography with inherited styling for neighbouring ticks', () => {
  const { table, config } = auditFixture('bar')
  const scene = resolveNativeScene(getChartPlugin('bar').compile(table, config))
  const [coordinate, label] = [...editableCanvasAxisLabels(scene)][0]
  const value = coordinate.slice(2)
  const target: CanvasTextTarget = { section: 'x-axis-labels', x: 0, y: 0, category: { axis: 'x', key: label.sourceKey, text: label.displayText } }
  const appearance = canvasTextStyle(config, target)
  const next = appearance.update({ ...appearance.style, weight: 700, color: '#36a476' })
  const option = renderScene(getChartPlugin('bar').compile(table, next)) as { xAxis: { axisLabel: { formatter(value: string, index: number): string; rich: Record<string, { fontWeight: number; color: string }> } } }
  expect(option.xAxis.axisLabel.formatter(value, 0)).toContain('{canvasText0|')
  expect(option.xAxis.axisLabel.rich.canvasText0).toMatchObject({ fontWeight: 700, color: '#36a476' })
  expect(option.xAxis.axisLabel.formatter('1:Категория 2', 1)).not.toContain('{canvasText')
})

it('disables legend toggling and renders typography on one legend entry', () => {
  const { table, config } = auditFixture('bar')
  const target: CanvasTextTarget = { section: 'legend', x: 0, y: 0, legend: { name: 'Значение', text: 'Значение' } }
  const next = { ...config, showLegend: true, showDirectLabels: false, canvasTextOverrides: { [canvasTextKey(target)!]: { style: { weight: 700 } } } }
  const option = renderScene(getChartPlugin('bar').compile(table, next)) as { legend: { selectedMode: boolean; selected: Record<string, boolean>; data: Array<{ name: string; textStyle?: { fontWeight?: number } }> } }
  expect(option.legend.selectedMode).toBe(false)
  expect(Object.values(option.legend.selected).every(Boolean)).toBe(true)
  expect(option.legend.data.find((item) => item.name === 'Значение')?.textStyle?.fontWeight).toBe(700)
  expect(option.legend.data.find((item) => item.name === 'Другой')?.textStyle?.fontWeight).toBeUndefined()
})

it('normalizes ECharts time event identities to the timestamps used by its formatter', () => {
  expect(canvasAxisCoordinate('2025-01-01 00:00:00', true)).toBe(String(+new Date(2025, 0, 1)))
  expect(canvasAxisCoordinate('2025-01-01 00:00:00', false)).toBe('2025-01-01 00:00:00')
})
