import { useEffect, useState } from 'react'
import type { LineInset } from '../core/types'
import { dateValue } from '../core/chartScale'
import type { AxisScaleReadout } from '../features/chart-renderer/echarts/axisScaleReadout'
import { DateControl } from './PickerControls'
import { OptionalNumberInput } from './NumberInput'
import { SettingsCheckbox } from './SettingsCheckbox'

const dateEntry = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' })
const calendarDate = (value?: number) => value == null ? '' : dateEntry.format(value)

interface Props {
  inset: LineInset
  axes?: AxisScaleReadout
  logarithmic: boolean
  onChange(inset: LineInset): void
}

export function ZoomAreaFields({ inset, axes, logarithmic, onChange }: Props) {
  const savedStart = calendarDate(inset.from), savedEnd = calendarDate(inset.to)
  const savedMin = inset.valueRange?.min ?? null, savedMax = inset.valueRange?.max ?? null
  const [start, setStart] = useState(savedStart)
  const [end, setEnd] = useState(savedEnd)
  const [min, setMin] = useState(savedMin)
  const [max, setMax] = useState(savedMax)
  useEffect(() => {
    setStart(savedStart); setEnd(savedEnd); setMin(savedMin); setMax(savedMax)
  }, [inset.from, inset.to, savedStart, savedEnd, savedMin, savedMax])

  const xAxis = axes?.x?.date ? axes.x : undefined
  const earliest = calendarDate(xAxis?.min), latest = calendarDate(xAxis?.max)
  const timestamp = (value: string, saved: string, original: number) => {
    if (value === saved) return original
    const date = dateValue(value)
    return date == null || !xAxis ? date : Math.max(xAxis.min, Math.min(xAxis.max, date))
  }
  const from = timestamp(start, savedStart, inset.from), to = timestamp(end, savedEnd, inset.to)
  const bothValues = min != null && max != null
  const dirty = start !== savedStart || end !== savedEnd || min !== savedMin || max !== savedMax
  const message = from == null || to == null ? 'Укажите обе даты.'
    : xAxis && (start < earliest || end > latest) ? 'Выберите даты в пределах основного графика.'
    : from >= to ? 'Конец периода должен быть позже начала.'
    : (min == null) !== (max == null) ? 'Укажите обе границы Y или оставьте обе пустыми.'
    : bothValues && (min >= max || logarithmic && min <= 0) ? logarithmic
      ? 'Укажите положительные границы Y. Нижняя граница должна быть меньше верхней.'
      : 'Нижняя граница Y должна быть меньше верхней.'
    : bothValues && axes?.y && (min < axes.y.min - 1e-9 || max > axes.y.max + 1e-9) ? 'Укажите границы Y в пределах основного графика.'
    : ''

  return <>
    <div className="annotation-field-row">
      <div className="annotation-anchor-field"><strong>Дата начала</strong>
        <DateControl label="Дата начала зума" value={start} min={earliest} max={latest} onChange={setStart}/>
      </div>
      <div className="annotation-anchor-field"><strong>Дата конца</strong>
        <DateControl label="Дата конца зума" value={end} min={earliest} max={latest} onChange={setEnd}/>
      </div>
    </div>
    <div className="annotation-field-row">
      <label>Нижняя граница Y<OptionalNumberInput step="any" value={min} onValueChange={setMin}/></label>
      <label>Верхняя граница Y<OptionalNumberInput step="any" value={max} onValueChange={setMax}/></label>
    </div>
    {dirty && message && <small role="status">{message}</small>}
    <button type="button" className="annotation-pick-point" disabled={!dirty || Boolean(message)} onClick={() => {
      if (from == null || to == null || message) return
      onChange({ ...inset, from, to, valueRange: bothValues ? { min, max } : undefined })
    }}>Применить границы</button>
    <SettingsCheckbox isSelected={inset.snapToObservations ?? false}
      onChange={(snapToObservations) => onChange({ ...inset, snapToObservations })}>Привязывать рамку к датам наблюдений</SettingsCheckbox>
  </>
}
