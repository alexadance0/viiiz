import { expect, it } from 'vitest'
import { containNativeValueLabels, containValueLabel } from './valueLabelBounds'
const plot = { x: 40, y: 30, width: 300, height: 200 }
it('contains labels on every side without changing their alignment or the plot', () => {
  expect(containValueLabel({ x: 40, y: 20, align: 'right', verticalAlign: 'bottom' }, 60, 20, plot)).toEqual({ x: 100, y: 50, align: 'right', verticalAlign: 'bottom' })
  expect(containValueLabel({ x: 350, y: 240, align: 'left', verticalAlign: 'top' }, 60, 20, plot)).toEqual({ x: 280, y: 210, align: 'left', verticalAlign: 'top' })
  expect(plot).toEqual({ x: 40, y: 30, width: 300, height: 200 })
})
it('preserves the native overlap policy and does not attach layout to series without value labels', () => {
  const option = { series: [{ type: 'line', data: [{ label: { show: false } }] }, { type: 'bar', label: { show: true }, labelLayout: { hideOverlap: true } }] }
  containNativeValueLabels(option, plot)
  expect(option.series[0]).not.toHaveProperty('labelLayout')
  const layout = option.series[1].labelLayout as unknown as (params: unknown) => unknown
  expect(layout({ dataIndex: 0, labelRect: { x: 320, y: 220, width: 60, height: 20 } })).toEqual({ hideOverlap: true, dx: -40, dy: -10 })
  expect(layout({ dataIndex: 1, labelRect: { width: 60, height: 20 } })).toEqual({ hideOverlap: true })
})
it('keeps direct legends and axis affixes in their own measured rails', () => {
  const option = { series: [{ name: '__x-axis-edge-affixes', type: 'line', label: { show: true } }, { name: 'Legend', type: 'line', data: [{ directLegendLabel: true, label: { show: true } }] }] }
  containNativeValueLabels(option, plot)
  expect(option.series.every((series) => !('labelLayout' in series))).toBe(true)
})
it('does not move the native line end label when the same line has point labels', () => {
  const option = { series: [{ type: 'line', label: { show: true }, endLabel: { show: true }, labelLayout: () => ({ dy: 2 }) }] }
  containNativeValueLabels(option, plot)
  const layout = option.series[0].labelLayout as (params: unknown) => unknown
  expect(layout({ labelRect: { x: 350, y: 100, width: 60, height: 20 } })).toEqual({ dy: 2 })
})
it('uses the configured overlap policy for distributions with native observation labels', () => {
  for (const hideOverlap of [true, false]) {
    const option = { series: [{ type: 'scatter', data: [{ label: { show: true } }] }] }
    containNativeValueLabels(option, plot, hideOverlap)
    const layout = (option.series[0] as unknown as { labelLayout: (params: unknown) => unknown }).labelLayout
    expect(layout({ dataIndex: 0, labelRect: { x: 100, y: 100, width: 40, height: 20 } })).toEqual({ hideOverlap })
  }
})
