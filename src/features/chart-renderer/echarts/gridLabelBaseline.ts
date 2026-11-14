import type { ECharts } from 'echarts'

type LineShape = { x1: number; x2: number; y1: number; y2: number }
type AxisGraphic = { type: string; anid?: string; shape: LineShape; stopAnimation(scope: string, forwardToLast: boolean): void; setShape(shape: Partial<LineShape>): void; hide(): void }
type AxisModel = { option: { position?: string; axisTick?: { gridLabelGutter?: number } }; axis: { getGlobalExtent(): [number, number] } }

export function extendGridLabelBaseline(chart: ECharts) {
  // Reuse the rendered axis line so its dash pattern is continuous across the gutter.
  const instance = chart as unknown as {
    getModel(): { getComponent(type: 'xAxis' | 'yAxis', index?: number): AxisModel | undefined } | undefined
    getViewOfComponentModel(model: AxisModel): { group: { traverse(visit: (element: AxisGraphic) => void): void } } | undefined
  }
  const model = instance.getModel()
  if (!model) return
  const yAxes = [model.getComponent('yAxis', 0), model.getComponent('yAxis', 1)].filter((axis) => axis !== undefined)
  const axes = yAxes.filter((axis) => Boolean(axis.option.axisTick?.gridLabelGutter))
  if (!axes.length) return
  const xAxis = model.getComponent('xAxis', 0)
  if (!xAxis) return
  const extent = xAxis.axis.getGlobalExtent()
  let left = Math.min(...extent), right = Math.max(...extent)
  for (const axis of axes) {
    const gutter = axis.option.axisTick!.gridLabelGutter!
    if (axis.option.position === 'right') right += gutter
    else left -= gutter
  }

  if (yAxes.length === 2) {
    for (const axis of yAxes) {
      instance.getViewOfComponentModel(axis)?.group.traverse((element) => {
        if (element.type === 'line' && element.anid?.startsWith('line_')) {
          // ECharts animates these endpoints back to the plot bounds after hover updates.
          element.stopAnimation('update', true)
          if (element.shape.x1 !== left || element.shape.x2 !== right) element.setShape({ x1: left, x2: right })
        }
      })
    }
  }

  if (xAxis.option.position !== 'bottom') return
  let baseline: AxisGraphic | undefined
  instance.getViewOfComponentModel(xAxis)?.group.traverse((element) => {
    if (element.type === 'line' && element.anid === 'line') baseline = element
  })
  if (!baseline) return
  baseline.stopAnimation('update', true)
  const { x1, x2, y1 } = baseline.shape
  for (const axis of axes) {
    instance.getViewOfComponentModel(axis)?.group.traverse((element) => {
      if (element.type === 'line' && element.anid?.startsWith('ticks_') && Math.abs(element.shape.y1 - y1) <= 1) element.hide()
    })
  }
  const start = x1 <= x2 ? left : right, end = x1 <= x2 ? right : left
  if (x1 !== start || x2 !== end) baseline.setShape({ x1: start, x2: end })
}
