import { useEffect, useMemo, useRef, useState } from 'react'
import { LINE_INSET_RIGHT_WIDTH } from '../core/types'
import type { Rect } from '../features/chart-layout/geometry'
import { frameTask } from './frameTask'

interface Props {
  frame: Rect
  gap: number
  canvasWidth: number
  content: Rect
  value: number
  onChange(value: number): void
}

const { min, max } = LINE_INSET_RIGHT_WIDTH
const bound = (value: number) => Math.min(max, Math.max(min, value))

export function LineInsetDivider({ frame, gap, canvasWidth, content, value, onChange }: Props) {
  const [preview, setPreview] = useState<number | null>(null)
  const [pendingWidth, setPendingWidth] = useState<number | null>(null)
  const drag = useRef<{ id: number; x: number; value: number; scale: number; percentPerPixel: number } | null>(null)
  const resizeFrame = useMemo(() => frameTask<number>(setPreview), [])
  useEffect(() => () => resizeFrame.cancel(), [resizeFrame])
  useEffect(() => {
    if (pendingWidth === value) setPendingWidth(null)
  }, [pendingWidth, value])
  const readPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (start?.id === event.pointerId) return bound(start.value - (event.clientX - start.x) * start.percentPerPixel)
  }
  const cancel = () => {
    if (!drag.current) return
    drag.current = null
    resizeFrame.cancel()
    setPreview(null)
  }
  const previewValue = preview ?? (pendingWidth !== value ? pendingWidth : null)
  const percent = Math.round(previewValue ?? value)
  const delta = ((previewValue ?? value) - value) * content.width / 100
  const mainWidth = Math.max(0, frame.x - gap - content.x - delta)
  const zoomWidth = frame.width + delta
  const previewFontSize = Math.min(24 / (drag.current?.scale ?? 1), frame.height / 3)
  return <><div className={`line-inset-divider${previewValue != null ? ' dragging' : ''}`} data-line-inset-divider
    role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Ширина правой панели зума"
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={percent} aria-valuetext={`График ${100 - percent}%, зум ${percent}%`}
    style={{ left: frame.x - gap / 2 - delta, top: frame.y, height: frame.height, width: Math.min(24, gap) }}
    onClick={(event) => event.stopPropagation()}
    onDoubleClick={(event) => event.stopPropagation()}
    onPointerDown={(event) => {
      if (event.button !== 0 || drag.current || previewValue != null) return
      const screenWidth = event.currentTarget.closest('.chart-canvas-shell')?.getBoundingClientRect().width
      if (!screenWidth || !content.width) return
      event.preventDefault(); event.stopPropagation()
      event.currentTarget.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      const scale = screenWidth / canvasWidth
      drag.current = { id: event.pointerId, x: event.clientX, value, scale, percentPerPixel: 100 / (scale * content.width) }
      setPreview(value)
    }}
    onPointerMove={(event) => {
      const next = readPointer(event)
      if (next == null) return
      event.stopPropagation()
      resizeFrame.schedule(next)
    }}
    onPointerUp={(event) => {
      const next = readPointer(event)
      if (next == null) return
      const initial = drag.current?.value
      cancel()
      const width = Math.round(next)
      if (width !== initial) {
        setPendingWidth(width)
        onChange(width)
      }
    }}
    onPointerCancel={(event) => { if (drag.current?.id === event.pointerId) cancel() }}
    onLostPointerCapture={(event) => { if (drag.current?.id === event.pointerId) cancel() }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && drag.current) {
        event.preventDefault(); event.stopPropagation()
        cancel()
        return
      }
      if (drag.current || previewValue != null) return
      const step = event.shiftKey ? 5 : 1
      const next = event.key === 'ArrowLeft' ? value + step : event.key === 'ArrowRight' ? value - step
        : event.key === 'Home' ? min : event.key === 'End' ? max : undefined
      if (next == null) return
      event.preventDefault(); event.stopPropagation()
      if (bound(next) !== value) onChange(bound(next))
    }}/>
    {previewValue != null && <div className="line-inset-proportions" aria-hidden="true"
      style={{ left: content.x, top: frame.y, height: frame.height, gridTemplateColumns: `${mainWidth}px ${zoomWidth}px`, columnGap: gap }}>
      <span style={{ fontSize: Math.min(previewFontSize, mainWidth / 4) }}>{100 - percent}%</span>
      <span style={{ fontSize: Math.min(previewFontSize, zoomWidth / 4) }}>{percent}%</span>
    </div>}
  </>
}
