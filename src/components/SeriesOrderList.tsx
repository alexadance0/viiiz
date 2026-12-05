import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Reorder, useReducedMotion } from 'framer-motion'
import './SeriesOrder.css'

export function SeriesOrderList({ series, selected, onSelect, onMove, renderDetails, showColorMarkers = true }: { showColorMarkers?: boolean; series: Array<{ name: string; color: string; label?: string; description?: string }>; selected?: string; onSelect(series: { name: string; color: string }): void; onMove?(name: string, index: number): void; renderDetails?(row: { name: string; color: string }): ReactNode }) {
  const active = useRef<{ name: string; index: number } | null>(null)
  const [preview, setPreview] = useState<string[] | null>(null)
  const latestOrder = useRef<string[]>([])
  const reduceMotion = useReducedMotion()
  const names = series.map((row) => row.name)
  const byName = new Map(series.map((row) => [row.name, row]))
  const order = preview ?? names
  const moved = useRef(false)
  return <Reorder.Group as="div" axis="y" values={order} className="series-style-list ordered-series-list" onReorder={(names) => {
    if (!active.current) return
    latestOrder.current = names
    setPreview(names)
  }}>{order.map((name, index) => { const row = byName.get(name); return row ? <Reorder.Item as="div" key={row.name} value={row.name} data-series-name={row.name}
    className={selected === row.name ? 'active' : ''} layout={renderDetails ? 'position' : true} dragListener={Boolean(onMove) && (!renderDetails || series.length > 1)} dragMomentum={false} dragElastic={0} transition={{ layout: { duration: renderDetails || reduceMotion ? 0 : .15, ease: 'easeOut' } }}
    whileDrag={{ zIndex: 2, boxShadow: '0 0 0 1px var(--ink)' }}
    onPointerDownCapture={(event) => { if ((event.target as HTMLElement).closest('.series-order-buttons')) event.stopPropagation(); else moved.current = false }}
    onDragStart={() => { active.current = { name: row.name, index }; latestOrder.current = order; moved.current = true }}
    onDragEnd={(event) => {
      const dragged = active.current
      const target = dragged ? latestOrder.current.indexOf(dragged.name) : -1
      if (dragged && event.type !== 'pointercancel' && target >= 0 && target !== dragged.index) onMove?.(dragged.name, target)
      active.current = null
      setPreview(null)
      window.setTimeout(() => { moved.current = false }, 0)
    }}>
    <button type="button" className="series-name-button" aria-pressed={selected === row.name} aria-expanded={renderDetails ? selected === row.name : undefined} onClick={() => { if (!moved.current) onSelect(row) }}>
      {showColorMarkers && <i aria-hidden="true" style={{ background: row.color }}/>}<span className={row.description ? 'series-row-title' : undefined}>{row.label ?? row.name}{row.description && <small>{row.description}</small>}</span>
      {renderDetails && <ChevronDown className="series-row-chevron" size={16} aria-hidden="true"/>}
    </button>
    {onMove && (!renderDetails || series.length > 1) && <div className="series-order-buttons" hidden={Boolean(renderDetails) && selected !== row.name}><button type="button" aria-label={`Переместить ${row.label ?? row.name} выше`} disabled={index === 0} onClick={() => onMove(row.name, index - 1)}><ArrowUp size={14} aria-hidden="true"/></button><button type="button" aria-label={`Переместить ${row.label ?? row.name} ниже`} disabled={index === series.length - 1} onClick={() => onMove(row.name, index + 1)}><ArrowDown size={14} aria-hidden="true"/></button></div>}
    {renderDetails && <div className="series-row-details" data-settings-search-reveal inert={selected !== row.name} aria-hidden={selected !== row.name} onPointerDown={(event) => event.stopPropagation()}><div>{renderDetails(row)}</div></div>}
  </Reorder.Item> : null })}</Reorder.Group>
}
