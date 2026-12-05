import type { Rect } from '../../chart-layout/geometry'
import { layoutText, plainTextDocument } from '../../chart-layout/textLayout'
import type { NativePieChartScene, NativeWaffleChartScene, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { resolveNativeCartesianScene } from '../bar/layout'

// Use the same measured headings, credits, legend and canvas spacing as the other families.
export function pieFrameScene(scene: NativePieChartScene | NativeWaffleChartScene) {
  const hiddenAxis = (id: string, orientation: 'horizontal' | 'vertical') => ({ id, channel: 'value' as const, orientation, placement: { kind: 'side' as const, side: orientation === 'horizontal' ? 'bottom' as const : 'left' as const }, line: { visible: false }, ticks: { visible: false, length: 0 }, labels: { visible: false, size: 0, gap: 0, style: scene.compatibilityConfig.axisLabelText } })
  return { ...scene, plot: { kind: 'bar' as const, categoryPlacement: 'band' as const, orientation: 'vertical' as const, stacking: 'none' as const, categories: [], categoryAxis: { ...hiddenAxis('category', 'horizontal'), channel: 'category' as const }, valueAxis: hiddenAxis('value', 'vertical'), valueDomain: { min: 0, max: 1, step: 1 }, barWidth: 100, seriesGap: 0, series: scene.plot.slices.map((slice) => ({ id: slice.seriesId, name: slice.name, color: slice.color, visible: true, marks: [] })) } }
}

export function resolveNativePieScene(scene: NativePieChartScene): ResolvedScene & NativePieChartScene {
  const frame = resolveNativeCartesianScene(pieFrameScene(scene))
  return { ...scene, geometry: frame.geometry, resolvedReservations: frame.resolvedReservations }
}

export function layoutOutsidePieLabels(pie: NativePieChartScene['plot'], plot: Rect) {
  const centerX = plot.x + plot.width / 2, centerY = plot.y + plot.height / 2
  const edgeGap = Math.min(6, plot.width * .025, plot.height * .05)
  const leaderGap = Math.min(22, plot.width * .085)
  const availableHeight = plot.height - edgeGap * 2
  let startAngle = ((pie.startAngle ?? 0) - 90) * Math.PI / 180
  const slices = pie.slices.map((slice, index) => {
    const sweep = slice.value / pie.total * Math.PI * 2
    const angle = startAngle + sweep / 2
    startAngle += sweep
    return { ...slice.label, index, dx: Math.cos(angle), dy: Math.sin(angle) }
  }).filter((label) => label.visible)
  const sides = [-1, 1].map((side) => slices.filter(({ dx }) => (dx < 0 ? -1 : 1) === side).sort((a, b) => a.dy - b.dy))
  const maxCount = Math.max(...sides.map((side) => side.length))
  const rowGap = Math.min(5, availableHeight / Math.max(1, maxCount * 7))
  let radius = Math.max(0, Math.min(plot.height * .46, plot.width * .22))
  const measure = (scale: number) => sides.map((side) => side.map((label) => {
    const style = { ...label.style, size: label.style.size * scale }
    const lineHeight = style.size * style.lineHeight / 100
    const width = plot.width / 2 - radius - leaderGap - edgeGap
    const { lines } = layoutText({ document: plainTextDocument(label.text, style), maxWidth: width })
    return { ...label, text: lines.join('\n'), style, lineHeight, height: lines.length * lineHeight }
  }))
  const heightOf = (labels: ReturnType<typeof measure>[number]) => labels.reduce((height, label) => height + label.height, 0) + Math.max(0, labels.length - 1) * rowGap
  let columns = measure(1)
  if (columns.some((column) => heightOf(column) > availableHeight)) {
    radius = Math.min(radius, plot.width * .14)
    columns = measure(1)
    if (columns.some((column) => heightOf(column) > availableHeight)) {
      // The current line counts give a lower bound that fits even with many slices.
      let fits = Math.min(1, ...columns.filter((column) => column.length).map((column) => {
        const gaps = (column.length - 1) * rowGap
        return (availableHeight - gaps) / (heightOf(column) - gaps)
      }))
      let exceeds = 1
      columns = measure(fits)
      for (let pass = 0; pass < 8; pass++) {
        const scale = (fits + exceeds) / 2
        const measured = measure(scale)
        if (measured.some((column) => heightOf(column) > availableHeight)) exceeds = scale
        else { fits = scale; columns = measured }
      }
    }
  }
  const labels = new Map(columns.flatMap((column, index) => {
    const sign = index === 0 ? -1 : 1
    const x = centerX + sign * (radius + leaderGap)
    const align = sign < 0 ? 'right' as const : 'left' as const
    const bottom = plot.y + plot.height - edgeGap
    let remaining = heightOf(column), top = plot.y + edgeGap
    return column.map((label) => {
      const startX = centerX + label.dx * radius, startY = centerY + label.dy * radius
      // Leave room below each label before moving it toward its sector.
      const y = Math.max(top, Math.min(startY - label.height / 2, bottom - remaining))
      const middle = y + label.height / 2
      top = y + label.height + rowGap
      remaining -= label.height + rowGap
      const labelLinePoints = [
        [startX, startY],
        [centerX + sign * (radius + leaderGap * .16), startY],
        [centerX + sign * (radius + leaderGap * .72), middle],
        [x - sign * leaderGap * .16, middle],
      ]
      return [label.index, { ...label, placement: { x, y, align, verticalAlign: 'top' as const, labelLinePoints } }] as const
    })
  }))
  return { radius, labels }
}
