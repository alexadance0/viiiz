import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeButterflyScene, validateNativeButterflyMapping } from './compiler'
import { resolveNativeButterflyScene } from './layout'
import { getChartPlugin } from '../../../core/chartRegistry'
import { renderButterflyScene } from '../../chart-renderer/echarts/renderButterflyScene'

const table: DataTable = { name: 'butterfly', columns: ['group', 'leftA', 'leftB', 'rightA', 'rightB'], rows: [{ group: 'A', leftA: 20, leftB: 35, rightA: 30, rightB: 50 }, { group: 'B', leftA: -15, leftB: 10, rightA: 25, rightB: 5 }] }
const config = (overrides: Partial<ChartConfig> = {}): ChartConfig => ({ ...createDefaultChartConfig(), kind: 'butterfly', xField: 'group', yField: 'leftA', yFields: ['leftA', 'leftB', 'rightA', 'rightB'], butterflyLeftFields: ['leftA', 'leftB'], butterflyRightFields: ['rightA', 'rightB'], aggregation: 'none', ...overrides })

describe('native Butterfly compiler and layout', () => {
  it('labels each side with its own total and keeps totals inside the unchanged plot', () => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ showStackTotals: true, showValues: false })))
    expect(resolved.plot.totals?.map((total) => [total.side, total.value])).toEqual([['left', 55], ['left', 25], ['right', 80], ['right', 30]])
    expect(resolved.geometry.reservations['butterfly-values:left']).toBeUndefined()
    expect(resolved.geometry.reservations['butterfly-values:right']).toBeUndefined()
    const option = renderButterflyScene(resolved) as { graphic: Array<{ id?: string }> }
    expect(option.graphic.filter((item) => item.id?.startsWith('butterfly-total:'))).toHaveLength(4)
  })
  it.each([1, 2, 36])('keeps all %i dated bars inside the top and bottom clip edges', (count) => {
    const dated = { ...table, rows: Array.from({ length: count }, (_, index) => ({ ...table.rows[0], group: new Date(1990 + index, 0, 1) })) }
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(dated, config()))
    const plot = resolved.geometry.plot
    for (const rect of Object.values(resolved.butterflyGeometry.marks)) {
      expect(rect.y).toBeGreaterThan(plot.y)
      expect(rect.y + rect.height).toBeLessThan(plot.y + plot.height)
    }
    const marks = resolved.plot.series[0].marks.map((mark) => resolved.butterflyGeometry.marks[mark.id])
    expect(marks[0].y - plot.y).toBeCloseTo(plot.y + plot.height - marks.at(-1)!.y - marks.at(-1)!.height)
  })
  it('emits independent left/right stacks with a symmetric semantic domain', () => {
    const scene = compileNativeButterflyScene(table, config())
    expect(scene.plot.kind).toBe('butterfly')
    expect(scene.plot.series.map((series) => series.side)).toEqual(['left', 'left', 'right', 'right'])
    expect(scene.plot.series.map((series) => series.marks[0].stackEnd)).toEqual([20, 55, 30, 80])
    expect(scene.plot.valueDomain.min).toBe(-scene.plot.valueDomain.max)
    expect(validateNativeButterflyMapping(table, config({ butterflyRightFields: ['leftA'] })).ok).toBe(false)
  })

  it.each(['center', 'left', 'right'] as const)('resolves mirrored rectangles and %s category placement', (placement) => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ butterflyCategoryPosition: placement })))
    expect(Object.keys(resolved.butterflyGeometry.marks)).toHaveLength(8)
    expect(resolved.butterflyGeometry.centerGap > 0).toBe(placement === 'center')
    const left = resolved.butterflyGeometry.marks[resolved.plot.series[0].marks[0].id], right = resolved.butterflyGeometry.marks[resolved.plot.series[2].marks[0].id]
    expect(left.x + left.width).toBeLessThanOrEqual(right.x)
  })

  it.each(['left', 'right'] as const)('passes measured %s labels to the renderer and keeps values outside their rail', (placement) => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene({ ...table, rows: table.rows.map((row, index) => ({ ...row, group: index ? 'Ноутбуки' : 'Смартфоны' })) }, config({ butterflyCategoryPosition: placement, xAxisLabelOverflow: 'wrap', showValues: true, valueLabelPosition: 'top' })))
    expect(resolved.plot.categoryAxis.labels.size).toBeGreaterThan(20)
    const option = renderButterflyScene(resolved) as { yAxis: { axisLabel: { formatter(value: string, index: number): string } } }
    expect(option.yAxis.axisLabel.formatter('', 0)).toBe(resolved.plot.categories[0].label)
    expect(resolved.geometry.reservations[`butterfly-values:${placement}`]).toBeUndefined()
  })

  it('stacks same-side segments in one row with touching cumulative edges', () => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config()))
    const [leftA, leftB, rightA, rightB] = resolved.plot.series.map((series) => resolved.butterflyGeometry.marks[series.marks[0].id])
    expect([leftA.y, leftB.y, rightA.y, rightB.y]).toEqual([leftA.y, leftA.y, leftA.y, leftA.y])
    expect([leftA.height, leftB.height, rightA.height, rightB.height]).toEqual([leftA.height, leftA.height, leftA.height, leftA.height])
    expect(leftB.x + leftB.width).toBeCloseTo(leftA.x)
    expect(rightA.x + rightA.width).toBeCloseTo(rightB.x)
  })

  it('preserves saved side thicknesses until they are cleared', () => {
    const heights = (settings: ChartConfig) => {
      const scene = resolveNativeButterflyScene(compileNativeButterflyScene(table, settings))
      return scene.plot.series.map(({ marks }) => scene.butterflyGeometry.marks[marks[0].id].height)
    }
    const [left, , right] = heights(config({ barWidth: 68, butterflyLeftBarWidth: 34 }))
    expect(left).toBeCloseTo(right / 2)
    expect(new Set(heights(config({ barWidth: 34 })))).toEqual(new Set([left]))
  })

  it('keeps center mode inside the shared cartesian reservations', () => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ butterflyCategoryPosition: 'center', xAxisNumberPrefix: 'Очень длинный префикс ' })))
    expect(resolved.geometry.plot.x).toBeGreaterThan(resolved.geometry.content.x + 16)
    expect(resolved.geometry.plot.x + resolved.geometry.plot.width).toBeLessThan(resolved.geometry.content.x + resolved.geometry.content.width - 16)
  })

  it('preserves Butterfly document semantics and combines generic duplicate-category validation', () => {
    const scene = compileNativeButterflyScene(table, config())
    expect(scene.document.chart).toMatchObject({ family: 'butterfly', kind: 'butterfly', categoryPlacement: 'center' })
    expect(scene.plot.categoryAxis.placement).toEqual({ kind: 'internal', anchor: 'center' })
    const duplicate: DataTable = { ...table, rows: [...table.rows, { ...table.rows[0] }] }
    const validation = getChartPlugin('butterfly').validate(duplicate, config())
    expect(validation.ok).toBe(false)
    expect(validation.errors.some((error) => error.field === 'aggregation')).toBe(true)
  })

  it('mirrors label placements, applies inside contrast, and exports selectable center-category metadata', () => {
    const source = config({ showValues: true, valueLabelPosition: 'inside-center', seriesStyles: { leftA: { color: '#ffffff' }, rightA: { color: '#000000' } }, butterflyLeftFields: ['leftA'], butterflyRightFields: ['rightA'], yFields: ['leftA', 'rightA'] })
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, source))
    const left = resolved.plot.series[0].marks[0], right = resolved.plot.series[1].marks[0]
    expect(resolved.butterflyGeometry.labels[left.id]).toMatchObject({ align: 'center', inside: true })
    expect(resolved.butterflyGeometry.labels[right.id]).toMatchObject({ align: 'center', inside: true })
    const option = renderButterflyScene(resolved) as { graphic: Array<{ id?: string; shape?: { x: number; width: number }; style?: { fill?: string } }>; nativeSelectionHits: Array<{ info: { selectionTarget?: string; axis?: string; elementKey: string } }>; nativeCategoryLayouts: Array<{ category: string; width: number }> }
    expect(option.graphic.find((item) => item.id === `value-label:${left.id}`)?.style?.fill).toBe('#202027')
    expect(option.graphic.find((item) => item.id === `value-label:${right.id}`)?.style?.fill).toBe('#ffffff')
    expect(option.nativeSelectionHits.some((hit) => hit.info.selectionTarget === 'category-label' && hit.info.axis === 'y' && hit.info.elementKey.startsWith('category-label:y:'))).toBe(true)
    expect(option.nativeCategoryLayouts.every((layout) => layout.width > 0)).toBe(true)
    expect(option.graphic.find((item) => item.id === 'butterfly-center-mask')).toMatchObject({
      shape: { x: resolved.butterflyGeometry.categories[0].x, width: resolved.butterflyGeometry.centerGap },
      style: { fill: resolved.document.canvas.background },
    })
  })

  it.each(['auto', 'top', 'bottom', 'inside-top', 'inside-center', 'inside-bottom'] as const)('mirrors the %s value-label mode on both sides', (valueLabelPosition) => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ showValues: true, valueLabelPosition, butterflyLeftFields: ['leftA'], butterflyRightFields: ['rightA'], yFields: ['leftA', 'rightA'] })))
    const leftMark = resolved.plot.series[0].marks[0], rightMark = resolved.plot.series[1].marks[0]
    const leftRect = resolved.butterflyGeometry.marks[leftMark.id], rightRect = resolved.butterflyGeometry.marks[rightMark.id]
    const left = resolved.butterflyGeometry.labels[leftMark.id], right = resolved.butterflyGeometry.labels[rightMark.id]
    expect(left.inside).toBe(valueLabelPosition.startsWith('inside-'))
    expect(right.inside).toBe(valueLabelPosition.startsWith('inside-'))
    if (valueLabelPosition === 'auto' || valueLabelPosition === 'top' || valueLabelPosition === 'bottom') {
      expect(left.x).toBeLessThan(leftRect.x)
      expect(right.x).toBeGreaterThan(rightRect.x + rightRect.width)
    } else {
      expect(left.x).toBeGreaterThanOrEqual(leftRect.x)
      expect(left.x).toBeLessThanOrEqual(leftRect.x + leftRect.width)
      expect(right.x).toBeGreaterThanOrEqual(rightRect.x)
      expect(right.x).toBeLessThanOrEqual(rightRect.x + rightRect.width)
    }
  })

  it('maps saved inward labels to the outer ends of both halves', () => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ showValues: true, valueLabelPosition: 'bottom', butterflyLeftFields: ['leftA'], butterflyRightFields: ['rightA'], yFields: ['leftA', 'rightA'] })))
    const option = renderButterflyScene(resolved) as { series: Array<{ clip?: boolean; renderItem(params: { dataIndex: number }): { type: string } }>; graphic: Array<{ id?: string; style?: { x?: number } }> }
    const left = resolved.plot.series[0].marks[0], right = resolved.plot.series[1].marks[0]
    const leftLabel = option.graphic.find((item) => item.id === `value-label:${left.id}`)!, rightLabel = option.graphic.find((item) => item.id === `value-label:${right.id}`)!
    expect(option.series.every((series) => series.clip === true && series.renderItem({ dataIndex: 0 }).type === 'rect')).toBe(true)
    expect(leftLabel.style?.x).toBeLessThan(resolved.butterflyGeometry.marks[left.id].x)
    expect(rightLabel.style?.x).toBeGreaterThan(resolved.butterflyGeometry.marks[right.id].x + resolved.butterflyGeometry.marks[right.id].width)
  })

  it('applies automatic placement only to the side with one series', () => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ showValues: true, valueLabelPosition: 'top', barValueLabelAbsorption: true, barValueLabelInsidePosition: 'start', butterflyRightFields: ['rightA'] })))
    const [left, , right] = resolved.plot.series.map(({ marks }) => marks[0])
    expect(left.label.position).toBe('inside-center')
    expect(right.label.position).toBe('top')
    expect(resolved.butterflyGeometry.labels[right.id].inside).toBe(true)
    expect(resolved.butterflyGeometry.labels[right.id].x - resolved.butterflyGeometry.marks[right.id].x).toBeCloseTo(10)
  })

  it.each(['left', 'right'] as const)('resolves the category-axis title on the semantic %s side', (placement) => {
    const resolved = resolveNativeButterflyScene(compileNativeButterflyScene(table, config({ butterflyCategoryPosition: placement, showXAxisTitle: true, xAxisTitle: 'Categories', yAxisPosition: placement === 'left' ? 'right' : 'left' })))
    const option = renderButterflyScene(resolved) as { graphic: Array<{ id?: string; left?: number; right?: number }> }
    const title = option.graphic.find((item) => item.id === 'chart-y-axis-title')!
    expect(title[placement]).toBeTypeOf('number')
    expect(title[placement === 'left' ? 'right' : 'left']).toBeUndefined()
  })

  it('keeps compiler independent of ECharts and fails closed through the legacy guard', () => {
    expect(readFileSync(new URL('./compiler.ts', import.meta.url), 'utf8')).not.toMatch(/echarts|renderButterflyScene|buildOption/)
  })
})
