import { usePlaceholderText } from './usePlaceholderText'
import { chartTextPlaceholders } from '../core/textPlaceholders'
import { Bold, Italic } from 'lucide-react'
import type { ChartConfig, ChartTextStyle } from '../core/types'
import { canvasTextCanEdit, canvasTextHasScopes, canvasTextStyle, canvasTextValue, updateCanvasText, type CanvasTextTarget } from '../features/editor/model/canvasTextEditing'
import { textFonts } from '../core/textFonts'
import { NumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'

export interface CanvasTextControlsProps {
  target: CanvasTextTarget
  config: ChartConfig
  scope: 'item' | 'group'
  onScopeChange(scope: 'item' | 'group'): void
  onChange(config: ChartConfig): void
}
export function CanvasTextControls({ target, config, scope, onScopeChange, onChange }: CanvasTextControlsProps) {
  const text = canvasTextValue(config, target)
  const starter = target.section === 'x-axis-title' ? chartTextPlaceholders.xAxisTitle
    : target.section.endsWith('y-axis-title') ? chartTextPlaceholders.yAxisTitle : undefined
  const textField = usePlaceholderText(text ?? '', starter, (value) => onChange(updateCanvasText(config, target, value)))
  const appearance = canvasTextStyle(config, target, scope)
  const individual = canvasTextHasScopes(target)
  const family = appearance.style.fontFamily
  const fonts = [...textFonts, ...[...new Set(config.customFonts?.map((font) => font.name) ?? [])].map((name) => [`"${name}", sans-serif`, `${name} · свой`] as const)]
  const style = <K extends keyof ChartTextStyle>(field: K, value: ChartTextStyle[K]) => onChange(appearance.update({ ...appearance.style, [field]: value }))
  return <div className="canvas-text-controls">
      {text != null && canvasTextCanEdit(target) && <label className="canvas-text-field">Текст подписи{target.category || target.guide === 'size-scale' ? <textarea aria-label="Текст подписи на холсте" rows={2} maxLength={500} {...textField}/> : <input aria-label="Текст подписи на холсте" maxLength={500} {...textField}/>}</label>}
      {individual && <div className="canvas-text-scope" role="group" aria-label="Область оформления"><button type="button" aria-pressed={scope === 'item'} onClick={() => onScopeChange('item')}>Эта подпись</button><button type="button" aria-pressed={scope === 'group'} onClick={() => onScopeChange('group')}>{target.section === 'legend' ? 'Вся легенда' : 'Вся ось'}</button></div>}
      <label>Шрифт<select value={family} onChange={(event) => style('fontFamily', event.target.value)}>{!fonts.some(([value]) => value === family) && <option value={family}>{family.replaceAll('"', '').split(',')[0]}</option>}{fonts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <div className="canvas-text-grid"><label>Размер, px<NumberInput min={6} max={72} value={appearance.style.size} onValueChange={(value) => style('size', value)}/></label><label>Цвет<ColorControl value={appearance.style.color} onChange={(value) => style('color', value)}/></label></div>
      <div className="canvas-text-format-row"><div className="canvas-text-emphasis"><button type="button" aria-label="Жирный" aria-pressed={appearance.style.weight >= 600} onClick={() => style('weight', appearance.style.weight >= 600 ? 400 : 700)}><Bold size={16}/></button><button type="button" aria-label="Курсив" aria-pressed={appearance.style.italic} onClick={() => style('italic', !appearance.style.italic)}><Italic size={16}/></button></div><label>Межстрочный, %<NumberInput min={80} max={250} value={appearance.style.lineHeight} onValueChange={(value) => style('lineHeight', value)}/></label></div>
      <footer><span>{scope === 'group' && individual ? target.section === 'legend' ? 'Оформление всей легенды' : 'Оформление всей оси' : 'Оформление выбранной подписи'}</span><span>Esc — закрыть</span></footer>
  </div>
}
