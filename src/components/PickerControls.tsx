import { useEffect, useMemo, useRef, useState } from 'react'
import type { ColorChannel, ColorSpace } from '@heroui/react'
import { Calendar, ColorArea, ColorField, ColorPicker, ColorSlider, ColorSwatch, DateField, DatePicker, parseColor } from '@heroui/react'
import { getLocalTimeZone, parseDate, today } from '@internationalized/date'
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, Pipette, Shuffle, X } from 'lucide-react'
import './PickerControls.css'

const safeColor = (value: string) => {
  try { return parseColor(value === 'transparent' ? '#00000000' : value || '#202027') } catch { return parseColor('#202027') }
}
const safeDate = (value?: string) => {
  try { return value ? parseDate(value) : null } catch { return null }
}
const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']
const channelLabels: Record<ColorChannel, string> = { hue: 'H', saturation: 'S', brightness: 'B', lightness: 'L', red: 'R', green: 'G', blue: 'B', alpha: 'A' }
const channelsBySpace: Record<ColorSpace, ColorChannel[]> = { hsb: ['hue', 'saturation', 'brightness'], hsl: ['hue', 'saturation', 'lightness'], rgb: ['red', 'green', 'blue'] }
const baseSwatches = ['#202027', '#55515e', '#777580', '#1923e3', '#36a476', '#e4a52c', '#db5a5a', '#ffffff']
const colorText = (color: ReturnType<typeof parseColor>) => color.getChannelValue('alpha') < 1 ? color.toString('css') : color.toString('hex')
const hexCode = (input: string, allowShort = false) => {
  const digits = input.trim().replace(/^#/, '')
  if (/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(digits)) return `#${digits}`
  if (allowShort && /^[0-9a-f]{3,4}$/i.test(digits)) return `#${[...digits].map((digit) => digit.repeat(2)).join('')}`
}
export const defaultTextHighlightColor = '#fff1a833'
export const normalizeRecentColor = (value: string) => colorText(safeColor(value).toFormat('hsb')).toLowerCase()
export const mergeRecentColor = (recent: string[], value: string, limit = 12) => {
  const normalized = normalizeRecentColor(value)
  return [normalized, ...recent.filter((item) => normalizeRecentColor(item) !== normalized)].slice(0, limit)
}
const randomColor = () => `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')}`
const recentColorsKey = 'datacanvas.recentColors'
const readRecentColors = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(recentColorsKey) ?? '[]')
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string').slice(0, 12) : []
  } catch { return [] }
}

interface ColorControlProps {
  value: string
  emptyColor?: string
  code?: React.ReactNode
  icon?: React.ReactNode
  title?: string
  compact?: boolean
  swatches?: string[]
  popoverContent?: React.ReactNode
  indicator?: 'swatch' | 'line'
  onChange(value: string): void
}

