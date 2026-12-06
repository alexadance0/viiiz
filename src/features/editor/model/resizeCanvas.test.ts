import { expect, it } from 'vitest'
import { resizeCanvas } from './resizeCanvas'
import { setWaterfallRoleColor } from './waterfallAppearance'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { compileNativeWaterfallScene } from '../../chart-types/waterfall/compiler'
import { resolveNativeWaterfallScene } from '../../chart-types/waterfall/layout'
import { renderWaterfallScene } from '../../chart-renderer/echarts/renderWaterfallScene'

it('adds pixels to the canvas without scaling its surrounding text and limits the minimum plot size', () => {
  const size = { width: 1000, height: 600 }, plot = { width: 800, height: 400 }
  expect(resizeCanvas(size, plot, { width: 100, height: -50 })).toEqual({ width: 1100, height: 550 })
  expect(resizeCanvas(size, plot, { width: -9000, height: -9000 })).toEqual({ width: 320, height: 320 })
  expect(resizeCanvas(size, plot, { width: 90000, height: 90000 })).toEqual({ width: 10000, height: 10000 })
})
it('lets the canvas grow around wrapped headings while preserving the requested plot height', () => {
  const measure = (size: { width: number; height: number }) => ({ width: size.width - 200, height: size.height - 200 - (size.width < 700 ? 60 : 0) })
  const size = { width: 1000, height: 600 }
  const reflow = { axis: 'width' as const, measurePlot: measure, initialPlot: measure(size) }
  expect(resizeCanvas(size, { width: 720, height: 350 }, { width: -500, height: 0 }, reflow)).toEqual({ width: 500, height: 660 })
  expect(resizeCanvas(size, { width: 720, height: 350 }, { width: 100, height: 0 }, reflow)).toEqual({ width: 1100, height: 600 })
})
it('applies the start color even when a saved first column had an individual color', () => {
  const table = { name: 'waterfall', columns: ['x', 'value'], rows: [{ x: 'A', value: 100 }, { x: 'B', value: -20 }] }
  const config = { ...createDefaultChartConfig(), kind: 'waterfall' as const, xField: 'x', yFields: ['value'] }
  const key = compileNativeWaterfallScene(table, config).plot.marks[0].legacyKey
  const changed = setWaterfallRoleColor(table, { ...config, elementStyles: { [key]: { color: '#202027', label: 'Начало' } } }, 'waterfallStartColor', '#1923e3')
  expect(compileNativeWaterfallScene(table, changed).plot.marks[0]).toMatchObject({ style: { color: '#1923e3' }, label: { text: 'Начало' } })
  const scene = resolveNativeWaterfallScene(compileNativeWaterfallScene(table, { ...changed, waterfallConnectorWidth: 3, waterfallConnectorType: 'solid', waterfallConnectorOpacity: .4 }))
  const option = renderWaterfallScene(scene) as { graphic: Array<{ id?: string; style?: object }> }
  expect(option.graphic.find((item) => item.id?.startsWith('waterfall-connector:'))?.style).toMatchObject({ lineWidth: 3, opacity: .4, lineDash: undefined })
  expect(compileNativeWaterfallScene(table, { ...config, waterfallShowConnectors: false }).plot.connectors).toEqual([])
})
