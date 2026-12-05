export type CanvasSize = { width: number; height: number }
/** Keep the surrounding text at its current size; the added pixels belong to the plot. */
export function resizeCanvas(size: CanvasSize, plot: CanvasSize, delta: CanvasSize, measurePlot?: (size: CanvasSize) => CanvasSize): CanvasSize {
  const dimension = (value: number, area: number, movement: number) => Math.round(Math.max(Math.min(value, Math.max(320, value - area + 120)), Math.min(10000, value + movement)))
  let next = { width: dimension(size.width, plot.width, delta.width), height: dimension(size.height, plot.height, delta.height) }
  const target = { width: plot.width + next.width - size.width, height: plot.height + next.height - size.height }
  if (measurePlot) for (let pass = 0; pass < 3; pass++) {
    const actual = measurePlot(next)
    const revised = { width: dimension(next.width, actual.width, target.width - actual.width), height: dimension(next.height, actual.height, target.height - actual.height) }
    if (Math.abs(revised.width - next.width) < 1 && Math.abs(revised.height - next.height) < 1) break
    next = revised
  }
  return next
}
