import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { ChartConfig } from '../core/types'
import { canvasAxisConfig, canvasTextValue, swapsCanvasAxes, type CanvasTextTarget } from '../features/editor/model/canvasTextEditing'
import { textInspectorPosition, type TextBounds } from '../features/editor/model/textInspectorPosition'
import { CanvasTextControls } from './CanvasTextControls'
import './CanvasTextInspector.css'

const normalized = (text: string) => text.replace(/\s+/g, ' ').trim()
function unionTextBounds(bounds: TextBounds[]): TextBounds {
  const x = Math.min(...bounds.map((rect) => rect.x)), y = Math.min(...bounds.map((rect) => rect.y))
  return { x, y, width: Math.max(...bounds.map((rect) => rect.x + rect.width)) - x, height: Math.max(...bounds.map((rect) => rect.y + rect.height)) - y }
}

export function CanvasTextInspector({ target, config, canvas, ink, scope, groupRegions, itemSelector, groupSelector, onScopeChange, onChange, onClose }: { target: CanvasTextTarget; config: ChartConfig; canvas?: HTMLElement | null; ink: string; scope: 'item' | 'group'; groupRegions?(target: CanvasTextTarget): TextBounds[]; itemSelector?: string; groupSelector?: string; onScopeChange(scope: 'item' | 'group'): void; onChange(config: ChartConfig): void; onClose(): void }) {
  const root = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<TextBounds>(target.bounds ?? { x: target.x - 4, y: target.y - 4, width: 8, height: 8 })
  const [groupBounds, setGroupBounds] = useState<TextBounds[]>([])
  const [position, setPosition] = useState({ left: 12, top: 12, maxHeight: window.innerHeight - 24 })
  const label = target.legend?.shared ? 'Текст общей легенды' : target.section === 'legend' ? 'Текст легенды' : target.section.endsWith('title') ? 'Название оси' : 'Подпись оси'
  const text = canvasTextValue(config, target)
  const hasText = text != null

  useLayoutEffect(() => { if (target.bounds) setAnchor(target.bounds) }, [target])
  useLayoutEffect(() => {
    const position = () => {
      const element = root.current
      if (!element) return
      const reference = scope === 'group' && groupBounds.length ? unionTextBounds(groupBounds) : anchor
      const next = textInspectorPosition(reference, { width: element.offsetWidth, height: element.scrollHeight + 2 }, { width: window.innerWidth, height: window.innerHeight })
      setPosition((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next)
    }
    position()
    const observer = new ResizeObserver(position)
    if (root.current) observer.observe(root.current)
    return () => observer.disconnect()
  }, [anchor, scope, groupBounds, hasText])

  useLayoutEffect(() => {
    if (!canvas) return
    let frame = 0
    const expected = normalized(text ?? target.tick?.text ?? target.graphic?.text ?? '')
    const measure = () => {
      const reference = target.bounds ?? { x: target.x, y: target.y, width: 0, height: 0 }
      const lines = (text ?? '').split('\n').map(normalized).filter(Boolean)
      const labels = [...canvas.querySelectorAll(groupSelector ?? '.chart-canvas svg text')]
      const distance = (rect: DOMRect) => Math.hypot(rect.x - reference.x, rect.y - reference.y)
      const bounds = itemSelector ? [...canvas.querySelectorAll(itemSelector)].map((element) => element.getBoundingClientRect()) : (lines.length > 1 ? lines : [expected]).flatMap((line) => {
        const matches = labels.filter((element) => line && normalized(element.textContent ?? '') === line).map((element) => element.getBoundingClientRect()).filter((rect) => rect.width && rect.height)
        return matches.sort((a, b) => distance(a) - distance(b)).slice(0, 1)
      })
      if (bounds.length) setAnchor((current) => {
        const next = unionTextBounds(bounds)
        return JSON.stringify(current) === JSON.stringify(next) ? current : next
      })
      if (scope === 'group') {
        const paper = canvas.getBoundingClientRect()
        const scaleX = paper.width / canvas.clientWidth, scaleY = paper.height / canvas.clientHeight
        const regions = groupRegions?.(target) ?? []
        const isXAxis = target.section.startsWith('x-') !== swapsCanvasAxes(config)
        const axis = canvasAxisConfig(config, target.section).config
        const axisTitle = target.section.endsWith('-labels') ? normalized(isXAxis ? axis.xAxisTitle : axis.yAxisTitle) : ''
        const next = labels.flatMap((element) => {
          const content = normalized(element.textContent ?? '')
          if (!content || axisTitle && content === axisTitle && content !== expected) return []
          const { x, y, width, height } = element.getBoundingClientRect()
          const cx = (x + width / 2 - paper.x) / scaleX, cy = (y + height / 2 - paper.y) / scaleY
          const included = groupSelector || regions.some((region) => cx >= region.x - 1 && cx <= region.x + region.width + 1 && cy >= region.y - 1 && cy <= region.y + region.height + 1)
          return width && height && included ? [{ x, y, width, height }] : []
        })
        setGroupBounds((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next)
      }
    }
    measure()
    const scheduleMeasure = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    const observer = new MutationObserver(scheduleMeasure)
    observer.observe(canvas, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'transform', 'x', 'y'] })
    window.addEventListener('scroll', scheduleMeasure, true)
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', scheduleMeasure, true) }
  }, [canvas, config, groupRegions, groupSelector, itemSelector, scope, target, text])

  useEffect(() => {
    root.current?.querySelector<HTMLElement>('input,textarea,select')?.focus({ preventScroll: true })
  }, [target])
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && !root.current?.contains(event.target) && !event.target.closest('.hero-color-popover')) onClose()
    }
    document.addEventListener('pointerdown', close, true)
    window.addEventListener('resize', onClose)
    return () => { document.removeEventListener('pointerdown', close, true); window.removeEventListener('resize', onClose) }
  }, [onClose])

  return createPortal(<>
    {(scope === 'group' && groupBounds.length ? groupBounds : [anchor]).map(({ x, y, width, height }, index) =>
      <div key={index} className="canvas-text-selection" aria-hidden="true" style={{ left: x - 1, top: y + height + 2, width: width + 2, color: ink }}/>)}
    <div ref={root} className="canvas-text-inspector" role="dialog" aria-modal="false" aria-label={`Редактирование: ${label.toLowerCase()}`} style={position} onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (event.key === 'Escape' || event.key === 'Enter' && (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey)) { event.preventDefault(); event.stopPropagation(); onClose() }
    }}>
      <header><div><strong>{label}</strong><span>{target.section.startsWith('right-') ? 'Правая ось Y' : target.section.startsWith('x-') ? 'Ось X' : target.section === 'legend' ? 'Выбранный элемент' : 'Ось Y'}</span></div><button type="button" aria-label="Закрыть редактирование подписи" onClick={onClose}><X size={16}/></button></header>
      <CanvasTextControls target={target} config={config} scope={scope} onScopeChange={onScopeChange} onChange={onChange}/>
    </div>
  </>, document.body)
}
