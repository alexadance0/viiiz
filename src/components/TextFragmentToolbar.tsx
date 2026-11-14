import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AlignCenter, AlignLeft, AlignRight, Bold, Highlighter, Italic, PenLine, Type, Underline } from 'lucide-react'
import type { ChartConfig, ChartTextStyle } from '../core/types'
import { textFonts } from '../core/textFonts'
import { ColorControl } from './PickerControls'
import './TextFragmentToolbar.css'

interface Props {
  anchorRef?: RefObject<HTMLElement | null>
  style: Pick<ChartTextStyle, 'fontFamily' | 'size' | 'color'> & Partial<Pick<ChartTextStyle, 'weight' | 'italic' | 'underline' | 'backgroundColor'>>
  customFonts?: ChartConfig['customFonts']
  strokeColor?: string
  strokeWidth?: number
  enableStroke?: boolean
  textColorIndicator?: 'swatch' | 'line'
  below?: boolean
  edge?: 'start' | 'end'
  onBeforeAction?(): void
  onApply(values: Partial<CSSStyleDeclaration>): void
  alignment?: ChartTextStyle['align']
  onAlignmentChange?(alignment: ChartTextStyle['align']): void
  onStrokeWidthChange?(value: number): void
  onCommand(command: 'bold' | 'italic' | 'underline'): void
  children?: React.ReactNode
}

const fontLabel = (fontFamily: string, ownFonts: string[]) => {
  const known = textFonts.find(([value]) => value === fontFamily)?.[1]
  if (known) return known
  const own = ownFonts.find((name) => fontFamily.startsWith(`"${name}"`))
  return own ? `${own} · свой` : fontFamily.replaceAll('"', '').split(',')[0]
}

