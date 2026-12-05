import { describe, expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { parseProject, serializeProject } from '../../projects/project'
import { resolveMultiplesPanels } from './multiples'
import { createGridFromData, planGridFromData, type GridRequest } from './multiplesFromData'

const table: DataTable = {
  name: 'Observations.csv', columns: ['Country', 'Year', 'Category', 'A', 'B'],
  rows: [
    { Country: 'France', Year: 2050, Category: 'a', A: 2, B: 3 },
    { Country: 'France', Year: 2024, Category: 'a', A: 7, B: 5 },
    { Country: 'France', Year: 2024, Category: 'b', A: 10, B: 6 },
    { Country: 'UK', Year: 2024, Category: 'a', A: 20, B: 8 },
  ],
}
const base = createDefaultChartConfig()
const request: GridRequest = { mode: 'measures', kind: 'bar', xField: 'Category', rowField: 'Country', columnField: 'Year', measures: ['A', 'B'] }

const create = (options: Partial<GridRequest>) => {
  const input = { ...request, ...options }
  return createGridFromData(table, base, input, planGridFromData(table, input))
}

describe('grid from data', () => {
  it('maps measures to editable titled panels with a common value range', () => {
    const config = create({})
    expect(config.title).toBe('Observations')
    expect(config.multiples?.panels.map((panel) => panel?.config.title)).toEqual(['A', 'B'])
    const [a, b] = resolveMultiplesPanels(table, config.multiples!, 450, 280)
    expect(a?.yFields).toEqual(['A'])
    expect(b?.yFields).toEqual(['B'])
    expect(a?.yAxisMax).toBe(b?.yAxisMax)
    expect(config.multiples?.alignPlots).toBe(true)
    expect(config.multiples).toMatchObject({ equalCategorySpacing: true, sharedValueScale: true, sharedScaleLabels: 'left', sharedCategoryLabels: true })
  })

  it('filters each matrix panel, orders numeric levels and keeps empty intersections across project saves', () => {
    const config = create({ mode: 'matrix', kind: 'butterfly' })
    expect(config.multiples?.panels.map((panel) => panel?.config.title ?? null)).toEqual(['France · 2024', 'France · 2050', 'UK · 2024', null])
    const saved = parseProject(serializeProject({
      format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(),
      table, config, step: 'design', multiplesMode: true, types: { Country: 'text', Category: 'text', Year: 'number', A: 'number', B: 'number' },
    }))
    const grid = saved.config.multiples!
    expect(grid.trackHeadings).toEqual({ rows: ['France', 'UK'], columns: ['2024', '2050'] })
    const panels = resolveMultiplesPanels(saved.table, grid, 450, 280)
    expect(panels.map((panel) => panel?.showTitle)).toEqual([false, false, false, undefined])
    const moved = { ...grid, panels: [grid.panels[1], grid.panels[0], grid.panels[2], null] }
    expect(resolveMultiplesPanels(saved.table, moved, 450, 280)[0]?.showTitle).toBe(true)
    const customTitle = { ...grid, panels: grid.panels.map((panel, index) => index === 0 && panel
      ? { ...panel, config: { ...panel.config, title: 'Custom title' } } : panel) }
    expect(resolveMultiplesPanels(saved.table, customTitle, 450, 280)[0]?.showTitle).toBe(true)
    const chart = getChartPlugin('butterfly').compile(saved.table, panels[2]!)
    expect(chart.document.data.table.rows).toEqual([table.rows[3]])
    expect(chart.plot.kind === 'butterfly' && chart.plot.categories.map(({ value }) => value)).toEqual(['a', 'b'])
    expect(chart.plot.kind === 'butterfly' && chart.plot.series[0].marks.map(({ value }) => value)).toEqual([20, null])
    expect(saved.config.multiples?.sharedLegend).toBe(true)
    expect(panels[3]).toBeNull()
  })

  it('shares histogram bins and percentage scales across groups with different counts', () => {
    const config = create({ mode: 'groups', kind: 'histogram', measures: ['A'] })
    const plugin = getChartPlugin('histogram')
    const panels = resolveMultiplesPanels(table, config.multiples!, 450, 280)
    const plots = panels.flatMap((panel) => {
      if (!panel) return []
      const plot = plugin.compile(table, panel).plot
      return plot.kind === 'distribution' ? [plot] : []
    })
    expect(plots).toHaveLength(2)
    expect(plots[0].valueDomain).toEqual(plots[1].valueDomain)
    expect(plots[0].frequencyDomain).toEqual(plots[1].frequencyDomain)
    expect(plots[0].frequencyDomain?.max).toBe(100)
    const layers = plots.map((plot) => plot.layers.find((layer) => layer.kind === 'histogram')!)
    const [first, second] = layers.map((layer) => layer.groups[0].bins)
    expect(first.map(({ start, end }) => [start, end])).toEqual(second.map(({ start, end }) => [start, end]))
    for (const bins of [first, second]) expect(bins.reduce((total, bin) => total + bin.amount, 0)).toBeCloseTo(100)
  })
})