export function ColorControl({ value, emptyColor, code, icon, title = 'Выбрать цвет', compact = false, swatches = [], popoverContent, indicator = 'swatch', onChange }: ColorControlProps) {
  const isEmpty = value === 'transparent' && emptyColor !== undefined
  const startingColor = isEmpty ? emptyColor : value
  const [color, setColor] = useState(() => safeColor(startingColor).toFormat('hsb'))
  const colorRef = useRef(color)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const publishedColor = useRef(colorText(color))
  const [recentColors, setRecentColors] = useState<string[]>(() => readRecentColors())
  const [colorSpace, setColorSpace] = useState<ColorSpace>('hsl')
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  useEffect(() => {
    const next = safeColor(startingColor).toFormat('hsb')
    publishedColor.current = colorText(next)
    colorRef.current = next
    setColor(next)
  }, [startingColor])
  const draft = colorText(color)
  const palette = useMemo(() => {
    const colors = [...new Map([...recentColors, ...swatches, ...baseSwatches].filter(Boolean).map((item) => [normalizeRecentColor(item), item])).values()].slice(0, 18)
    return colors.some((color) => normalizeRecentColor(color) === '#ffffff') ? colors : [...colors.slice(0, 17), '#ffffff']
  }, [recentColors, swatches])
  const rememberColor = (next: string) => {
    setRecentColors((current) => {
      const colors = mergeRecentColor(current, next)
      localStorage.setItem(recentColorsKey, JSON.stringify(colors))
      return colors
    })
  }
  const updateDraft = (next: ReturnType<typeof parseColor>) => {
    colorRef.current = next
    setColor(next)
  }
  const publish = (next = colorText(colorRef.current), remember = false) => {
    if (next !== publishedColor.current || isEmpty && remember) {
      publishedColor.current = next
      onChangeRef.current(next)
    }
    if (remember) rememberColor(next)
  }
  const withDraftOpacity = (next: ReturnType<typeof parseColor>) =>
    emptyColor && next.getChannelValue('alpha') === 1 ? next.withChannelValue('alpha', colorRef.current.getChannelValue('alpha')) : next
  const commit = (next: string, remember = false) => {
    const chosen = safeColor(next)
    const parsed = (/^#[0-9a-f]{8}$/i.test(next) ? chosen : withDraftOpacity(chosen)).toFormat('hsb')
    updateDraft(parsed)
    publish(colorText(parsed), remember)
  }
  const finishGesture = () => requestAnimationFrame(() => publish(undefined, true))
  const pickScreenColor = async () => {
    const EyeDropper = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!EyeDropper) return
    try { commit((await new EyeDropper().open()).sRGBHex, true) } catch { /* user cancelled */ }
  }
  return <div className={`color-control hero-color-control ${compact ? 'compact' : ''} ${indicator === 'line' ? 'line-indicator' : ''}`}>
    <ColorPicker aria-label={title} value={color} onChange={updateDraft} className="hero-color-picker">
      <ColorPicker.Trigger className="hero-color-trigger" aria-label={title}>
        <ColorSwatch color={isEmpty ? safeColor(value) : color} />
        {icon && <span className="hero-color-icon">{icon}</span>}
        {!compact && <><code>{code ?? (isEmpty ? value : draft.toLowerCase())}</code><ChevronDown className="hero-color-chevron" size={14} /></>}
      </ColorPicker.Trigger>
      <ColorPicker.Popover className="hero-color-popover" placement="bottom left"><div className="hero-color-popover-content" onBlurCapture={() => publish()}>
        <div className="hero-color-mixer">
          <ColorArea aria-label={`${title}: насыщенность и яркость`} value={color} onChange={updateDraft} colorSpace="hsb" xChannel="saturation" yChannel="brightness" onPointerUp={finishGesture}><ColorArea.Thumb /></ColorArea>
          <div className="hero-color-sliders">
            <ColorSlider aria-label={`${title}: оттенок`} value={color} onChange={updateDraft} colorSpace="hsb" channel="hue" onPointerUp={finishGesture}><span>Оттенок</span><ColorSlider.Track><ColorSlider.Thumb /></ColorSlider.Track></ColorSlider>
            <ColorSlider aria-label={`${title}: прозрачность`} value={color} onChange={updateDraft} colorSpace="hsb" channel="alpha" onPointerUp={finishGesture}><span>Прозрачность</span><ColorSlider.Track><ColorSlider.Thumb /></ColorSlider.Track></ColorSlider>
          </div>
        </div>
        <div className="hero-color-actions">
          <button type="button" onClick={pickScreenColor} disabled={!('EyeDropper' in window)} title="Взять цвет с экрана"><Pipette size={13} />Пипетка</button>
          <button type="button" onClick={() => commit(randomColor(), true)}><Shuffle size={13} />Случайный</button>
        </div>
        {popoverContent}
        <div className="hero-color-swatches" role="group" aria-label="Образцы цвета">{palette.map((next) => <button type="button" key={next} aria-label={`Цвет ${next}`} aria-pressed={normalizeRecentColor(next) === normalizeRecentColor(draft)} onClick={() => commit(next, true)}><i style={{ background: next }} /></button>)}</div>
        <div className="hero-color-format">
          <select aria-label="Цветовая модель" className="hero-color-space" value={colorSpace} onChange={(event) => setColorSpace(event.target.value as ColorSpace)}>
            <option value="hsl">HSL</option>
            <option value="hsb">HSB</option>
            <option value="rgb">RGB</option>
          </select>
          <div className="color-input-group">
            <input aria-label={`${title}: HEX`} className="color-input-group__input" autoCapitalize="off" autoComplete="off" spellCheck={false}
              value={hexDraft ?? color.toFormat('rgb').toString(color.getChannelValue('alpha') < 1 ? 'hexa' : 'hex')}
              onChange={(event) => {
                const value = event.currentTarget.value
                setHexDraft(value)
                const hex = hexCode(value)
                if (hex) commit(hex)
              }}
              onPaste={(event) => {
                const hex = hexCode(event.clipboardData.getData('text/plain'), true)
                if (!hex) return
                event.preventDefault()
                setHexDraft(null)
                commit(hex, true)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                const hex = hexCode(event.currentTarget.value, true)
                if (!hex) return
                event.preventDefault()
                setHexDraft(null)
                commit(hex, true)
              }}
              onBlur={() => setHexDraft(null)}/>
          </div>
        </div>
        <div className="hero-color-fields">
          {channelsBySpace[colorSpace].map((channel) => <ColorField key={channel} aria-label={`${title}: ${channel}`} channel={channel} colorSpace={colorSpace} onChange={(next) => {
            if (!next) return
            const parsed = next.toFormat('hsb')
            updateDraft(parsed)
            publish(colorText(parsed))
          }}>
            <ColorField.Group><ColorField.Prefix>{channelLabels[channel]}</ColorField.Prefix><ColorField.Input /></ColorField.Group>
          </ColorField>)}
        </div>
      </div></ColorPicker.Popover>
    </ColorPicker>
  </div>
}

