import { axisLabelRailSize, type AxisSpec } from '../../chart-layout/axisLayout'
import type { ChartConfig } from '../../../core/types'

export function zeroLineGutters(...axes: AxisSpec[]) {
  let left = 0, right = 0
  for (const axis of axes) {
    if (axis.orientation !== 'vertical' || !axis.labels.visible || axis.labels.placement !== 'above-grid') continue
    if (axis.placement.kind === 'side' && axis.placement.side === 'right') right = axisLabelRailSize(axis)
    else left = axisLabelRailSize(axis)
  }
  return { left, right }
}

export function renderExtendedZeroLine(
  config: ChartConfig,
  domain: { min: number; max: number },
  gutters: ReturnType<typeof zeroLineGutters>,
  stroke = { color: config.zeroLineColor ?? '#8a8791', width: config.zeroLineWidth ?? 1, type: config.zeroLineType ?? 'solid' },
  z = 26,
) {
  if (!config.showZeroLine || config.yAxisScaleType === 'log' || domain.min > 0 || domain.max < 0 || !(gutters.left || gutters.right)) return undefined
  return {
    id: '__zero-line', name: '__zero-line', type: 'custom', coordinateSystem: 'cartesian2d', z,
    silent: true, animation: false, clip: false, tooltip: { show: false },
    data: [0], encode: { x: -1, y: 0 },
    renderItem: ({ coordSys }: { coordSys: { x: number; width: number } }, api: { coord(value: [number, number]): [number, number] }) => {
      const y = api.coord([0, 0])[1]
      return {
        type: 'line',
        shape: { x1: coordSys.x - gutters.left, x2: coordSys.x + coordSys.width + gutters.right, y1: y, y2: y },
        style: { stroke: stroke.color, lineWidth: stroke.width, lineDash: stroke.type },
      }
    },
  }
}
