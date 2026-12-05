import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeTreemapScene, validateNativeTreemapMapping } from './compiler'
import { resolveNativeTreemapScene } from './layout'
import { wrapTreemapLabelText } from './text'
import { applyCustomHover } from '../../chart-renderer/echarts/chartHover'
import { renderTreemapScene } from '../../chart-renderer/echarts/renderTreemapScene'

const table: DataTable = { name: 'hierarchy', columns: ['group', 'leaf', 'value'], rows: [{ group: 'Transport', leaf: 'Bus', value: 10 }, { group: 'Transport', leaf: 'Bus', value: 5 }, { group: 'Transport', leaf: 'Train', value: 20 }, { group: 'Network', leaf: 'Internet', value: 30 }, { group: 'Ignored', leaf: 'Bad', value: -8 }] }
const config = (overrides: Partial<ChartConfig> = {}): ChartConfig => ({ ...createDefaultChartConfig(), kind: 'treemap', xField: 'group', yField: 'value', yFields: ['value'], treemapSubcategoryField: 'leaf', aggregation: 'sum', showValues: true, ...overrides })

describe('native Treemap compiler, layout, and renderer', () => {
  it('filters before aggregation and emits stable group and leaf semantics', () => {
    const scene = compileNativeTreemapScene(table, config())
    expect(scene.document.chart).toMatchObject({ family: 'treemap', kind: 'treemap' })
    expect(scene.plot.total).toBe(65)
    expect(scene.plot.nodes.map((node) => [node.name, node.value])).toEqual([['Transport', 35], ['Network', 30]])
    expect(scene.plot.nodes[0].children.map((node) => [node.name, node.value])).toEqual([['Train', 20], ['Bus', 15]])
    expect(scene.elements).toHaveLength(5)
    expect(scene.plot.nodes[0].legacyKey).toBe('treemap-group:Transport')
    expect(scene.plot.nodes[0].children[1].legacyKey).toBe('Transport\u001fstring:Bus')
  })

  it.each([
    ['count', 2], ['average', 7.5], ['min', 5], ['max', 10], ['sum', 15],
  ] as const)('aggregates positive rows with %s', (aggregation, expected) => {
    const bus = compileNativeTreemapScene(table, config({ aggregation })).plot.nodes.find((node) => node.name === 'Transport')?.children.find((node) => node.name === 'Bus')
    expect(bus?.value).toBe(expected)
  })

  it('renormalizes percentages after hidden groups and suppresses a duplicate single-child value', () => {
    const scene = compileNativeTreemapScene(table, config({ treemapHiddenCategories: ['Transport'], treemapValueFormat: 'percent', numberDecimals: 0 }))
    expect(scene.plot.total).toBe(30)
    expect(scene.plot.nodes[0]).toMatchObject({ name: 'Network', displayValue: '100%' })
    expect(scene.plot.nodes[0].children[0].label.text).toBe('Internet')
  })

  it('honors manual order and independent group/leaf overrides', () => {
    const original = compileNativeTreemapScene(table, config())
    const leafKey = original.plot.nodes.find((node) => node.name === 'Transport')!.children.find((node) => node.name === 'Bus')!.legacyKey
    const scene = compileNativeTreemapScene(table, config({ treemapGroupOrder: ['Network', 'Transport'], treemapLeafOrder: { Transport: ['Bus', 'Train'] }, elementStyles: { 'treemap-group:Transport': { color: '#ff00aa', showValue: false, treemapLabelPosition: 'top-right' }, [leafKey]: { color: '#000000', showName: false, showValue: true, treemapLabelPosition: 'bottom-right' } } }))
    expect(scene.plot.nodes.map((node) => node.name)).toEqual(['Network', 'Transport'])
    const transport = scene.plot.nodes[1]
    expect(transport).toMatchObject({ color: '#ff00aa', label: { position: 'top-right' } })
    expect(transport.children.map((node) => node.name)).toEqual(['Bus', 'Train'])
    expect(transport.children[0]).toMatchObject({ color: '#000000', label: { text: '15', position: 'bottom-right', color: '#ffffff' } })
  })

  it('uses a flat single level without a synthetic duplicate group', () => {
    const scene = compileNativeTreemapScene(table, config({
      treemapSubcategoryField: undefined,
      elementStyles: { 'treemap-group:Transport': { color: '#ffffff' }, 'Transport\u001fstring:Transport': { color: '#111111' } },
    }))
    expect(scene.plot.nodes.every((node) => node.role === 'leaf' && node.children.length === 0)).toBe(true)
    expect(scene.plot.nodes.map((node) => node.name)).toEqual(['Transport', 'Network'])
    expect(scene.plot.nodes[0]).toMatchObject({ color: '#111111', label: { color: '#ffffff' } })
  })

  it('resolves every rectangle and fits labels before rendering', () => {
    const resolved = resolveNativeTreemapScene(compileNativeTreemapScene(table, config()))
    expect(Object.keys(resolved.geometry.treemap.nodes)).toHaveLength(5)
    expect(Object.values(resolved.geometry.treemap.nodes).every(({ rect }) => rect.width > 0 && rect.height > 0)).toBe(true)
    const group = resolved.plot.nodes[0], groupGeometry = resolved.geometry.treemap.nodes[group.id]
    expect(groupGeometry.labelRect).toBeTruthy()
    expect(group.children.every((leaf) => resolved.geometry.treemap.nodes[leaf.id].rect.y >= groupGeometry.rect.y)).toBe(true)
  })

  it.each(['top-left', 'bottom-right', 'center'] as const)('fills categories with child blocks independently of a %s heading', (treemapGroupLabelPosition) => {
    const settings = config({ treemapGap: 0, treemapGroupGap: 0, treemapGroupLabelPosition })
    const visible = resolveNativeTreemapScene(compileNativeTreemapScene(table, settings))
    const hidden = resolveNativeTreemapScene(compileNativeTreemapScene(table, { ...settings, treemapShowGroupLabels: false, treemapShowGroupValues: false }))
    for (const group of visible.plot.nodes) {
      const geometry = visible.geometry.treemap.nodes[group.id]
      const children = group.children.map((leaf) => visible.geometry.treemap.nodes[leaf.id])
      expect(children.reduce((area, child) => area + child.rect.width * child.rect.height, 0)).toBeCloseTo(geometry.rect.width * geometry.rect.height, 6)
      for (const leaf of group.children) {
        const child = visible.geometry.treemap.nodes[leaf.id]
        expect(child.rect).toEqual(hidden.geometry.treemap.nodes[leaf.id].rect)
        if (child.labelRect && geometry.labelRect) {
          expect(child.labelRect.y + child.labelRect.height <= geometry.labelRect.y || child.labelRect.y >= geometry.labelRect.y + geometry.labelRect.height).toBe(true)
        }
      }
    }
  })

  it.each([0, 2, 12])('keeps category boundaries fixed with an internal gap of %s', (treemapGap) => {
    const scene = resolveNativeTreemapScene(compileNativeTreemapScene(table, config({ treemapGap, treemapGroupGap: 7 })))
    const baseline = resolveNativeTreemapScene(compileNativeTreemapScene(table, config({ treemapGap: 0, treemapGroupGap: 7 })))
    for (const group of scene.plot.nodes) {
      const parent = scene.geometry.treemap.nodes[group.id].rect
      expect(parent).toEqual(baseline.geometry.treemap.nodes[group.id].rect)
      const children = group.children.map((leaf) => scene.geometry.treemap.nodes[leaf.id].rect)
      expect(Math.min(...children.map((rect) => rect.x))).toBeCloseTo(parent.x, 6)
      expect(Math.min(...children.map((rect) => rect.y))).toBeCloseTo(parent.y, 6)
      expect(Math.max(...children.map((rect) => rect.x + rect.width))).toBeCloseTo(parent.x + parent.width, 6)
      expect(Math.max(...children.map((rect) => rect.y + rect.height))).toBeCloseTo(parent.y + parent.height, 6)
      if (children.length === 2) {
        const [first, second] = children
        const gap = Math.abs(first.x - second.x) > .001 ? second.x - first.x - first.width : second.y - first.y - first.height
        expect(gap).toBeCloseTo(treemapGap, 6)
      }
    }
    const option = renderTreemapScene(scene) as { series: Array<{ renderItem(params: { dataIndex: number }): { children: Array<{ style: { lineWidth: number; fill: string } }> } }> }
    expect(option.series[0].renderItem({ dataIndex: 0 }).children[0].style.lineWidth).toBe(7)
    expect(option.series[0].renderItem({ dataIndex: 0 }).children[0].style.fill).toBe(scene.compatibilityConfig.canvasBackground)
    expect(option.series[0].renderItem({ dataIndex: scene.plot.nodes.length }).children[0].style.lineWidth).toBe(0)
  })

  it('uses the visible block-gap setting for a flat treemap', () => {
    const scene = resolveNativeTreemapScene(compileNativeTreemapScene(table, config({ treemapSubcategoryField: undefined, treemapGap: 12, treemapGroupGap: 1 })))
    const [first, second] = scene.plot.nodes.map((node) => scene.geometry.treemap.nodes[node.id].rect)
    const gap = Math.abs(first.x - second.x) > .001 ? second.x - first.x - first.width : second.y - first.y - first.height
    expect(gap).toBeCloseTo(12, 6)
  })

  it('paints category headings above children with an outline in their own category color', () => {
    const scene = resolveNativeTreemapScene(compileNativeTreemapScene(table, config()))
    const option = renderTreemapScene(scene) as { series: Array<{ renderItem(params: { dataIndex: number }): { children: Array<{ type: string; z2: number; style: { stroke?: string; lineWidth?: number } }> } }> }
    const group = option.series[0].renderItem({ dataIndex: 0 })
    const leaf = option.series[0].renderItem({ dataIndex: scene.plot.nodes.length })
    const heading = group.children.find((child) => child.type === 'text')!
    expect(heading.style.stroke).toBe(scene.plot.nodes[0].color)
    expect(heading.style.lineWidth).toBeGreaterThanOrEqual(3)
    expect(heading.z2).toBeGreaterThan(Math.max(...leaf.children.map((child) => child.z2)))
    expect(group.children[0].z2).toBeLessThan(leaf.children[0].z2)
    expect(leaf.children.find((child) => child.type === 'text')?.style.stroke).toBeUndefined()
    const text = group.children.filter((child) => child.type === 'text').at(-1)!
    applyCustomHover(option.series[0], 'Treemap', 'Network', null, null, true)
    const muted = option.series[0].renderItem({ dataIndex: 0 }).children.filter((child) => child.type === 'text')
    expect(muted[0].style.stroke).not.toBe(heading.style.stroke)
    expect(muted.at(-1)?.style).toEqual(text.style)
  })

  it('hyphenates long Russian labels deterministically without ellipsis', () => {
    const lines = wrapTreemapLabelText('Экономическая и политическая нестабильность\n8', 150, 17, 'Arial', 700)
    expect(lines.join('\n')).toContain('Экономическая')
    expect(lines.at(-1)).toBe('8')
    expect(lines.join('')).not.toContain('…')
  })

  it('renders resolved custom rectangles and selection hit metadata', () => {
    const option = renderTreemapScene(resolveNativeTreemapScene(compileNativeTreemapScene(table, config()))) as { series: Array<{ type: string; data: unknown[] }>; nativeSelectionHits: unknown[]; nativeTreemapHits: unknown[] }
    expect(option.series).toMatchObject([{ type: 'custom' }])
    expect(option.series[0].data).toHaveLength(5)
    expect(option.nativeSelectionHits).toHaveLength(5)
    expect(option.nativeTreemapHits).toHaveLength(5)
  })

  it('validates positive data and fails closed through the legacy guard', () => {
    expect(validateNativeTreemapMapping(table, config()).ok).toBe(true)
    expect(validateNativeTreemapMapping({ ...table, rows: [{ group: 'A', leaf: 'A1', value: 0 }] }, config()).ok).toBe(false)
    expect(readFileSync(new URL('./compiler.ts', import.meta.url), 'utf8')).not.toMatch(/echarts|buildOption/)
  })
})