interface DateControlProps {
  value?: string
  min?: string
  max?: string
  label: string
  placeholder?: string
  onChange(value: string): void
}

export function DateControl({ value = '', min, max, label, placeholder = 'Авто', onChange }: DateControlProps) {
  const date = safeDate(value)
  const dateKey = date?.toString() ?? ''
  const [focusedDate, setFocusedDate] = useState(date ?? today(getLocalTimeZone()))
  const [yearOpen, setYearOpen] = useState(false)
  const [monthOpen, setMonthOpen] = useState(false)
  useEffect(() => { const next = safeDate(dateKey); if (next) setFocusedDate(next) }, [dateKey])
  const years = useMemo(() => {
    const start = safeDate(min)?.year ?? 1900, end = safeDate(max)?.year ?? 2099
    return Array.from({ length: Math.max(1, end - start + 1) }, (_, index) => start + index)
  }, [max, min])
  const pickYear = (year: number) => { setFocusedDate(focusedDate.set({ year })); setYearOpen(false) }
  const pickMonth = (month: number) => { setFocusedDate(focusedDate.set({ month })); setMonthOpen(false) }
  return <DatePicker aria-label={label} value={date} minValue={safeDate(min)} maxValue={safeDate(max)} onOpenChange={(open) => { if (!open) { setYearOpen(false); setMonthOpen(false) } }} onChange={(next) => onChange(next?.toString() ?? '')} className="hero-date-picker">
    <DateField.Group className={`hero-date-group ${value ? '' : 'empty'}`} fullWidth>
      <DateField.Input className="hero-date-input">{(segment) => <DateField.Segment className="hero-date-segment" segment={segment} />}</DateField.Input>
      {!value && <span className="hero-date-placeholder">{placeholder}</span>}
      <DateField.Suffix className="hero-date-suffix">
        <DatePicker.Trigger className="hero-date-trigger" aria-label="Открыть календарь">
          <DatePicker.TriggerIndicator><CalendarIcon size={14} /></DatePicker.TriggerIndicator>
        </DatePicker.Trigger>
      </DateField.Suffix>
    </DateField.Group>
    <DatePicker.Popover className="hero-date-popover" placement="bottom left">
      <Calendar aria-label={label} focusedValue={focusedDate} onFocusChange={setFocusedDate}>
        <Calendar.Header>
          <button type="button" className="hero-date-year-trigger" onClick={() => { setMonthOpen(false); setYearOpen((open) => !open) }}>{focusedDate.year}<ChevronDown size={13} /></button>
          <button type="button" className="hero-date-month-trigger" onClick={() => { setYearOpen(false); setMonthOpen((open) => !open) }}>{monthNames[focusedDate.month - 1]}<ChevronDown size={13} /></button>
          <Calendar.NavButton slot="previous"><ChevronLeft size={14} /></Calendar.NavButton>
          <Calendar.NavButton slot="next"><ChevronRight size={14} /></Calendar.NavButton>
        </Calendar.Header>
        {!monthOpen && !yearOpen && <Calendar.Grid>
          <Calendar.GridHeader>{(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}</Calendar.GridHeader>
          <Calendar.GridBody>{(day) => <Calendar.Cell date={day} />}</Calendar.GridBody>
        </Calendar.Grid>}
        {yearOpen && <div className="hero-date-year-grid">{years.map((year) => <button type="button" className={focusedDate.year === year ? 'active' : ''} key={year} onClick={() => pickYear(year)}>{year}</button>)}</div>}
        {monthOpen && <div className="hero-date-month-grid">{monthNames.map((month, index) => <button type="button" className={focusedDate.month === index + 1 ? 'active' : ''} key={month} onClick={() => pickMonth(index + 1)}>{month}</button>)}</div>}
      </Calendar>
      {value && <button type="button" className="hero-date-clear" onClick={() => onChange('')}><X size={13} />Очистить</button>}
    </DatePicker.Popover>
  </DatePicker>
}
