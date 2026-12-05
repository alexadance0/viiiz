import type { NativePieChartScene, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { layoutOutsidePieLabels, pieFrameScene } from '../../chart-types/pie/layout'
import { nativeTextStyle, renderNativeBarScene } from './renderBarScene'
import { tooltipTable } from './chartTooltip'


export function renderPieScene(scene: ResolvedScene & NativePieChartScene): Record<string, unknown> {
  const config = scene.compatibilityConfig
  const option = renderNativeBarScene({ ...pieFrameScene(scene), geometry: scene.geometry, resolvedReservations: scene.resolvedReservations })
  const plot = scene.geometry.plot, outside = scene.plot.labelPosition === 'outside'
  const layout = outside && scene.plot.slices.some((slice) => slice.label.visible) ? layoutOutsidePieLabels(scene.plot, plot) : undefined
  const radius = layout?.radius ?? Math.max(0, Math.min(plot.height / 2 - 4, plot.width * .48))
  return {
    ...option,
    // Legend clicks open its editor without changing the denominator of the shares.
    legend: { ...(option.legend as Record<string, unknown>), selectedMode: false },
    xAxis: undefined,
    yAxis: undefined,
    tooltip: {
      trigger: 'item', confine: true,
      formatter: (params: { dataIndex: number }) => {
        const slice = scene.plot.slices[params.dataIndex]
        const label = config.pieValueFormat === 'absolute' ? config.yField : config.pieValueFormat === 'both' ? 'Значение и доля' : 'Доля'
        return slice ? tooltipTable(slice.name, [{ name: slice.name, label, value: slice.displayValue, color: slice.color }]) : ''
      },
    },
    series: [{
      id: 'native-pie', name: config.yField, type: 'pie',
      center: ['50%', '50%'], startAngle: 90 - (scene.plot.startAngle ?? 0), clockwise: true, radius: [radius * scene.plot.innerRadius, radius],
      left: plot.x, top: plot.y, width: plot.width, height: plot.height,
      avoidLabelOverlap: !layout, stillShowZeroSum: false, minShowLabelAngle: 0,
      selectedMode: false, emphasis: { scale: false },
      labelLayout: ({ dataIndex }: { dataIndex?: number }) => dataIndex == null ? {} : layout?.labels.get(dataIndex)?.placement ?? {},
      label: {
        position: scene.plot.labelPosition,
        width: outside ? undefined : Math.max(30, radius * (1 - scene.plot.innerRadius)),
        overflow: outside ? 'none' : 'truncate', ellipsis: '…', ...nativeTextStyle(config.valueText),
      },
      labelLine: { show: outside },
      itemStyle: { borderColor: config.canvasBackground, borderWidth: 2 },
      data: scene.plot.slices.map((slice, index) => {
        const label = layout?.labels.get(index)
        return {
          name: slice.name, value: slice.value,
          elementId: slice.id, datumId: slice.datumId, seriesId: slice.seriesId, elementKey: slice.legacyKey,
          sourceSeriesName: slice.name, displayCategory: slice.name, displayValue: slice.displayValue, displayColor: slice.color,
          itemStyle: { color: slice.color },
          label: {
            ...nativeTextStyle(label?.style ?? slice.label.style),
            ...(label && { lineHeight: label.lineHeight }),
            show: slice.label.visible, formatter: () => label?.text ?? slice.label.text, color: slice.label.color,
          },
        }
      }),
    }],
  }
}
