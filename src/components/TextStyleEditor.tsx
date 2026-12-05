import { AlignCenter, AlignLeft, AlignRight, ChevronDown, Italic, Underline } from 'lucide-react'
import type { ChartConfig, ChartTextStyle } from '../core/types'
import { textFonts } from '../core/textFonts'
import { NumberInput } from './NumberInput'
import { ColorControl, defaultTextHighlightColor } from './PickerControls'
import { contrastRatio } from '../core/color'

interface Props { label: string; value: ChartTextStyle; customFonts?: ChartConfig['customFonts']; onChange(value: ChartTextStyle): void; align?: boolean; rich?: boolean; inline?: boolean }

export function TextStyleEditor({ label, value, customFonts, onChange, align = false, rich = false, inline = false }: Props) {
  const set = <K extends keyof ChartTextStyle>(key: K, next: ChartTextStyle[K]) => onChange({ ...value, [key]: next })
  const ownFonts = [...new Set(customFonts?.map((font) => font.name) ?? [])]
  const previewBackground = (contrastRatio(value.color, '#ffffff') ?? 4.5) < 4.5 ? 'var(--ink)' : undefined
  const heading = <><span className="text-style-label">{label}</span><span className="text-style-preview" aria-hidden="true" style={{ fontFamily: value.fontFamily, color: value.color, backgroundColor: previewBackground, fontSize: 14, fontWeight: value.weight, fontStyle: value.italic ? 'italic' : 'normal' }}>Aa</span></>
  const fields = <div>
    <label>Шрифт<select value={value.fontFamily} onChange={(event) => set('fontFamily', event.target.value)}>{!textFonts.some(([font]) => font === value.fontFamily) && !ownFonts.some((name) => value.fontFamily.startsWith(`"${name}"`)) && <option value={value.fontFamily}>{value.fontFamily.replaceAll('"', '').split(',')[0]} · свой</option>}{textFonts.map(([font, label]) => <option value={font} style={{ fontFamily: font }} key={font}>{label}</option>)}{ownFonts.map((name) => <option value={`"${name}", sans-serif`} style={{ fontFamily: `"${name}"` }} key={name}>{name} · свой</option>)}</select></label>
    <div className="text-control-row"><label title="Размер в пикселях холста. Масштаб просмотра его не меняет.">Размер, px<NumberInput min="6" max="72" value={value.size} onValueChange={(next) => set('size', next)}/></label><label>Цвет<ColorControl value={value.color} onChange={(next) => set('color', next)}/></label></div>
    <div className="text-control-row"><label>Начертание<select value={value.weight} onChange={(event) => set('weight', Number(event.target.value))}><option value="300">Светлое</option><option value="400">Обычное</option><option value="500">Среднее</option><option value="600">Полужирное</option><option value="700">Жирное</option><option value="800">Очень жирное</option></select></label><label title="100% — расстояние между строками равно размеру шрифта. Больше — свободнее текст.">Межстрочный интервал<span className="text-style-line-height"><NumberInput min="80" max="250" value={value.lineHeight} onValueChange={(next) => set('lineHeight', next)}/><span aria-hidden="true">%</span></span></label></div>
    <div className="text-buttons"><button type="button" className={value.italic ? 'active' : ''} aria-pressed={value.italic} onClick={() => set('italic', !value.italic)}><Italic size={14} /> Курсив</button>{rich && <button type="button" className={value.underline ? 'active' : ''} aria-pressed={value.underline ?? false} onClick={() => set('underline', !value.underline)}><Underline size={14}/> Подчёркивание</button>}</div>{rich && <label>Фон текста<ColorControl title="Фон текста" value={value.backgroundColor ?? 'transparent'} emptyColor={defaultTextHighlightColor} onChange={(next) => set('backgroundColor', next)}/></label>}
    {align && <div className="text-align-control"><span>Выравнивание</span><div className="text-align-buttons" role="group" aria-label="Выравнивание текста">{([['left', AlignLeft, 'Слева'], ['center', AlignCenter, 'По центру'], ['right', AlignRight, 'Справа']] as const).map(([next, Icon, label]) => <button type="button" key={next} className={value.align === next ? 'active' : ''} aria-label={label} title={label} aria-pressed={value.align === next} onClick={() => set('align', next)}><Icon size={14}/></button>)}</div></div>}
  </div>
  return inline ? <section className="text-style-editor inline-text-style"><h5>{heading}</h5>{fields}</section> : <details className="text-style-editor"><summary>{heading}<ChevronDown className="text-style-chevron" size={16} aria-hidden="true"/></summary>{fields}</details>
}
