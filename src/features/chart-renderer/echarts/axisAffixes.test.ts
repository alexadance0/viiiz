import { describe, expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import type { ChartConfig } from '../../../core/types'

const table = { name: 'Affixes', columns: ['x', 'y'], rows: [{ x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }] }
const config = { ...createDefaultChartConfig(), xField: 'x', yField: 'y', yFields: ['y'], seriesField: '', aggregation: 'none', yAxisMin: 0, yAxisMax: 30, yAxisStep: 10 } satisfies ChartConfig
interface Text { type: string; style: Record<string, unknown> }
interface Option {
  grid: { left: number; right: number }
  xAxis: { axisLabel: { formatter(value: number | string, index?: number): string } }
  yAxis: { axisLabel: { margin: number; formatter(value: number): string } }
  series: Array<{ name: string; data: unknown[][]; renderItem(params: unknown, api: { value(index: number): unknown; coord(value: unknown[]): number[] }): { type: string; children: Text[] } }>
}
const build = (kind: ChartConfig['kind'], overrides: Partial<ChartConfig> = {}) => getChartPlugin(kind).buildOption(table, { ...config, kind, ...overrides }) as unknown as Option

describe('axis affix placement', () => {
  it('hides value affixes with the value scale on horizontal bars', () => {
    const option = build('horizontal-bar', { showYAxisLabels: false, xAxisNumberSuffix: '%', xAxisAffixScope: 'edges' })
    expect(option.series.some((item) => item.name === '__x-axis-edge-affixes')).toBe(false)
  })
  it.each(['bar', 'line', 'scatter'] as const)('%s keeps ordinary Y labels in the same rail for every edge scope', (kind) => {
    const plain = build(kind)
    for (const yAxisAffixScope of ['first', 'last', 'edges'] as const) {
      const option = build(kind, { numberPrefix: 'USD ', numberSuffix: ' thousand dollars', yAxisAffixScope })
      expect(option.grid.left).toBe(plain.grid.left)
      expect(option.yAxis.axisLabel.margin).toBe(plain.yAxis.axisLabel.margin)
      expect(option.yAxis.axisLabel.formatter(10)).toBe('10')
    }
    expect(build(kind, { numberSuffix: ' thousand dollars', yAxisAffixScope: 'all' }).grid.left).toBeGreaterThan(plain.grid.left)
  })

  it.each(['bar', 'line', 'scatter', 'horizontal-bar'] as const)('%s gives X edges a glyph silhouette and leaves middle ticks bare', (kind) => {
    const option = build(kind, { xAxisNumberPrefix: '≈ ', xAxisNumberSuffix: ' years', xAxisAffixScope: 'edges', canvasBackground: '#151515' })
    const series = option.series.find((item) => item.name === '__x-axis-edge-affixes')!
    expect(series).toBeDefined()
    expect(series.data).toHaveLength(2)
    for (const values of series.data) {
      const rendered = series.renderItem({ coordSys: { x: 100, y: 20, width: 300, height: 200 } }, { value: (index) => values[index], coord: () => [100, 220] })
      expect(rendered.type).toBe('group')
      expect(rendered.children).toHaveLength(2)
      const [halo, foreground] = rendered.children
      expect(halo.style).toMatchObject({ fill: '#151515', stroke: '#151515', lineJoin: 'round' })
      expect(foreground.style.text).toContain(' years')
      expect(foreground.style.stroke).toBeUndefined()
      expect(foreground.style.backgroundColor).toBeUndefined()
      expect(halo.style.text).toBe(foreground.style.text)
    }
    const label = kind === 'bar' || kind === 'line' ? option.xAxis.axisLabel.formatter(kind === 'line' ? 1 : '', 1) : option.xAxis.axisLabel.formatter(20)
    expect(label).toBe('20')
  })
})

it('rotates measure affixes with the bars while keeping the legacy X fallback', () => {
  const values = { numberPrefix: '≈', numberSuffix: '%', xAxisNumberSuffix: ' kg' }
  expect(build('horizontal-bar', values).xAxis.axisLabel.formatter(20)).toBe('≈20%')
  expect(build('bar', values).yAxis.axisLabel.formatter(20)).toBe('≈20%')
  expect(build('horizontal-bar', { xAxisNumberSuffix: ' kg' }).xAxis.axisLabel.formatter(20)).toBe('20 kg')
  expect(build('horizontal-bar', { ...values, yAxisAffixScope: 'last' }).xAxis.axisLabel.formatter(20)).toBe('20')
})
