import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { measureTextWidth } from '../../../core/textMetrics'
import { colorScaleReservation, layoutColorScale, type ColorScaleGuide } from './colorScale'
import { renderColorScale } from '../../chart-renderer/echarts/renderColorScale'
import { heatmapColorScale } from '../../chart-types/heatmap/compiler'

const config = createDefaultChartConfig()
const plot = { x: 100, y: 100, width: 800, height: 500 }
const guide: ColorScaleGuide = { id: 'color-scale', kind: 'color-scale', coordinateSpace: 'content', visible: true, position: 'top', minimum: 0, maximum: 108, colors: ['blue', 'violet', 'red'], segments: [{ from: 0, to: 50, color: 'blue' }, { from: 50, to: 100, color: 'violet' }, { from: 100, to: 108, color: 'red' }], ticks: [0, 50, 100].map((value) => ({ value, offset: value / 108, label: String(value) })), missing: { color: '#e8e7eb', label: 'н/д', pattern: 'diagonal' }, style: config.legendText }

describe('shared discrete color scale', () => {
  it.each(['top', 'bottom', 'left', 'right'] as const)('joins colored segments, places boundary ticks and separates missing data at %s', (position) => {
    const source = { ...guide, position }, rail = { x: 40, y: 40, width: 900, height: 70 }
    const scale = layoutColorScale(source, plot, rail, config)
    const graphics = renderColorScale(source, scale, config) as Array<{ id: string; shape?: { x: number; y: number; width: number; height: number }; style?: { fill?: unknown } }>
    const segments = graphics.filter((item) => item.id.startsWith('heatmap-scale-segment'))
    expect(segments.map((item) => item.style!.fill)).toEqual(guide.colors)
    expect(graphics.some((item) => item.id === 'heatmap-scale-bar')).toBe(false)
    expect(scale.missing).toBeDefined()
    if (position === 'top' || position === 'bottom') {
      expect(segments[0].shape!.x + segments[0].shape!.width).toBeCloseTo(segments[1].shape!.x)
      expect(segments[1].shape!.x + segments[1].shape!.width).toBeCloseTo(segments[2].shape!.x)
      expect(scale.ticks[1].x).toBeCloseTo(segments[1].shape!.x)
      expect(scale.missing!.bar.x).toBeGreaterThan(scale.bar.x + scale.bar.width)
      expect(segments[2].shape!.width / segments[0].shape!.width).toBeCloseTo(8 / 50)
    } else {
      expect(segments[1].shape!.y + segments[1].shape!.height).toBeCloseTo(segments[0].shape!.y)
      expect(scale.ticks[1].y).toBeCloseTo(segments[0].shape!.y)
      expect(scale.missing!.bar.y).toBeGreaterThan(scale.bar.y + scale.bar.height)
    }
  })

  it('keeps the original continuous scale geometry and gradient', () => {
    const source = { ...guide, segments: undefined, missing: undefined, stops: [{ offset: 0, color: 'blue' }, { offset: 1, color: 'red' }] }
    const scale = layoutColorScale(source, plot, { x: 40, y: 30, width: 900, height: 70 }, config)
    expect(scale.bar).toEqual({ x: 320, y: 80, width: 360, height: 12 })
    expect(renderColorScale(source, scale, config)[0]).toMatchObject({ id: 'heatmap-scale-bar', style: { fill: { colorStops: source.stops } } })
    expect(colorScaleReservation(source, config, 800)?.size).toBe(Math.round(config.legendText.size * config.legendText.lineHeight / 100) + 42)
  })

  it.each([['top', 800], ['bottom', 300]] as const)('leaves room between the last tick and the missing label at %s (%d px)', (position, width) => {
    const style = config.legendText
    const source: ColorScaleGuide = {
      ...guide, position, segments: undefined, missing: { color: '#e8e7eb', label: 'Нет данных' },
      ticks: [{ value: 0, offset: 0, label: '−10 °C' }, { value: 108, offset: 1, label: '108,00 °C' }],
    }
    const bounds = { ...plot, width }
    const scale = layoutColorScale(source, bounds, { ...bounds, height: 70 }, config)
    const halfWidth = (text: string) => measureTextWidth(text, style.size, style.fontFamily, style.weight) / 2
    const last = scale.ticks.at(-1)!
    const missing = scale.missing!
    expect(missing.label.x - halfWidth(missing.label.label) - (last.x + halfWidth(last.label))).toBeGreaterThanOrEqual(16)
    expect(missing.label.x + halfWidth(missing.label.label)).toBeLessThanOrEqual(bounds.x + bounds.width + .01)
  })
})

it('colors zero and nonzero values on the logarithmic scale and keeps the legend in sync', () => {
  const settings = { ...config, heatmapScaleMode: 'logarithmic' as const, heatmapLowColor: '#ffffff', heatmapMidColor: '#4080a0', heatmapHighColor: '#000000' }
  const range = { min: 0, max: 9999, missing: true }
  const vertical = heatmapColorScale(settings, range)
  expect(vertical.color(0)).toBe('#ffffff')
  expect(vertical.color(99)).toBe('#4080a0')
  expect(vertical.color(9999)).toBe('#000000')
  expect(vertical.guide.stops?.map(({ color }) => color)).toEqual(['#000000', '#4080a0', '#ffffff'])
  expect(vertical.guide.ticks?.[0]).toMatchObject({ value: 0, offset: 1 })
  expect(vertical.guide.ticks?.at(-1)).toMatchObject({ value: 9999, offset: 0 })
  const horizontal = heatmapColorScale({ ...settings, heatmapScalePosition: 'bottom', heatmapShowScale: false }, range)
  expect(horizontal.guide.visible).toBe(false)
  expect(horizontal.guide.ticks?.[0]).toMatchObject({ value: 0, offset: 0 })
  expect(horizontal.color(99)).toBe(vertical.color(99))
})
