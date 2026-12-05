import { expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import { auditFixture } from '../../../test-fixtures/chartAudit'
import { renderScene, resolveNativeScene } from './renderScene'
import { init, type EChartsOption } from 'echarts'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { extendGridLabelBaseline } from './gridLabelBaseline'

type Rule = { id?: string; silent?: boolean; shape: { x1: number; x2: number; y1: number; y2: number } }

it.each(['line', 'violinplot', 'boxplot', 'histogram', 'kde-plot', 'scatter', 'waterfall', 'butterfly'] as const)('%s aligns every axis rule with its grid bounds', (kind) => {
  const fixture = auditFixture(kind)
  const scene = resolveNativeScene(getChartPlugin(kind).compile(fixture.table, { ...fixture.config, showXAxisLine: true, showYAxisLine: true }))
  const option = renderScene(scene) as { graphic: Rule[]; xAxis: { axisLine: { lineStyle: { opacity: number } } } }
  const rules = option.graphic.filter((graphic) => graphic.id?.startsWith('axis-rule:'))
  expect(rules.length).toBeGreaterThan(0)
  expect(option.graphic.some((graphic) => graphic.id?.startsWith('axis-extension:'))).toBe(false)
  for (const rule of rules) {
    const horizontal = rule.id!.includes(':x:')
    const { x1, x2, y1, y2 } = rule.shape
    type Grid = { left: number; top: number; right?: number; bottom?: number; width?: number; height?: number }
    const grids = Array.isArray((option as Record<string, unknown>).grid) ? (option as Record<string, unknown>).grid as Grid[] : [(option as Record<string, unknown>).grid as Grid]
    const index = Number(rule.id!.split(':').at(-1))
    const grid = grids[index] ?? grids[0]
    expect(horizontal ? x1 : y1).toBeCloseTo(horizontal ? grid.left : grid.top)
    expect(horizontal ? x2 : y2).toBeCloseTo(horizontal ? grid.left + (grid.width ?? scene.geometry.canvas.width - grid.left - (grid.right ?? 0)) : grid.top + (grid.height ?? scene.geometry.canvas.height - grid.top - (grid.bottom ?? 0)))
    expect(horizontal ? y1 : x1).toBe(horizontal ? y2 : x2)
    expect(rule.silent).toBe(true)
    if (horizontal && !Array.isArray(option.xAxis)) expect(option.xAxis.axisLine.lineStyle.opacity).toBe(0)
  }
})

it('ends the horizontal rule exactly at the last grid line without reserving an extension', () => {
  const fixture = auditFixture('histogram')
  const scene = resolveNativeScene(getChartPlugin('histogram').compile(fixture.table, fixture.config))
  const option = renderScene(scene) as { graphic: Rule[] }
  const rule = option.graphic.find((graphic) => graphic.id === 'axis-rule:x:0')!
  expect(scene.geometry.reservations['axis-line:left']).toBeUndefined()
  expect(rule.shape.x1).toBe(scene.geometry.plot.x)
  expect(scene.geometry.reservations['axis-line:right']).toBeUndefined()
  expect(rule.shape.x2).toBeCloseTo(scene.geometry.plot.x + scene.geometry.plot.width)
  expect(rule.shape.x2).toBeLessThanOrEqual(scene.geometry.content.x + scene.geometry.content.width)
})

it('does not draw or reserve rules for hidden axes', () => {
  const fixture = auditFixture('violinplot')
  const scene = resolveNativeScene(getChartPlugin('violinplot').compile(fixture.table, { ...fixture.config, showXAxisLine: false, showYAxisLine: false }))
  const option = renderScene(scene) as { graphic: Rule[] }
  expect(option.graphic.some((graphic) => graphic.id?.startsWith('axis-rule:'))).toBe(false)
  expect(Object.keys(scene.geometry.reservations).some((key) => key.startsWith('axis-line:'))).toBe(false)
})

for (const kind of ['line', 'bar', 'dual-axis'] as const) for (const placement of ['outside', 'above-grid'] as const) for (const position of ['top', 'bottom'] as const) {
  it(`${kind} ${placement} ${position}: keeps the baseline continuous and styled independently of the grid`, () => {
    const table = { name: 'axis', columns: ['date', 'value', 'other'], rows: [2021, 2022, 2023].map((year, index) => ({ date: new Date(year, 0, 1), value: 10 + index * 10, other: 10000 + index * 10000 })) }
    const config = { ...createDefaultChartConfig(), kind, xField: 'date', yField: 'value', yFields: ['value', 'other'], valueAxisLabelPlacement: placement, xAxisPosition: position, showYTicks: true, axisLineColor: '#123456', axisLineWidth: 3, gridColor: '#abcdef', gridWidth: 1, yAxisMin: -20000, yAxisMax: 40000, yAxisStep: 20000, canvasWidth: 1000, canvasHeight: 600,
      ...(kind === 'dual-axis' ? { dualAxis: { left: { type: 'bar' as const, stacking: 'none' as const, interpolation: 'linear' as const }, right: { type: 'line' as const, stacking: 'none' as const, interpolation: 'linear' as const }, tickAlignment: 'aligned' as const, gridSide: 'left' as const, matchColors: false, legendSideLabels: false } } : {}) }
    const scene = resolveNativeScene(getChartPlugin(kind).compile(table, config))
    const option = renderScene(scene) as { graphic: Array<Rule & { style: { stroke: string; lineWidth: number } }> }
    const rule = option.graphic.find((item) => item.id === 'axis-rule:x:0')!
    const instance = init(null, undefined, { renderer: 'svg', ssr: true, width: 1000, height: 600 })
    try {
      instance.setOption({ ...option, animation: false } as EChartsOption)
      extendGridLabelBaseline(instance)
      const painted = instance.getZr().storage.getDisplayList().filter((item) => item.type === 'line' && !item.ignore) as unknown as Array<{ shape: Rule['shape']; style: { stroke: string; lineWidth: number; opacity?: number }; ignore: boolean }>
      const grids = painted.filter((item) => item.style.stroke === config.gridColor)
      expect(grids.length).toBeGreaterThan(0)
      for (const line of grids) {
        expect(line.shape.x1).toBeCloseTo(rule.shape.x1)
        expect(line.shape.x2).toBeCloseTo(rule.shape.x2)
        expect(Math.abs(line.shape.y1 - rule.shape.y1)).toBeGreaterThan(1)
      }
      expect(rule.style).toMatchObject({ stroke: config.axisLineColor, lineWidth: 3 })
      const strayTicks = painted.filter((item) => item.style.stroke === config.axisLineColor && item.style.opacity !== 0 && Math.abs(item.shape.y1 - rule.shape.y1) <= 1 && item.shape.y1 === item.shape.y2 && Math.abs(item.shape.x2 - item.shape.x1) < 100)
      expect(strayTicks).toEqual([])
      if (placement === 'above-grid') expect(painted.filter((item) => item.style.stroke === config.axisLineColor && item.style.opacity !== 0 && item.shape.y1 === item.shape.y2 && Math.abs(item.shape.x2 - item.shape.x1) < 100)).toEqual([])
    } finally { instance.dispose() }
  })
}
