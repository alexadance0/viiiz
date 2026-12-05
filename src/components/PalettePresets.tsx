import { useId, useRef, useState, type ReactNode } from 'react'
import { ArrowRightLeft, Check, ChevronDown, RotateCcw, Shuffle, SlidersHorizontal } from 'lucide-react'
import { chartPalettes } from '../core/colorPalettes'

type Palette = typeof chartPalettes[number]

export function PalettePresets({ selected, current, colors, onSelect, onReverse, onReset, onRandom, children }: {
  selected?: string
  current: readonly string[]
  colors(palette: Palette): readonly string[]
  onSelect(palette: Palette): void
  onReverse?(): void
  onReset?(): void
  onRandom?(): void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const galleryId = useId()
  const editorId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }
  const name = chartPalettes.find((item) => item.id === selected)?.label ?? (selected === 'random' ? 'Случайная палитра' : 'Своя палитра')
  const count = current.length
  const countLabel = `${count} ${count % 100 >= 11 && count % 100 <= 14 ? 'цветов' : count % 10 === 1 ? 'цвет' : count % 10 >= 2 && count % 10 <= 4 ? 'цвета' : 'цветов'}`
  return <><div className="palette-picker" onKeyDown={(event) => {
    if (!open || event.key !== 'Escape') return
    event.stopPropagation()
    close()
  }}>
    <div className="palette-custom-heading">
      <strong>Палитра</strong>
      <div className="palette-actions">
        <button type="button" aria-label="Развернуть цвета" title="Развернуть цвета" disabled={!onReverse} onClick={onReverse}><ArrowRightLeft size={16} aria-hidden="true"/></button>
        <button type="button" aria-label="Редактировать палитру" title="Редактировать палитру" aria-expanded={editing} aria-controls={editorId} onClick={() => setEditing((current) => !current)}><SlidersHorizontal size={16} aria-hidden="true"/></button>
        <button type="button" aria-label="Сбросить палитру" title="Вернуть исходную палитру" disabled={!onReset} onClick={onReset}><RotateCcw size={16} aria-hidden="true"/></button>
      </div>
    </div>
    <button ref={trigger} type="button" className="palette-picker-trigger" aria-label={`Выбрать палитру · ${name}`} aria-description={countLabel} aria-expanded={open} aria-controls={galleryId} onClick={() => setOpen(!open)}>
      <span className="palette-picker-name"><strong>{name}</strong><small>{countLabel}</small><ChevronDown size={15} aria-hidden="true"/></span>
      <span className="palette-preview-strip" aria-hidden="true">{current.map((color, index) => <i style={{ background: color }} key={index}/>)}</span>
    </button>
    <div className="palette-presets" id={galleryId} hidden={!open} role="group" aria-label="Палитра">
      {chartPalettes.map((palette) => <button type="button" key={palette.id} className={selected === palette.id ? 'active' : ''} aria-pressed={selected === palette.id} onClick={() => { onSelect(palette); close() }}>
        <span aria-hidden="true">{colors(palette).map((color, index) => <i style={{ background: color }} key={index}/>)}</span>
        <b>{palette.label}{selected === palette.id && <Check size={13} aria-hidden="true"/>}</b>
      </button>)}
      {onRandom && <button type="button" className="palette-random" onClick={() => { onRandom(); close() }}><Shuffle size={16} aria-hidden="true"/>Случайная палитра</button>}
    </div>
  </div><div className="palette-edit-fields" id={editorId} hidden={!editing}>{editing && children}</div></>
}
