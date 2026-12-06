import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { applyDateRule, parseDateByRule } from '../core/dateRule'
import type { DataTable, DataValue, DateParseRule } from '../core/types'
import { formatTimeValue } from '../core/timeFrequency'
import { NumberInput } from './NumberInput'
import './DateFormatDialog.css'

const PRESETS = [
  ['DD.MM.YYYY', '31.12.2024'], ['DD.MM.YY', '31.12.24'],
  ['YYYY-MM-DD', '2024-12-31'], ['MM/DD/YYYY', '12/31/2024'],
  ['YYYY-MM', '2024-12'], ['MM.YYYY', '12.2024'],
  ['YYYY-Q', '2024-Q4'], ['Q YYYY', 'Q4 2024'],
  ['DD MMMM YYYY', '31 декабря 2024'], ['YYYY', '2024'],
] as const

export function initialDateFormat(table: DataTable, column: string) {
  if (table.dateRules?.[column]) return table.dateRules[column].format
  const inferred = table.normalizations?.[column]?.format
  const sample = (table.rawRows ?? table.rows).map((row) => row[column]).filter((value) => value != null && value !== '' && !(value instanceof Date)).slice(0, 32)
  const candidates = [...(inferred && /YY/.test(inferred) ? [inferred] : []), ...PRESETS.map(([format]) => format)]
  let best = 'DD.MM.YYYY', count = 0
  for (const format of candidates) {
    const matched = sample.filter((value) => parseDateByRule(value, { format, twoDigitYearPivot: 50, invalid: 'keep' }).matched).length
    if (matched > count) { best = format; count = matched }
  }
  return best
}

interface Props { table: DataTable; column: string; onApply(table: DataTable): void; onClose(): void }

export function DateFormatDialog({ table, column, onApply, onClose }: Props) {
  const existing = table.dateRules?.[column]
  const [format, setFormat] = useState(() => initialDateFormat(table, column))
  const [pivot, setPivot] = useState(existing?.twoDigitYearPivot ?? 50)
  const [invalid, setInvalid] = useState<DateParseRule['invalid']>(existing?.invalid ?? 'keep')
  const dialog = useRef<HTMLDialogElement>(null)
  const rule = useMemo<DateParseRule>(() => ({ format: format.trim(), twoDigitYearPivot: pivot, invalid }), [format, pivot, invalid])
  const preview = useMemo(() => {
    let total = 0, matched = 0
    const samples: Array<{ source: DataValue; result: ReturnType<typeof parseDateByRule>; staysMissing: boolean }> = []
    const rows = table.rawRows ?? table.rows
    rows.forEach((row, index) => {
      const source = row[column]
      if (source == null || source === '') return
      const result = parseDateByRule(source, rule)
      total++; if (result.matched) matched++
      if (samples.length < 8) samples.push({ source, result, staysMissing: table.rows[index]?.[column] == null && !existing })
    })
    return { total, matched, samples }
  }, [table, column, rule, existing])
  const hasYear = /YY/.test(rule.format)
  const twoDigitYear = /(^|[^Y])YY([^Y]|$)/.test(rule.format)
  const percent = Math.round(preview.matched / Math.max(preview.total, 1) * 100)
  const number = (value: number) => value.toLocaleString('ru-RU')
  const dismiss = () => { dialog.current?.close(); onClose() }
  useEffect(() => {
    const element = dialog.current!
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => { element.close(); document.body.style.overflow = overflow }
  }, [])

  return <dialog ref={dialog} className="date-format-dialog data-settings" aria-labelledby="date-dialog-title" aria-describedby="date-dialog-description" onCancel={(event) => { event.preventDefault(); dismiss() }} onClick={(event) => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss() } }} onKeyDown={(event) => event.stopPropagation()}>
    <header><div><h2 id="date-dialog-title">Формат столбца «{column}»</h2><p id="date-dialog-description">Выберите, как записаны даты в исходных данных. Результат виден до применения.</p></div><button type="button" className="date-format-close" onClick={dismiss} aria-label="Закрыть"><X size={20}/></button></header>
    <div className="date-format-body">
      <section className="date-format-controls" aria-label="Выбор формата даты">
        <h3>Готовые форматы</h3>
        <div className="date-format-presets">{PRESETS.map(([preset, example]) => <button type="button" aria-label={preset} aria-pressed={rule.format === preset} autoFocus={rule.format === preset} onClick={() => setFormat(preset)} key={preset}><span><strong>{example}</strong><code>{preset}</code></span>{rule.format === preset && <Check size={16} aria-hidden="true"/>}</button>)}</div>
        <label className="date-format-mask">Маска даты<input aria-label="Маска даты" autoFocus={!PRESETS.some(([preset]) => rule.format === preset)} value={format} onChange={(event) => setFormat(event.target.value.toUpperCase())} placeholder="DD.MM.YYYY" aria-invalid={!hasYear} aria-describedby="date-mask-help"/><small id="date-mask-help">{!hasYear ? 'Добавьте год: YY или YYYY.' : 'D/DD — день · M/MM — месяц · MMM/MMMM — название месяца · YY/YYYY — год · Q — квартал'}</small></label>
        <details className="date-format-options"><summary>Дополнительные настройки<ChevronDown size={16} aria-hidden="true"/></summary><div>
          {twoDigitYear && <label>Граница двузначного года<div className="date-format-pivot"><NumberInput aria-label="Граница двузначного года" min="1" max="99" value={pivot} onValueChange={(value) => setPivot(Math.min(99, Math.max(1, value)))}/><span>00–{String(pivot - 1).padStart(2, '0')} → 2000-е<br/>{String(pivot).padStart(2, '0')}–99 → 1900-е</span></div></label>}
          <label>Если значение не распознано<select value={invalid} onChange={(event) => setInvalid(event.target.value as DateParseRule['invalid'])}><option value="keep">Оставить исходным</option><option value="null">Заменить пропуском</option></select></label>
        </div></details>
      </section>
      <section className="date-format-preview" aria-labelledby="date-preview-title">
        <div className="date-format-preview-heading"><h3 id="date-preview-title">Предпросмотр</h3><strong>{percent}%</strong></div>
        <p className="date-format-score" role="status" aria-live="polite">Распознано <b>{number(preview.matched)}</b> из {number(preview.total)}{preview.total > preview.matched && <span>{number(preview.total - preview.matched)} не распознано</span>}</p>
        <div className="date-format-preview-labels"><span>Исходное значение</span><span>После применения</span></div>
        {preview.samples.map(({ source, result, staysMissing }, index) => <div className={`date-format-preview-row ${result.matched ? 'success' : 'failed'}`} key={index}><code>{source instanceof Date ? formatTimeValue(source, undefined, 'day-month-year') : String(source)}</code><div><strong>{result.value ? result.value.toLocaleDateString('ru-RU') : invalid === 'null' || staysMissing ? 'Пропуск' : String(source)}</strong>{result.matched ? <Check size={14} aria-label="Распознано"/> : <small>{result.reason}</small>}</div></div>)}
        {!preview.samples.length && <p className="date-format-empty">В столбце нет значений для предпросмотра.</p>}
      </section>
    </div>
    <footer><span>{preview.matched ? 'Исходные значения сохраняются' : 'Выберите подходящий формат'}</span><div><button type="button" className="button" onClick={dismiss}>Отмена</button><button type="button" className="button primary" disabled={!hasYear || preview.matched === 0} onClick={() => { dialog.current?.close(); onApply(applyDateRule(table, column, rule)) }}>Применить к столбцу</button></div></footer>
  </dialog>
}
