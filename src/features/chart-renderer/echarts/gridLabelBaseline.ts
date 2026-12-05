import type { ECharts } from 'echarts'

type LineShape = { x1: number; x2: number; y1: number; y2: number }
type AxisGraphic = { type: string; anid?: string; shape: LineShape; stopAnimation(scope: string, forwardToLast: boolean): void; setShape(shape: Partial<LineShape>): void; hide(): void }
type AxisModel = { option: { position?: string; axisLine?: { show?: boolean }; splitLine?: { show?: boolean }; axisTick?: { gridLabelGutter?: number; length?: number } }; axis: { getGlobalExtent(): [number, number] } }

export function extendGridLabelBaseline(chart: ECharts) {
  // Keep native grid strokes continuous; the axis itself is a single shared graphic rule.
  const instance = chart as unknown as {
    getModel(): { getComponent(type: 'xAxis' | 'yAxis', index?: number): AxisModel | undefined } | undefined
    getViewOfComponentModel(model: AxisModel): { group: { traverse(visit: (element: AxisGraphic) => void): void } } | undefined
  }
  const model = instance.getModel()
  if (!model) return
  const yAxes = [model.getComponent('yAxis', 0), model.getComponent('yAxis', 1)].filter((axis) => axis !== undefined)
  const axes = yAxes.filter((axis) => Boolean(axis.option.axisTick?.gridLabelGutter))
  const xAxis = model.getComponent('xAxis', 0)
  if (!xAxis) return
  const extent = xAxis.axis.getGlobalExtent()
  const gutter = (side: 'left' | 'right') => Math.max(0, ...axes.filter((axis) => (axis.option.position === 'right' ? 'right' : 'left') === side).map((axis) => axis.option.axisTick!.gridLabelGutter!))
  const left = Math.min(...extent) - gutter('left'), right = Math.max(...extent) + gutter('right')

  const hasGrid = yAxes.some((axis) => axis.option.splitLine?.show)
  if (axes.length) {
    for (const axis of yAxes) {
      instance.getViewOfComponentModel(axis)?.group.traverse((element) => {
        if (element.type === 'line' && element.anid?.startsWith('ticks_') && hasGrid && axis.option.axisTick?.gridLabelGutter) element.hide()
        if (element.type === 'line' && element.anid?.startsWith('line_')) {
          // ECharts animates these endpoints back to the plot bounds after hover updates.
          element.stopAnimation('update', true)
          if (element.shape.x1 !== left || element.shape.x2 !== right) element.setShape({ x1: left, x2: right })
        }
      })
    }
  }

  if (!xAxis.option.axisLine?.show) return
  let baseline: AxisGraphic | undefined
  instance.getViewOfComponentModel(xAxis)?.group.traverse((element) => {
    if (element.type === 'line' && element.anid === 'line') baseline = element
  })
  if (!baseline) return
  const { y1 } = baseline.shape
  for (const axis of yAxes) {
    instance.getViewOfComponentModel(axis)?.group.traverse((element) => {
      if (element.type === 'line' && (element.anid?.startsWith('ticks_') || element.anid?.startsWith('line_')) && Math.abs(element.shape.y1 - y1) <= 1) element.hide()
    })
  }
}
