import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { ChartConfig } from '../core/types'
import { canvasTextValue, type CanvasTextTarget } from '../features/editor/model/canvasTextEditing'
import { textInspectorPosition, type TextBounds } from '../features/editor/model/textInspectorPosition'
import { CanvasTextControls } from './CanvasTextControls'
import './CanvasTextInspector.css'

const normalized = (text: string) => text.replace(/\s+/g, ' ').trim()
export function CanvasTextInspector({ target, config, canvas, scope, onScopeChange, open = true, onChange, onClose }: { target: CanvasTextTarget; config: ChartConfig; canvas?: HTMLElement | null; scope: 'item' | 'group'; onScopeChange(scope: 'item' | 'group'): void; open?: boolean; onChange(config: ChartConfig): void; onClose(): void }) {
  const root = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<TextBounds>(target.bounds ?? { x: target.x - 4, y: target.y - 4, width: 8, height: 8 })
  const [position, setPosition] = useState({ left: 12, top: 12, maxHeight: window.innerHeight - 24 })
  const label = target.section === 'legend' ? 'Текст легенды' : target.section.endsWith('title') ? 'Название оси' : 'Подпись оси'
  const text = canvasTextValue(config, target)
  const hasText = text != null


  useLayoutEffect(() => { if (target.bounds) setAnchor(target.bounds) }, [target])
  useLayoutEffect(() => {
    const position = () => {
      const element = root.current
      if (!element) return
      const next = textInspectorPosition(anchor, { width: element.offsetWidth, height: element.scrollHeight + 2 }, { width: window.innerWidth, height: window.innerHeight })
      setPosition((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next)
    }
    position()
    const observer = new ResizeObserver(position)
    if (root.current) observer.observe(root.current)
    return () => observer.disconnect()
  }, [anchor, scope, hasText, open])

  useLayoutEffect(() => {
    if (!canvas) return
    let frame = 0
    const expected = normalized(text ?? target.tick?.text ?? target.graphic?.text ?? '')
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const reference = target.bounds ?? { x: target.x, y: target.y, width: 0, height: 0 }
        const lines = (text ?? '').split('\n').map(normalized).filter(Boolean)
        const labels = [...canvas.querySelectorAll('svg text')]
        const distance = (rect: DOMRect) => Math.hypot(rect.x - reference.x, rect.y - reference.y)
        const bounds = (lines.length > 1 ? lines : [expected]).flatMap((line) => {
          const matches = labels.filter((element) => line && normalized(element.textContent ?? '') === line).map((element) => element.getBoundingClientRect()).filter((rect) => rect.width && rect.height)
          return matches.sort((a, b) => distance(a) - distance(b)).slice(0, 1)
        })
        const closest = bounds.length ? { x: Math.min(...bounds.map((rect) => rect.x)), y: Math.min(...bounds.map((rect) => rect.y)), width: Math.max(...bounds.map((rect) => rect.right)) - Math.min(...bounds.map((rect) => rect.x)), height: Math.max(...bounds.map((rect) => rect.bottom)) - Math.min(...bounds.map((rect) => rect.y)) } : undefined
        if (closest) setAnchor((current) => {
          const next = { x: closest.x, y: closest.y, width: closest.width, height: closest.height }
          return JSON.stringify(current) === JSON.stringify(next) ? current : next
        })
      })
    }
    measure()
    const observer = new MutationObserver(measure)
    observer.observe(canvas, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'transform', 'x', 'y'] })
    window.addEventListener('scroll', measure, true)
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', measure, true) }
  }, [canvas, target, text])

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('input,textarea,select')?.focus({ preventScroll: true })
  }, [target, open])
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && !root.current?.contains(event.target) && !event.target.closest('.hero-color-popover')) onClose()
    }
    document.addEventListener('pointerdown', close, true)
    window.addEventListener('resize', onClose)
    return () => { document.removeEventListener('pointerdown', close, true); window.removeEventListener('resize', onClose) }
  }, [onClose, open])

  return createPortal(<>
    <div className="canvas-text-selection" aria-hidden="true" style={{ left: anchor.x - 4, top: anchor.y - 4, width: anchor.width + 8, height: anchor.height + 8 }}/>
    {open && <div ref={root} className="canvas-text-inspector" role="dialog" aria-modal="false" aria-label={`Редактирование: ${label.toLowerCase()}`} style={position} onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (event.key === 'Escape' || event.key === 'Enter' && (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey)) { event.preventDefault(); event.stopPropagation(); onClose() }
    }}>
      <header><div><strong>{label}</strong><span>{target.section.startsWith('right-') ? 'Правая ось Y' : target.section.startsWith('x-') ? 'Ось X' : target.section === 'legend' ? 'Выбранный элемент' : 'Ось Y'}</span></div><button type="button" aria-label="Закрыть редактирование подписи" onClick={onClose}><X size={16}/></button></header>
      <CanvasTextControls target={target} config={config} scope={scope} onScopeChange={onScopeChange} onChange={onChange}/>

    </div>}
  </>, document.body)
}
