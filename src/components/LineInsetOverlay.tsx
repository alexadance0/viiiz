import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ECharts } from 'echarts/core'
import type { Rect } from '../features/chart-layout/geometry'
import type { ResolvedScene } from '../entities/chart/model/ChartScene'
import { LINE_INSET_RIGHT_WIDTH, type ChartConfig, type LineInset } from '../core/types'
import { insetBorder, insetFrame, insetMinimum, insetObservationDates, insetOutline, insetRangeFromRect, lineInsetBackground, lineInsetSource, paintInsetSource, renderInsetSvg } from '../features/chart-renderer/echarts/lineInset'
import './LineInsetOverlay.css'
import { LineInsetDivider } from './LineInsetDivider'

type Point = { x: number; y: number }
interface RangeProps {
  plot: Rect
  onCommit(start: Point, end: Point): boolean
  onCancel(): void
}

export function LineInsetRangePicker({ plot, onCommit, onCancel }: RangeProps) {
  const picker = useRef<HTMLDivElement>(null)
  const origin = useRef<Point | null>(null)
  const keyboard = useRef<{ position: Point; start?: Point }>({ position: { x: 0, y: plot.height / 2 } })
  const [range, setRange] = useState<[Point, Point]>()
  const [invalid, setInvalid] = useState(false)
  useEffect(() => { picker.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); onCancel() } }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onCancel])
  const offset = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(plot.width, (event.clientX - bounds.left) * plot.width / bounds.width)),
      y: Math.max(0, Math.min(plot.height, (event.clientY - bounds.top) * plot.height / bounds.height)),
    }
  }
  const commit = (start: Point, end: Point) => onCommit({ x: plot.x + start.x, y: plot.y + start.y }, { x: plot.x + end.x, y: plot.y + end.y })
  const reset = () => { origin.current = null; setRange(undefined) }
  const draftHeight = range ? Math.abs(range[1].y - range[0].y) : 0
  return <div ref={picker} className="line-inset-range-picker" data-line-inset-picker role="group" tabIndex={0}
    aria-label="Область зума. Стрелки перемещают курсор, Enter задаёт начало и конец."
    style={{ left: plot.x, top: plot.y, width: plot.width, height: plot.height }}
    onKeyDown={(event) => {
      const selection = keyboard.current
      if (event.key === 'Enter') {
        event.preventDefault()
        if (selection.start == null) {
          selection.start = selection.position
          setRange([selection.position, selection.position])
          setInvalid(false)
        } else if (!commit(selection.start, selection.position)) setInvalid(true)
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault()
        const step = event.shiftKey ? .01 : .05
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
        selection.position = { x: Math.max(0, Math.min(plot.width, selection.position.x + dx * plot.width)), y: Math.max(0, Math.min(plot.height, selection.position.y + dy * plot.height)) }
        setRange([selection.start ?? selection.position, selection.position])
        setInvalid(false)
      }
    }}
    onPointerDown={(event) => {
      if (event.button !== 0) return
      event.preventDefault(); event.stopPropagation()
      origin.current = offset(event)
      keyboard.current = { position: origin.current }
      setInvalid(false)
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={(event) => { if (origin.current != null) setRange([origin.current, offset(event)]) }}
    onPointerUp={(event) => {
      if (origin.current == null) return
      const start = origin.current, end = offset(event)
      reset()
      if (Math.abs(start.x - end.x) < 4 || !commit(start, end)) setInvalid(true)
    }}
    onPointerCancel={reset}>
    {range && <span className="line-inset-draft" style={{ left: Math.min(range[0].x, range[1].x), width: Math.abs(range[1].x - range[0].x), top: draftHeight >= 6 ? Math.min(range[0].y, range[1].y) : 0, height: draftHeight >= 6 ? draftHeight : plot.height }}/>}
    {invalid && <span className="line-inset-range-notice" role="status">Захватите хотя бы две даты и часть линии.</span>}
  </div>
}

interface OverlayProps {
  width: number
  height: number
  scene: ResolvedScene
  option: Record<string, unknown>
  instance: ECharts
  config: ChartConfig
  source: NonNullable<ReturnType<typeof lineInsetSource>>
  ink: string
  selected?: boolean
  onSelect?(): void
  onChange?(frame: Rect): void
  onRangeChange?(range: LineInset): void
  onRightWidthChange?(percent: number): void
}

const corners = [
  { x: -1, y: -1, name: 'верхний левый' }, { x: 1, y: -1, name: 'верхний правый' },
  { x: -1, y: 1, name: 'нижний левый' }, { x: 1, y: 1, name: 'нижний правый' },
] as const
type DragEdit = { target: 'frame' | 'range'; corner?: Point }
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function editedRect(base: Rect, plot: Rect, minimum: { width: number; height: number }, dx: number, dy: number, corner?: Point): Rect {
  const right = base.x + base.width, bottom = base.y + base.height
  const plotRight = plot.x + plot.width, plotBottom = plot.y + plot.height
  if (!corner) return { ...base, x: clamp(base.x + dx, plot.x, plotRight - base.width), y: clamp(base.y + dy, plot.y, plotBottom - base.height) }
  const minWidth = Math.min(minimum.width, base.width), minHeight = Math.min(minimum.height, base.height)
  const x = corner.x < 0 ? clamp(base.x + dx, plot.x, right - minWidth) : base.x
  const y = corner.y < 0 ? clamp(base.y + dy, plot.y, bottom - minHeight) : base.y
  return { x, y, width: (corner.x > 0 ? clamp(right + dx, x + minWidth, plotRight) : right) - x,
    height: (corner.y > 0 ? clamp(bottom + dy, y + minHeight, plotBottom) : bottom) - y }
}

export function LineInsetOverlay({ width, height, scene, option, instance, config, source, ink, selected, onSelect, onChange, onRangeChange, onRightWidthChange }: OverlayProps) {
  const [preview, setPreview] = useState<{ target: DragEdit['target']; rect: Rect; base: Rect }>()
  const drag = useRef<{ x: number; y: number; scaleX: number; scaleY: number; rect: Rect; edit: DragEdit } | null>(null)
  const graphics = useRef<SVGGElement>(null)
  const content = useRef<SVGGElement>(null)
  const docked = config.lineInset?.placement === 'right' && Boolean(scene.geometry.reservations['line-inset:right'])
  const frame = preview?.target === 'frame' ? preview.rect : insetFrame(config.lineInset!, width, height, scene)
  const observations = useMemo(() => config.lineInset?.snapToObservations ? insetObservationDates(scene, config) : [], [config, scene])
  const previewConfig = useMemo(() => {
    const lineInset = preview?.target === 'range' ? insetRangeFromRect(scene, instance, config, preview.rect, preview.base, observations) : undefined
    return lineInset ? { ...config, lineInset } : config
  }, [config, instance, scene, preview, observations])
  const currentSource = previewConfig === config ? source : lineInsetSource(scene, instance, previewConfig) ?? source
  const { x: sourceX, y: sourceY, width: sourceWidth, height: sourceHeight } = currentSource.rect
  const { x, y, width: frameWidth, height: frameHeight } = frame
  const background = lineInsetBackground(config)
  useLayoutEffect(() => paintInsetSource(instance, { x: sourceX, y: sourceY, width: sourceWidth, height: sourceHeight }, background),
    [instance, sourceX, sourceY, sourceWidth, sourceHeight, background])
  useLayoutEffect(() => {
    graphics.current?.replaceChildren(insetOutline({ x: sourceX, y: sourceY, width: sourceWidth, height: sourceHeight }, { x, y, width: frameWidth, height: frameHeight }, ink, config.lineInset?.connector))
  }, [sourceX, sourceY, sourceWidth, sourceHeight, x, y, frameWidth, frameHeight, ink, config.lineInset?.connector])
  useLayoutEffect(() => {
    const mini = renderInsetSvg(scene, option, previewConfig, currentSource, frameWidth, frameHeight)
    content.current?.replaceChildren(mini, insetBorder({ x: 0, y: 0, width: frameWidth, height: frameHeight }, ink))
  }, [scene, option, previewConfig, currentSource.from, currentSource.to, currentSource.min, currentSource.max, frameWidth, frameHeight, ink])

  const changedFrame = (base: Rect, dx: number, dy: number, edit: DragEdit) => edit.target === 'range'
    ? editedRect(base, scene.geometry.plot, { width: 12, height: 12 }, dx, dy, edit.corner)
    : editedRect(base, { x: 0, y: 0, width, height }, insetMinimum, dx, dy, edit.corner)
  const pointerFrame = (event: PointerEvent<HTMLButtonElement>) => {
    const active = drag.current
    if (active) return changedFrame(active.rect, (event.clientX - active.x) * active.scaleX, (event.clientY - active.y) * active.scaleY, active.edit)
  }
  const cancel = () => { drag.current = null; setPreview(undefined) }
  const commit = (edit: DragEdit, rect: Rect, next: Rect, keyboardStep = 0) => {
    if (next.x === rect.x && next.y === rect.y && next.width === rect.width && next.height === rect.height) return
    if (edit.target === 'frame') onChange?.(next)
    else {
      const range = insetRangeFromRect(scene, instance, config, next, rect, observations, keyboardStep)
      if (range) onRangeChange?.(range)
    }
  }
  const controls = (edit: DragEdit) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      event.stopPropagation()
      onSelect?.()
      const rect = edit.target === 'range' ? source.rect : frame
      const bounds = event.currentTarget.parentElement!.getBoundingClientRect()
      drag.current = { x: event.clientX, y: event.clientY, scaleX: rect.width / bounds.width, scaleY: rect.height / bounds.height, rect, edit }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
      const next = pointerFrame(event)
      if (next && drag.current) setPreview({ target: drag.current.edit.target, rect: next, base: drag.current.rect })
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const next = pointerFrame(event)
      const start = drag.current
      cancel()
      if (next && start) commit(start.edit, start.rect, next)
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape' && drag.current) { event.preventDefault(); event.stopPropagation(); cancel(); return }
      const step = event.shiftKey ? 10 : 1
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
      if (!dx && !dy) return
      event.preventDefault()
      onSelect?.()
      const rect = edit.target === 'range' ? source.rect : frame
      commit(edit, rect, changedFrame(rect, dx, dy, edit), Math.sign(dx) * (event.shiftKey ? 5 : 1))
    },
  })
  const resizeHandles = (target: DragEdit['target']) => corners.map((corner) =>
    <button type="button" key={corner.name} className="line-inset-resize"
      style={{ left: corner.x < 0 ? 0 : '100%', top: corner.y < 0 ? 0 : '100%', cursor: corner.x === corner.y ? 'nwse-resize' : 'nesw-resize' }}
      aria-label={`${target === 'range' ? 'Изменить область зума' : 'Изменить размер зума'} — ${corner.name} угол`}
      {...controls({ target, corner })}/>)

  return <>
    <svg className="line-inset-artwork" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <g ref={graphics}/>
      <g data-line-inset="" ref={content} transform={`translate(${x} ${y})`}/>
    </svg>
    {selected && onRangeChange && sourceHeight > 0 && <div className="line-inset-area-controls" style={{ left: sourceX, top: sourceY, width: sourceWidth, height: sourceHeight }}>
      <button type="button" className="line-inset-move" aria-label="Переместить область зума" {...controls({ target: 'range' })}/>
      {resizeHandles('range')}
    </div>}
    {onSelect && <div className={`line-inset-controls${selected ? ' selected' : ''}`} style={{ left: x, top: y, width: frameWidth, height: frameHeight }}>
      <button type="button" className={`line-inset-move${docked ? ' docked' : ''}`} aria-label={docked ? 'Выбрать зум' : 'Переместить зум'} aria-pressed={Boolean(selected)} onClick={onSelect} {...(docked ? {} : controls({ target: 'frame' }))}/>
      {selected && !docked && resizeHandles('frame')}
    </div>}
    {docked && onRightWidthChange && <LineInsetDivider frame={frame} gap={scene.resolvedReservations.find(({ reservation }) => reservation.id === 'line-inset:right')?.reservation.gap ?? 0}
      canvasWidth={width} content={scene.geometry.content} value={scene.compatibilityConfig.lineInset?.rightWidthPercent ?? LINE_INSET_RIGHT_WIDTH.default}
      onChange={onRightWidthChange}/>}
  </>
}
