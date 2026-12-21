import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chartElementColor, chartValueLabelSelections, getChartPlugin } from '../../../core/chartRegistry'
import { barSeriesGeometry } from '../../../core/chartLabels'
import { barFixtures } from '../../../test-fixtures/charts/bar'
import { resolveNativeBarScene } from '../../chart-types/bar/layout'
import { NATIVE_BAR_KINDS } from '../../chart-types/bar/compiler'
import { renderScene } from './renderScene'

describe('native ECharts bar adapter', () => {
  it('treats a negative group gap from an older project as zero', () => {
    const source = barFixtures[0]
    const config = { ...source.config, barSeriesGap: -20 }
    const option = getChartPlugin('bar').buildOption(source.table, config) as { series: Array<{ barGap?: string }> }
    expect(option.series[0].barGap).toBe('0%')
    const first = barSeriesGeometry(100, config, 2, 0, false)
    const second = barSeriesGeometry(100, config, 2, 1, false)
    expect(second.offset - first.offset).toBe(first.width)
  })

  it('draws an edge label with units once instead of leaving a second bare number underneath', () => {
    const source = barFixtures[0]
    const option = getChartPlugin('bar').buildOption(source.table, { ...source.config, numberSuffix: ' mm', yAxisAffixScope: 'last' }) as { yAxis: { max: number; axisLabel: { formatter(value: number): string } }; series: Array<{ name: string }> }
    expect(option.yAxis.axisLabel.formatter(option.yAxis.max)).toBe('')
    expect(option.series.filter((series) => series.name === '__y-axis-edge-affixes')).toHaveLength(1)
  })

  it('keeps individual 100% widths equal to the group default and allows 200% widths without shifting centers', () => {
    const source = barFixtures[0]
    const table = { name: 'Width', columns: ['Category', 'Value'], rows: [{ Category: 'A', Value: 10 }] }
    const shapes = [50, 100, 200].map((barWidth) => {
      const option = getChartPlugin('bar').buildOption(table, { ...source.config, kind: 'bar', xField: 'Category', yField: 'Value', yFields: ['Value'], seriesField: '', barWidth: 68, elementStyles: { ['Value\u001fstring:A']: { barWidth } } }) as {
        series: Array<{ name: string; renderItem?: (params: unknown, api: { value(index: number): number; coord(value: [number, number]): [number, number]; size(value: [number, number]): [number, number] }) => { shape: { x: number; width: number } } }>
      }
      return option.series.find((series) => series.name.startsWith('__native-bar:'))!.renderItem!(null, { value: (index) => index ? 10 : 0, coord: ([x, y]) => [50 + x * 100, 200 - y], size: () => [100, 100] }).shape
    })
    expect(shapes.map((shape) => shape.width)).toEqual([34, 68, 136])
    expect(shapes.map((shape) => shape.x + shape.width / 2)).toEqual([50, 50, 50])
  })

  it.each(['bar', 'horizontal-bar', 'stacked-bar'] as const)('%s places dates by elapsed time in native bars and custom label layers', (kind) => {
    const source = barFixtures[0]
    const dates = [new Date(1950, 0, 1), new Date(2010, 0, 1), new Date(2025, 0, 1)]
    const table = { name: 'Uneven dates', columns: ['Date', 'Value'], rows: dates.map((Date, index) => ({ Date, Value: index + 1 })) }
    const option = getChartPlugin(kind).buildOption(table, { ...source.config, kind, xField: 'Date', yField: 'Value', yFields: ['Value'], seriesField: '', showValues: true, barValueLabelAbsorption: true, barBorderWidth: 1, dateLabelFormat: 'year-full', xAxisStep: 10 }) as {
      xAxis: { type: string; min: number; max: number }
      yAxis: { type: string; min: number; max: number }
      series: Array<{ name: string; data: Array<{ value: number[] }> }>
    }
    const axis = kind === 'horizontal-bar' ? option.yAxis : option.xAxis
    expect(axis.type).toBe('time')
    expect(axis.min).toBeLessThan(+dates[0])
    expect(axis.max).toBeGreaterThan(+dates[2])
    expect(+dates[0] - axis.min).toBeCloseTo(axis.max - +dates[2], 2)
    expect(option.series[0].data.map((point) => point.value[0])).toEqual(dates.map(Number))
    for (const series of option.series.filter((item) => item.name.startsWith('__native-bar:') || item.name.startsWith('__bar-value-labels:'))) {
      expect(series.data.every((point) => dates.some((date) => +date === point.value[0]))).toBe(true)
    }
  })

  it('uses resolved Viiiz geometry as an authoritative containLabel-free grid', () => {
    const source = barFixtures.find((fixture) => fixture.name === 'both non-default sides')!
    const scene = getChartPlugin('bar').compile(source.table, source.config)
    const resolved = resolveNativeBarScene(scene)
    const option = renderScene(resolved) as { grid: { left: number; top: number; right: number; bottom: number; containLabel: boolean } }
    expect(option.grid).toEqual({ left: resolved.geometry.plot.x, top: resolved.geometry.plot.y, right: resolved.geometry.canvas.width - resolved.geometry.plot.x - resolved.geometry.plot.width, bottom: resolved.geometry.canvas.height - resolved.geometry.plot.y - resolved.geometry.plot.height, containLabel: false, outerBoundsMode: 'none' })
    expect(resolved.geometry.reservations).toHaveProperty('axis:category')
    expect(resolved.geometry.reservations).toHaveProperty('axis:value')
  })

  it.each(NATIVE_BAR_KINDS)('%s compiles, renders and serves helpers when buildOption throws', (kind) => {
    const source = barFixtures[2]
    const plugin = getChartPlugin(kind)
    const original = plugin.buildOption
    plugin.buildOption = () => { throw new Error('legacy builder reached') }
    try {
      const config = { ...source.config, kind }
      expect(() => renderScene(plugin.compile(source.table, config))).not.toThrow()
      expect(chartElementColor(source.table, config, `first\u001fstring:Alpha`)).toBeTruthy()
      expect(chartValueLabelSelections(source.table, config)).not.toHaveLength(0)
    } finally { plugin.buildOption = original }
  })

  it('constrains horizontal wrap to the category rail and gives truncation a width', () => {
    const source = barFixtures[0]
    const plugin = getChartPlugin('horizontal-bar')
    const resolved = resolveNativeBarScene(plugin.compile(source.table, { ...source.config, kind: 'horizontal-bar', xAxisLabelOverflow: 'wrap' }))
    const option = renderScene(resolved) as { yAxis: { axisLabel: { width?: number; formatter: (value: string, index: number) => string } } }
    expect(option.yAxis.axisLabel.width).toBeUndefined()
    expect(option.yAxis.axisLabel.formatter('', 0)).toBe(resolved.plot.categories[0].label)
    const truncated = renderScene(getChartPlugin('bar').compile(source.table, { ...source.config, xAxisLabelOverflow: 'truncate' })) as { xAxis: { axisLabel: { width: number; overflow: string } } }
    expect(truncated.xAxis.axisLabel.width).toBeGreaterThan(0)
    expect(truncated.xAxis.axisLabel.overflow).toBe('truncate')
  })

  it.each(['inside-top', 'inside-bottom'] as const)('anchors horizontal %s labels within the bar edge', (position) => {
    const source = barFixtures[0]
    const option = renderScene(getChartPlugin('horizontal-bar').compile(source.table, { ...source.config, kind: 'horizontal-bar', barOrientation: 'horizontal', showValues: true, valueLabelPosition: position, palette: ['#fff'], barFillOpacity: .1 })) as { series: Array<{ data: Array<{ label: { align: string; color: string } }> }> }
    expect(option.series[0].data[0].label).toMatchObject({ align: position === 'inside-top' ? 'right' : 'left', color: '#202027' })
  })

  it('uses automatic label placement independently for each series', () => {
    const source = barFixtures[2]
    const option = renderScene(getChartPlugin('bar').compile(source.table, { ...source.config, showValues: true, barValueLabelAbsorption: false, seriesStyles: { first: { barValueLabelAbsorption: true }, second: { barValueLabelAbsorption: false } } })) as { series: Array<{ name: string; data: Array<{ label?: { show?: boolean } }> }> }
    expect(option.series.some((item) => item.name === '__bar-value-labels:first')).toBe(true)
    expect(option.series.some((item) => item.name === '__bar-value-labels:second')).toBe(false)
    expect(option.series.find((item) => item.name === 'first')?.data[0].label?.show).toBe(false)
    expect(option.series.find((item) => item.name === 'second')?.data[0].label?.show).toBe(true)
  })

  it('suppresses native emphasis labels when a separate absorbed layer owns the values', () => {
    const source = barFixtures[0]
    const option = renderScene(getChartPlugin('bar').compile(source.table, { ...source.config, showValues: true, barValueLabelAbsorption: true, showDirectLabels: true })) as { series: Array<{ name: string; data: Array<{ label?: { show?: boolean }; emphasis?: { label: { show?: boolean } } }> }> }
    expect(option.series[0].data.every((point) => !point.label?.show && !point.emphasis?.label.show)).toBe(true)
    expect(option.series.some((series) => series.name.startsWith('__bar-value-labels:'))).toBe(true)
    expect(option.series.some((series) => series.name.startsWith('__bar-direct-label:'))).toBe(true)
  })

  it.each([false, true])('applies one label position with automatic absorption %s', (absorption) => {
    const source = barFixtures[0]
    const table = { name: 'Two bars', columns: ['Category', 'Value'], rows: [{ Category: 'Small', Value: 3 }, { Category: 'Large', Value: 80 }] }
    const key = 'Value\u001fstring:Small'
    const option = getChartPlugin('bar').buildOption(table, { ...source.config,
      xField: 'Category', yField: 'Value', yFields: ['Value'], seriesField: '', showValues: true, valueLabelPosition: 'inside-center',
      barValueLabelAbsorption: absorption, elementStyles: { [key]: { barLabelPosition: 'top' } },
    }) as { series: Array<{ name: string; data: Array<{ elementKey: string; label: { show: boolean; position?: string } }> }> }
    expect(option.series[0].data[0].label).toMatchObject({ show: true, position: 'top' })
    expect(option.series[0].data[1].label).toMatchObject(absorption ? { show: false } : { show: true, position: 'inside' })
    const absorbed = option.series.find((item) => item.name === '__bar-value-labels:Value')
    if (absorption) expect(absorbed?.data.map((item) => item.elementKey)).toEqual(['Value\u001fstring:Large'])
  })

  it('keeps the semantic compiler free from renderer and ECharts imports', () => {
    const source = readFileSync(new URL('../../chart-types/bar/compiler.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/echarts|renderBarScene|buildOption/)
  })

  it('renders the complete direct-series guide from semantic label intent', () => {
    const source = barFixtures.find((fixture) => fixture.name === 'direct labels')!
    const config = { ...source.config, showDirectLabelLines: true, seriesStyles: { ...source.config.seriesStyles, first: { legendLabel: 'Primary', legendNote: 'Latest value' } } }
    const option = renderScene(getChartPlugin('bar').compile(source.table, config)) as {
      series: Array<{ data: Array<{ label?: { formatter?: string } }> }>
      graphic: Array<{ id?: string }>
    }
    expect(option.series[0].data.at(-1)?.label?.formatter).not.toBe('Primary\nLatest value')
    expect(option.series.some((series) => series.data.some((point) => (point as { directLegendLabel?: boolean }).directLegendLabel))).toBe(true)
    expect(option.graphic.some((item) => item.id?.startsWith('direct-guide-line:'))).toBe(true)
  })

  it('derives value-label text alignment from placement instead of text style', () => {
    const source = barFixtures[0]
    const option = renderScene(getChartPlugin('bar').compile(source.table, { ...source.config, showValues: true, valueLabelPosition: 'top', valueText: { ...source.config.valueText, align: 'left' } })) as { series: Array<{ label: { align: string; verticalAlign: string } }> }
    expect(option.series[0].label).toMatchObject({ align: 'center', verticalAlign: 'bottom' })
  })
})
