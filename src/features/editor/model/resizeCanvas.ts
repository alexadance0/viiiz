export type CanvasSize = { width: number; height: number }
export type CanvasResizeReflow = { axis: keyof CanvasSize; measurePlot(size: CanvasSize): CanvasSize; initialPlot: CanvasSize }
/** Keep the surrounding text at its current size; the added pixels belong to the plot. */
export function resizeCanvas(size: CanvasSize, plot: CanvasSize, delta: CanvasSize, reflow?: CanvasResizeReflow): CanvasSize {
  const dimension = (value: number, area: number, movement: number) => Math.round(Math.max(Math.min(value, Math.max(320, value - area + 120)), Math.min(10000, value + movement)))
  const next = { width: dimension(size.width, plot.width, delta.width), height: dimension(size.height, plot.height, delta.height) }
  if (reflow && (next.width !== size.width || next.height !== size.height)) {
    // Keep the dragged edge under the pointer. Only compensate for reflow across the other axis.
    const axis = reflow.axis === 'width' ? 'height' : 'width'
    for (let pass = 0; pass < 3; pass++) {
      const actual = reflow.measurePlot(next)[axis]
      const revised = dimension(next[axis], actual, reflow.initialPlot[axis] - actual)
      if (revised === next[axis]) break
      next[axis] = revised
    }
  }
  return next
}
