import { describe, expect, it } from 'vitest'
import { chartRegistry } from '../../core/chartRegistry'
import { auditFixture } from '../../test-fixtures/chartAudit'
import { resolveNativeScene, renderScene } from '../chart-renderer/echarts/renderScene'
import type { ChartConfig } from '../../core/types'

const cartesian = chartRegistry.filter((plugin) => plugin.capabilities.coordinateSystem === 'cartesian')
for (const plugin of cartesian) for (const orientation of plugin.capabilities.orientation ?? ['vertical']) {
  describe(`${plugin.id} / ${orientation}`, () => {
    it('keeps the grid frame fixed when value labels are enabled or repositioned', () => {
      const fixture = auditFixture(plugin.id)
      const config = { ...fixture.config, canvasWidth: 1200, canvasHeight: 800, barOrientation: orientation, dumbbellOrientation: orientation, distributionOrientation: orientation }
      const settings = (visible: boolean, position: ChartConfig['valueLabelPosition']): ChartConfig => ({ ...config, showValues: visible, scatterShowLabels: visible, slopeShowValues: visible, distributionShowLabels: visible, distributionHistogramLabels: visible ? 'count' : 'none', valueLabelPosition: position, scatterLabelPosition: position === 'bottom' ? 'bottom' : 'top', distributionLabelPosition: position === 'bottom' ? 'bottom' : 'top' })
      const initial = resolveNativeScene(plugin.compile(fixture.table, settings(false, 'auto')))
      const baseline = initial.geometry.plot
      const grids = renderScene(initial).grid
      for (const position of ['auto', 'top', 'bottom', 'inside-center'] as const) {
        const scene = resolveNativeScene(plugin.compile(fixture.table, settings(true, position)))
        expect(scene.geometry.plot, `${plugin.id}: ${position}`).toEqual(baseline)
        const option = renderScene(scene)
        expect(option.grid, `${plugin.id}: panel grids moved in ${position}`).toEqual(grids)
        expect(JSON.stringify(option)).not.toMatch(/NaN|Infinity/)
      }
    })
  })
}
