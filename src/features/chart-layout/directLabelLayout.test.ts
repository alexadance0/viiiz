import { describe, expect, it } from 'vitest'
import { directLeaderShape, wrapSeriesLabel, prepareDirectLabelLayout, packDirectLabels } from './directLabelLayout'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import { getChartPlugin } from '../../core/chartRegistry'
import { routeDirectLeaders } from './directLeaderRouting'
import { segmentIntersectsRect } from './geometry'

const style = createDefaultChartConfig().directLabelText!
describe('shared direct label layout', () => {
  it('balances crowded labels around their anchors while respecting the plot edges', () => {
    expect(packDirectLabels([{ center: 50, size: 10 }, { center: 51, size: 10 }, { center: 52, size: 10 }], 0, 100)).toEqual([36, 51, 66])
    expect(packDirectLabels([{ center: 2, size: 10 }, { center: 3, size: 10 }], 0, 100)).toEqual([5, 20])
    expect(packDirectLabels([{ center: 98, size: 10 }, { center: 99, size: 10 }], 0, 100)).toEqual([80, 95])
  })
  it('uses short horizontal or vertical ends on a straight-segment leader', () => {
    expect(directLeaderShape([10, 20], [60, 50], 0)).toEqual({ points: [[10, 20], [18, 20], [52, 50], [60, 50]], smooth: 0, leaderAxis: 0 })
    expect(directLeaderShape([10, 50], [40, 0], 1).points).toEqual([[10, 50], [10, 42], [40, 8], [40, 0]])
    expect(directLeaderShape([10, 20], [60, 20], 0).points).toHaveLength(2)
  })
  it('uses common bend coordinates for crossing leaders with staggered starts', () => {
    const upper = { bounds: { x: 103, y: 33, width: 50, height: 14 }, pinned: false, leaders: [{ ...directLeaderShape([0, 0], [100, 40], 0), axis: 0 as const }] }
    const lower = { bounds: { ...upper.bounds, y: 53 }, pinned: false, leaders: [{ ...directLeaderShape([50, 20], [100, 60], 0), axis: 0 as const }] }
    const routes = routeDirectLeaders([upper, lower])
    expect(routes.get(upper)).toEqual([[[0, 0], [56, 0], [94, 40], [100, 40]]])
    expect(routes.get(lower)).toEqual([[[50, 20], [56, 20], [94, 60], [100, 60]]])
  })
  it('routes around neighbouring text and omits an automatic pair if its endpoint is blocked', () => {
    const points = directLeaderShape([0, 0], [100, 40], 0).points
    const label = { bounds: { x: 103, y: 33, width: 50, height: 14 }, pinned: false, leaders: [{ points, axis: 0 as const }] }
    const neighbour = { bounds: { x: 40, y: 15, width: 20, height: 10 }, pinned: true, leaders: [] }
    const route = routeDirectLeaders([label, neighbour]).get(label)?.[0]
    expect(route).toBeDefined()
    expect(route).not.toEqual(points)
    expect(route!.slice(1).some(([x, y], index) => segmentIntersectsRect(neighbour.bounds, { x: route![index][0], y: route![index][1] }, { x, y }))).toBe(false)
    expect(routeDirectLeaders([label, { ...neighbour, bounds: { x: 90, y: 30, width: 11, height: 20 } }]).has(label)).toBe(false)
  })
  it('lets two leaders fan out from a common point without a shared segment', () => {
    const labels = [20, 45].map((y) => ({ bounds: { x: 83, y: y - 7, width: 50, height: 14 }, pinned: false, leaders: [{ points: directLeaderShape([0, 0], [80, y], 0).points, axis: 0 as const }] }))
    const routes = routeDirectLeaders(labels)
    expect(routes.size).toBe(2)
    expect(routes.get(labels[1])?.[0][1][1]).toBeGreaterThan(0)
  })
  it('balances a long name over two lines without splitting words', () => {
    const text = 'Выручка от цифровой музыки'
    const result = wrapSeriesLabel(text, style, 100)
    expect(result.split('\n')).toHaveLength(2)
    expect(result.replace('\n', ' ')).toBe(text)
    expect(result).toBe('Выручка от\nцифровой музыки')
  })
  it('preserves short labels, explicit newlines and indivisible names', () => {
    expect(wrapSeriesLabel('CD', style)).toBe('CD')
    expect(wrapSeriesLabel('Первая\nВторая', style)).toBe('Первая\nВторая')
    expect(wrapSeriesLabel('Неделимоеслово', style, 40)).toBe('Неделимоеслово')
  })
  it.each(['line', 'bar', 'horizontal-bar', 'stacked-area', 'stream-graph', 'bump', 'moving-average-line'] as const)('uses the same wrapping policy for %s', (kind) => {
    const name = 'Выручка от цифровой музыки'
    const table = { name: 'Labels', columns: ['period', name], rows: [{ period: 'Jan', [name]: 10 }, { period: 'Feb', [name]: 20 }, { period: 'Mar', [name]: 30 }] }
    const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, xField: 'period', yField: name, yFields: [name], showDirectLabels: true, directLabelMaxWidth: 100 }
    const scene = getChartPlugin(kind).compile(table, config)
    const wrapped = prepareDirectLabelLayout(scene)
    const label = wrapped.guides.find((guide) => guide.kind === 'direct-series')?.items[0].label
    expect(label).toContain('\n')
    expect(prepareDirectLabelLayout({ ...scene, compatibilityConfig: { ...config, directLabelWrap: false } }).guides).toEqual(scene.guides)
    expect(scene.guides.find((guide) => guide.kind === 'direct-series')?.items[0].label).not.toContain('\n')
  })
})
