import type { NativeIntervalChartScene, ResolvedSceneGeometry } from '../../../entities/chart/model/ChartScene'
import type { ResolvedReservation } from '../../chart-layout/reservations'
import { categoryCoordinate, renderCartesianPointBase, type ResolvedCartesianPointRenderModel } from './renderLineAreaScene'
import { missingCalendarPeriod } from '../../../core/chartDateAxis'

export type ResolvedIntervalScene = NativeIntervalChartScene & { geometry: ResolvedSceneGeometry; resolvedReservations: ResolvedReservation[] }

export function renderIntervalScene(scene: ResolvedIntervalScene): Record<string, unknown> {
  const visibleSeries = scene.plot.series.filter((series) => series.visible)
  const pointScene: ResolvedCartesianPointRenderModel = {
    ...scene,
    plot: {
      mode: 'line', stacking: 'none', categoryPlacement: scene.plot.categoryPlacement, categories: scene.plot.categories,
      dateAxis: scene.plot.dateAxis,
      categoryLabelPlan: scene.plot.categoryLabelPlan, categoryAxis: scene.plot.categoryAxis,
      valueAxis: scene.plot.valueAxis, valueDomain: scene.plot.valueDomain, series: visibleSeries,
    },
  }
  const option = renderCartesianPointBase(pointScene)
  const bands = scene.plot.bands.map((band) => ({
    id: band.id, name: `__interval-band:${band.id}`, type: 'custom', coordinateSystem: 'cartesian2d', silent: true,
    // Paint the fill above axis gridlines and below the boundary series.
    tooltip: { show: false }, clip: true, z: 5, data: band.cells.map((_cell, index) => index),
    renderItem: (params: { dataIndex: number; coordSys: { x: number; y: number; width: number; height: number } }, api: { coord(value: unknown[]): [number, number] }) => {
      const cell = band.cells[params.dataIndex]
      if (!cell) return null
      const group = scene.plot.groups.find((group) => group.bandLayerId === band.id)
      const boundaryIds = group ? [group.mainSeriesId, group.lowerSeriesId, group.upperSeriesId].filter(Boolean) : []
      const gap = scene.plot.series.some((series) => boundaryIds.includes(series.id) && series.missing === 'gap')
      if (gap && missingCalendarPeriod(scene.plot.categories[cell.fromCategoryIndex]?.value, scene.plot.categories[cell.toCategoryIndex]?.value, scene.plot.dateAxis?.frequency)) return null
      const from = categoryCoordinate(pointScene, cell.fromCategoryIndex)
      const to = categoryCoordinate(pointScene, cell.toCategoryIndex)
      const fromBottom = api.coord([from, cell.startBottom]), fromTop = api.coord([from, cell.startTop])
      const toBottom = api.coord([to, cell.endBottom]), toTop = api.coord([to, cell.endTop])
      const startX = fromBottom[0] + (toBottom[0] - fromBottom[0]) * cell.fromT
      const endX = fromBottom[0] + (toBottom[0] - fromBottom[0]) * cell.toT
      const clampY = (value: number) => Math.max(params.coordSys.y, Math.min(params.coordSys.y + params.coordSys.height, value))
      const axis = scene.plot.dateAxis
      const limits = axis && (scene.compatibilityConfig.xAxisMin || scene.compatibilityConfig.xAxisMax)
        ? [api.coord([axis.min, 0])[0], api.coord([axis.max, 0])[0]].sort((a, b) => a - b)
        : [params.coordSys.x, params.coordSys.x + params.coordSys.width]
      let points = [[startX, clampY(fromTop[1])], [endX, clampY(toTop[1])], [endX, clampY(toBottom[1])], [startX, clampY(fromBottom[1])]]
      for (const [edge, direction] of [[limits[0], 1], [limits[1], -1]]) {
        const input = points
        points = []
        input.forEach((current, index) => {
          const previous = input[(index + input.length - 1) % input.length]
          const currentInside = (current[0] - edge) * direction >= 0, previousInside = (previous[0] - edge) * direction >= 0
          if (currentInside !== previousInside) points.push([edge, previous[1] + (current[1] - previous[1]) * (edge - previous[0]) / (current[0] - previous[0])])
          if (currentInside) points.push(current)
        })
      }
      return points.length ? { type: 'polygon', shape: { points }, style: { fill: cell.fillColor, opacity: cell.fillOpacity } } : null
    },
  }))
  option.series = [...bands, ...(option.series as unknown[])]
  return option
}