export function TextFragmentToolbar({ anchorRef, style, customFonts, strokeColor = '#ffffff', strokeWidth = 6, enableStroke = false, textColorIndicator = 'swatch', below, edge = 'start', onBeforeAction, onApply, alignment, onAlignmentChange, onStrokeWidthChange, onCommand, children }: Props) {
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const updatePosition = () => {
    if (!anchorRef?.current || !toolbarRef.current) return
    const anchor = anchorRef.current.getBoundingClientRect(), toolbar = toolbarRef.current.getBoundingClientRect()
    const above = anchor.top - toolbar.height - 10
    const top = below || above < 8 ? anchor.bottom + 10 : above
    const left = edge === 'end' ? anchor.right - toolbar.width : anchor.left
    const next = { left: Math.max(8, Math.min(left, window.innerWidth - toolbar.width - 8)), top: Math.max(8, Math.min(top, window.innerHeight - toolbar.height - 8)) }
    setPosition((previous) => previous.left === next.left && previous.top === next.top ? previous : next)
  }
  useLayoutEffect(updatePosition)
  useEffect(() => {
    if (!anchorRef?.current || !toolbarRef.current) return
    const observer = new ResizeObserver(updatePosition)
    observer.observe(anchorRef.current); observer.observe(toolbarRef.current)
    window.addEventListener('scroll', updatePosition, true); window.addEventListener('resize', updatePosition)
    return () => { observer.disconnect(); window.removeEventListener('scroll', updatePosition, true); window.removeEventListener('resize', updatePosition) }
  // Position also updates after every render, including canvas zoom and dragging.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorRef, below, edge])
  const ownFonts = [...new Set(customFonts?.map((font) => font.name) ?? [])]
  const [fontFamily, setFontFamily] = useState(style.fontFamily)
  const [textColor, setTextColor] = useState(style.color)
  const [highlightColor, setHighlightColor] = useState(style.backgroundColor ?? '#fff1a8')
  useEffect(() => setHighlightColor(style.backgroundColor ?? '#fff1a8'), [style.backgroundColor])
  const [outlineColor, setOutlineColor] = useState(strokeColor)
  const [fontSize, setFontSize] = useState(String(style.size))
  useEffect(() => setFontFamily(style.fontFamily), [style.fontFamily])
  useEffect(() => setTextColor(style.color), [style.color])
  useEffect(() => setOutlineColor(strokeColor), [strokeColor])
  useEffect(() => setFontSize(String(style.size)), [style.size])
  const applySize = (next: number) => {
    if (!Number.isFinite(next) || next < 6 || next > 72) return
    setFontSize(String(next))
    onApply({ fontSize: `${next}px` })
  }
  const currentSize = Number(fontSize) || style.size
  const toolbar = <div role="toolbar" ref={toolbarRef} style={anchorRef ? { position: 'fixed', left: position.left, top: position.top, bottom: 'auto', right: 'auto', maxWidth: 'calc(100vw - 16px)' } : undefined} data-canvas-toolbar="true" aria-label="Форматирование фрагмента" className={`annotation-floating-toolbar text-fragment-toolbar ${below ? 'below' : ''} ${edge === 'end' ? 'align-end' : ''} ${anchorRef ? 'portal-text-toolbar' : ''}`} onPointerDownCapture={() => onBeforeAction?.()} onMouseDown={(event) => event.stopPropagation()}>
    <select title="Шрифт текста" value={fontFamily} aria-label={`Шрифт: ${fontLabel(fontFamily, ownFonts)}`} onChange={(event) => { setFontFamily(event.target.value); onApply({ fontFamily: event.target.value }) }}>{!textFonts.some(([value]) => value === fontFamily) && !ownFonts.some((name) => fontFamily.startsWith(`"${name}"`)) && <option value={fontFamily}>{fontLabel(fontFamily, ownFonts)}</option>}{textFonts.map(([value, label]) => <option value={value} key={value}>{label}</option>)}{ownFonts.map((name) => <option value={`"${name}", sans-serif`} key={name}>{name} · свой</option>)}</select>
    <div className="text-size-field" aria-label="Размер текста">
      <button type="button" aria-label="Уменьшить размер" onClick={() => applySize(currentSize - 1)}>−</button>
      <input aria-label="Размер текста" inputMode="numeric" value={fontSize} onChange={(event) => { const next = event.target.value.replace(/[^\d]/g, '').slice(0, 2); setFontSize(next); if (next) applySize(Number(next)) }} onBlur={() => { if (!fontSize) setFontSize(String(style.size)) }} />
      <button type="button" aria-label="Увеличить размер" onClick={() => applySize(currentSize + 1)}>+</button>
    </div>
    <div className="annotation-format-group" role="group" aria-label="Начертание">{([['bold', Bold, 'Жирный', (style.weight ?? 400) >= 600], ['italic', Italic, 'Курсив', style.italic], ['underline', Underline, 'Подчёркивание', style.underline]] as const).map(([command, Icon, label, pressed]) => <button type="button" key={command} aria-label={label} aria-pressed={pressed ?? false} onClick={() => onCommand(command)}><Icon size={16}/></button>)}</div>
    {alignment && onAlignmentChange && <div className="annotation-align" role="group" aria-label={`Выравнивание текста: ${{ left: 'слева', center: 'по центру', right: 'справа' }[alignment]}`}>{([['left', AlignLeft, 'Выровнять слева'], ['center', AlignCenter, 'Выровнять по центру'], ['right', AlignRight, 'Выровнять справа']] as const).map(([next, Icon, label]) => <button type="button" key={next} className={alignment === next ? 'active' : ''} aria-label={label} aria-pressed={alignment === next} onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); onAlignmentChange(next) }}><Icon size={14}/></button>)}</div>}
    <span className="toolbar-color-control text-color-control"><ColorControl indicator={textColorIndicator} compact title="Цвет текста" value={textColor} icon={textColorIndicator === 'line' ? <Type size={14} /> : undefined} onChange={(next) => { setTextColor(next); onApply({ color: next }) }}/></span>
    <span className="toolbar-color-control highlight-color-control"><ColorControl indicator="line" compact title="Фон текста" value={highlightColor} icon={<Highlighter size={14} />} onChange={(next) => { setHighlightColor(next); onApply({ backgroundColor: next }) }}/></span>
    {enableStroke && <span className="toolbar-color-control stroke-color-control"><ColorControl indicator="line" compact title="Обводка букв" value={outlineColor} icon={<PenLine size={14} />} popoverContent={<label className="stroke-width-control"><span>Толщина силуэта</span><input type="range" min="1" max="12" step="1" value={strokeWidth} onChange={(event) => onStrokeWidthChange?.(Number(event.target.value))}/><output>{strokeWidth} px</output></label>} onChange={(next) => { setOutlineColor(next); onApply({ textShadow: '', webkitTextStrokeColor: next, webkitTextStrokeWidth: `${strokeWidth}px`, paintOrder: 'stroke fill' }) }}/></span>}
    {children}
  </div>
  return anchorRef ? createPortal(toolbar, document.body) : toolbar
}
