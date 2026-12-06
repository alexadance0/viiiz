import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { resizeCanvas, type CanvasResizeReflow, type CanvasSize } from '../features/editor/model/resizeCanvas'
import { frameTask } from './frameTask'
import './CanvasResizeHandles.css'

export type CanvasResizePreview = CanvasSize & { left: number; top: number; scale: number }
export function CanvasResizeHandles({ size, plot, scale, onPreview, onChange, measurePlot }: { size: CanvasSize; plot: CanvasSize; scale: number; measurePlot?(size: CanvasSize): CanvasSize; onPreview(value: CanvasResizePreview | null): void; onChange(value: CanvasSize): void }) {
  type Axis = 'width' | 'height' | 'both'
  const drag = useRef<{ id: number; x: number; y: number; axis: Axis; size: CanvasSize; plot: CanvasSize; frame: CanvasResizePreview; next: CanvasSize; delta?: CanvasSize; reflow?: CanvasResizeReflow } | null>(null)
  const preview = useRef(onPreview); preview.current = onPreview
  const update = useMemo(() => frameTask<{ id: number; x: number; y: number }>((point) => {
    const current = drag.current
    if (!current || current.id !== point.id) return
    const delta = { width: current.axis === 'height' ? 0 : Math.round((point.x - current.x) / current.frame.scale), height: current.axis === 'width' ? 0 : Math.round((point.y - current.y) / current.frame.scale) }
    if (delta.width === current.delta?.width && delta.height === current.delta?.height) return
    current.delta = delta
    const next = resizeCanvas(current.size, current.plot, delta, current.reflow)
    if (next.width === current.next.width && next.height === current.next.height) return
    current.next = next
    preview.current({ ...current.frame, ...next })
  }), [])
  useEffect(() => () => update.cancel(), [update])
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    update.schedule({ id: event.pointerId, x: event.clientX, y: event.clientY })
  }
  const finish = (element: HTMLButtonElement, commit: boolean) => {
    const current = drag.current
    if (!current) return
    if (commit) update.flush()
    else update.cancel()
    drag.current = null
    if (element.hasPointerCapture(current.id)) element.releasePointerCapture(current.id)
    if (commit && (current.next.width !== current.size.width || current.next.height !== current.size.height)) onChange(current.next)
    onPreview(null)
  }
  return <div className="plot-resize-controls" style={{ '--resize-scale': Math.max(.01, scale) } as CSSProperties}>
    {(['width', 'height', 'both'] as const).map((axis) => {
      const label = axis === 'width' ? 'Ширина области графика' : axis === 'height' ? 'Высота области графика' : 'Ширина и высота области графика'
      const measureReflow = (): CanvasResizeReflow | undefined => axis !== 'both' && measurePlot ? { axis, measurePlot, initialPlot: measurePlot(size) } : undefined
      return <button type="button" className={`plot-resize-handle ${axis}`} key={axis} role={axis === 'both' ? undefined : 'separator'} tabIndex={0} aria-label={label} title={`${label}: тяните или используйте стрелки. Esc — отмена.`} aria-orientation={axis === 'width' ? 'vertical' : axis === 'height' ? 'horizontal' : undefined} aria-valuenow={axis === 'both' ? undefined : Math.round(plot[axis])} aria-valuemin={axis === 'both' ? undefined : 120} aria-valuemax={axis === 'both' ? undefined : 10000}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) return
          const root = event.currentTarget.closest('.chart-canvas-shell,.multiples-paper')
          const rect = root?.getBoundingClientRect()
          if (!rect?.width) return
          event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId)
          const frame = { ...size, left: rect.left, top: rect.top, scale: rect.width / size.width }
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis, size, plot, frame, next: size, reflow: measureReflow() }
          onPreview(frame)
        }} onPointerMove={move} onPointerUp={(event) => { move(event); finish(event.currentTarget, true) }} onPointerCancel={(event) => finish(event.currentTarget, false)} onLostPointerCapture={(event) => finish(event.currentTarget, false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && drag.current) { event.preventDefault(); event.stopPropagation(); finish(event.currentTarget, false); return }
          if (drag.current || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault(); event.stopPropagation()
          const step = event.shiftKey ? 50 : event.altKey ? 1 : 10
          onChange(resizeCanvas(size, plot, { width: axis === 'height' ? 0 : event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0, height: axis === 'width' ? 0 : event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0 }, measureReflow()))
        }}/>
    })}
  </div>
}

export function CanvasResizePlaceholder({ size, scale }: { size: CanvasResizePreview; scale: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState<DOMRect>()
  useLayoutEffect(() => { setBounds(ref.current?.closest('.stage')?.getBoundingClientRect()) }, [])
  const visible = bounds && {
    left: (Math.max(size.left, bounds.left) + Math.min(size.left + size.width * scale, bounds.right)) / 2,
    top: (Math.max(size.top, bounds.top) + Math.min(size.top + size.height * scale, bounds.bottom)) / 2,
  }
  return <div ref={ref} className="canvas-resize-preview" role="status" style={{ fontSize: 24 / scale }}><span style={visible ? { position: 'absolute', left: (visible.left - size.left) / scale, top: (visible.top - size.top) / scale, transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap' } : undefined}>{size.width} × {size.height} px</span></div>
}
